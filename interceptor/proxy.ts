/**
 * interceptor/proxy.ts
 *
 * Core Interception Layer & Middleware router.
 *
 * Mechanisms:
 *   1. globalThis.fetch Monkeypatch: Intercepts standard fetch API calls.
 *   2. node:http / node:https Monkeypatch: Intercepts socket-level client requests
 *      made by third-party SDKs (Stripe, Twilio, SendGrid) that bypass fetch.
 *
 * Features:
 *   - Safety Classifier: Filters unsafe/state-modifying requests (e.g. Stripe Payment
 *     Intents) from being cached or replayed. They are always processed live.
 *   - Failure Injection Simulator: Intercepts requests and injects simulated latency,
 *     429 rate limit errors, 500 server errors, or mock offline failures.
 *   - Token Extraction: Automatically parses exact token counts from OpenAI/Anthropic/Gemini
 *     response payloads, falling back to heuristics for other providers.
 *   - Response Size Tracking: Calculates response payload size in bytes.
 *   - URL Sensitive Redaction: Strips API keys (e.g. ?key=...) from URLs before
 *     saving to DB or matching, preventing token leakages and matching across different keys.
 */

import { randomUUID } from "node:crypto";
import http from "node:http";
import https from "node:https";
import { URL } from "node:url";
import { config } from "../shared/config";
import { createLogger } from "../shared/logger";
import type {
  CallInput,
  HttpMethod,
  InterceptorMode,
  SimulationSettings,
} from "../shared/types";
import { broadcastEvent } from "./events";
import { findMatchV2 } from "./matcher_v2";
import { recordCall, getSimulationSettings, db } from "./store";
import { normalizeUrl, normalizeBody } from "./normalization";
import { detectResponseDrift } from "./drift";
import { startTraceSpan, endTraceSpan } from "./observability";

const logger = createLogger("proxy");

// ---------------------------------------------------------------------------
// Module-level state
// ---------------------------------------------------------------------------

let currentMode: InterceptorMode = config.initialMode;
let currentSessionId: string = randomUUID();
let isInstalled = false;
const sessionSequenceMap = new Map<string, number>();

let originalFetch: typeof globalThis.fetch;
const originalHttpRequest = http.request;
const originalHttpsRequest = https.request;

// ---------------------------------------------------------------------------
// Safety Classifier
// ---------------------------------------------------------------------------

/**
 * Returns true if the request is safe to cache and replay (e.g. GETs, LLM completions, searches).
 * Returns false for state-modifying actions (e.g. Stripe Payments, Twilio SMS).
 */
export function classifyRequestSafety(url: string, method: string): boolean {
  const m = method.toUpperCase();
  if (m === "GET" || m === "HEAD" || m === "OPTIONS") return true;

  const u = url.toLowerCase();

  // OpenAI / Anthropic / Gemini completions and embeddings are Safe to cache
  if (
    u.includes("api.openai.com/v1/chat/completions") ||
    u.includes("api.openai.com/v1/embeddings") ||
    u.includes("api.anthropic.com/v1/messages") ||
    u.includes("generativelanguage.googleapis.com") ||
    u.includes("api.tavily.com") ||
    u.includes("serpapi.com")
  ) {
    return true;
  }

  // Stripe payments & charges are Unsafe
  if (u.includes("api.stripe.com")) {
    try {
      const path = new URL(url).pathname;
      const unsafeStripePaths = [
        "/v1/payment_intents",
        "/v1/charges",
        "/v1/refunds",
        "/v1/transfers",
        "/v1/payouts",
        "/v1/customers"
      ];
      if (unsafeStripePaths.some((p) => path.startsWith(p))) {
        return false;
      }
    } catch {
      return false; // Safely fallback to unsafe on parsing error
    }
  }

  // Twilio messaging and voice calls are Unsafe
  if (u.includes("api.twilio.com")) {
    if (u.includes("/messages.json") || u.includes("/calls.json")) {
      return false;
    }
  }

  // SendGrid email dispatch is Unsafe
  if (u.includes("api.sendgrid.com")) {
    if (u.includes("/v3/mail/send")) {
      return false;
    }
  }

  // Fallback default: non-GET state-modifying requests on unspecified APIs are unsafe
  if (m === "POST" || m === "PUT" || m === "PATCH" || m === "DELETE") {
    return false;
  }

  return true;
}

// ---------------------------------------------------------------------------
// Passthrough & Helper Utilities
// ---------------------------------------------------------------------------

function isPassthrough(url: string): boolean {
  try {
    const parsed = new URL(url);
    const host = parsed.hostname.toLowerCase();
    return config.passthroughHosts.some(
      (allowed) => host === allowed || host.endsWith(`.${allowed}`)
    );
  } catch {
    return true;
  }
}

export function maskUrlSensitiveParams(rawUrl: string): string {
  try {
    const parsed = new URL(rawUrl);
    let changed = false;
    if (parsed.searchParams.has("key")) {
      parsed.searchParams.set("key", "REDACTED");
      changed = true;
    }
    if (parsed.searchParams.has("api_key")) {
      parsed.searchParams.set("api_key", "REDACTED");
      changed = true;
    }
    return changed ? parsed.toString() : rawUrl;
  } catch {
    return rawUrl;
  }
}

function extractTokens(
  _url: string,
  requestBody: string | null,
  responseBody: string
): { promptTokens: number; completionTokens: number } {
  let promptTokens = 0;
  let completionTokens = 0;

  try {
    const resObj = JSON.parse(responseBody);
    // OpenAI usage payload
    if (resObj?.usage) {
      promptTokens = resObj.usage.prompt_tokens ?? 0;
      completionTokens = resObj.usage.completion_tokens ?? 0;
    }
    // Anthropic usage payload
    else if (resObj?.usage?.input_tokens || resObj?.usage?.output_tokens) {
      promptTokens = resObj.usage.input_tokens ?? 0;
      completionTokens = resObj.usage.output_tokens ?? 0;
    }
    // Gemini usage payload
    else if (resObj?.usageMetadata) {
      promptTokens = resObj.usageMetadata.promptTokenCount ?? 0;
      completionTokens = resObj.usageMetadata.candidatesTokenCount ?? 0;
    }
  } catch {
    // Non-JSON response
  }

  // Fallback to characters-based heuristic
  if (promptTokens === 0 && requestBody) {
    promptTokens = Math.round(requestBody.length / config.charsPerToken);
  }
  if (completionTokens === 0 && responseBody) {
    completionTokens = Math.round(responseBody.length / config.charsPerToken);
  }

  return { promptTokens, completionTokens };
}

// ---------------------------------------------------------------------------
// Simulated Failures Processor
// ---------------------------------------------------------------------------

async function processSimulatedFailures(
  settings: SimulationSettings,
  url: string,
  _method: HttpMethod
): Promise<{ statusCode: number; body: string; headers: Record<string, string> } | null> {
  // Apply artificial latency delay if configured
  if (settings.artificialLatencyMs > 0) {
    logger.info(`[Simulation] Delaying request by ${settings.artificialLatencyMs}ms`);
    await new Promise((res) => setTimeout(res, settings.artificialLatencyMs));
  }

  // Inject Offline Mode
  if (settings.offlineMode) {
    logger.warn(`[Simulation] Offline Mode active. Aborting request to ${url}`);
    throw new Error(`[Mock-Grid Simulation] Offline mode error: Cannot connect to ${url}`);
  }

  // Inject 429 Rate Limit
  if (settings.rateLimit429) {
    logger.warn(`[Simulation] Injecting 429 Rate Limit error for ${url}`);
    return {
      statusCode: 429,
      body: JSON.stringify({ error: "Too Many Requests", message: "Mocked 429 rate limit exceeded." }),
      headers: {
        "Content-Type": "application/json",
        "Retry-After": "30",
        "X-Mock-Injected": "true",
      },
    };
  }

  // Inject 500 Internal Error
  if (settings.serverError500) {
    logger.warn(`[Simulation] Injecting 500 Server error for ${url}`);
    return {
      statusCode: 500,
      body: JSON.stringify({ error: "Internal Server Error", message: "Mocked 500 server error." }),
      headers: {
        "Content-Type": "application/json",
        "X-Mock-Injected": "true",
      },
    };
  }

  return null;
}

// ---------------------------------------------------------------------------
// Intercepting fetch implementation
// ---------------------------------------------------------------------------

async function interceptedFetch(
  input: string | URL | Request,
  init?: RequestInit
): Promise<Response> {
  const url =
    typeof input === "string"
      ? input
      : input instanceof URL
        ? input.toString()
        : input.url;

  const method = (
    init?.method ??
    (typeof input !== "string" && !(input instanceof URL) ? input.method : "GET")
  ).toUpperCase() as HttpMethod;

  if (isPassthrough(url)) {
    return originalFetch(input, init);
  }

  const maskedUrl = maskUrlSensitiveParams(url);
  const traceId = randomUUID();
  const rootSpan = startTraceSpan(traceId, `fetch ${method} ${maskedUrl}`, "gateway_interception", {
    url: maskedUrl,
    method
  });

  // 1. Resolve active simulations
  const sim = await getSimulationSettings();
  try {
    const injected = await processSimulatedFailures(sim, maskedUrl, method);
    if (injected) {
      endTraceSpan(rootSpan.id, { statusCode: injected.statusCode });
      return new Response(injected.body, {
        status: injected.statusCode,
        headers: new Headers(injected.headers),
      });
    }
  } catch (err) {
    broadcastEvent({
      type: "error",
      url: maskedUrl,
      message: err instanceof Error ? err.message : String(err),
    });
    endTraceSpan(rootSpan.id, { error: err instanceof Error ? err.message : String(err) });
    throw err;
  }

  // Extract body payload
  let bodyStr: string | null = null;
  if (init?.body) {
    if (typeof init.body === "string") bodyStr = init.body;
    else if (init.body instanceof URLSearchParams) bodyStr = init.body.toString();
    else bodyStr = "[Binary Body]";
  }

  const isSafe = classifyRequestSafety(maskedUrl, method);

  // ── Replay Mode ───────────────────────────────────────────────────────────
  if (currentMode === "replay") {
    // If the request is unsafe, do not replay! Force live forwarding.
    if (!isSafe) {
      logger.info(`[REPLAY] Unsafe POST request to ${maskedUrl} classified. Forcing Live Forward.`);
    } else {
      logger.debug(`[REPLAY] ${method} ${maskedUrl}`);
      const requestHeaders: Record<string, string> = {};
      if (init?.headers) {
        try {
          const headersObj = new Headers(init.headers);
          headersObj.forEach((val, key) => {
            requestHeaders[key] = val;
          });
        } catch {
          // Ignore
        }
      }

      // Track sequence step for session
      const seq = sessionSequenceMap.get(currentSessionId) || 0;
      sessionSequenceMap.set(currentSessionId, seq + 1);

      const fingerprint = {
        url: maskedUrl,
        method,
        body: bodyStr,
        sessionId: currentSessionId,
        sequence: seq,
        requestHeaders
      };

      const dbSpan = startTraceSpan(traceId, "database_lookup", "db_lookup");
      const match = await findMatchV2(fingerprint);
      endTraceSpan(dbSpan.id);

      if (match) {
        const { call, strategy, score } = match;
        broadcastEvent({
          type: "mock_hit",
          url: maskedUrl,
          method,
          statusCode: call.statusCode,
          savedMs: call.latencyMs,
          savedCost: call.estimatedCost,
          matchStrategy: strategy,
          promptTokens: call.promptTokens,
          completionTokens: call.completionTokens,
          responseSize: call.responseSize,
        });

        logger.info(
          `[MOCK HIT] ${method} ${maskedUrl} — strategy: ${strategy}, score: ${score.toFixed(3)}`
        );

        endTraceSpan(rootSpan.id, {
          statusCode: call.statusCode,
          promptTokens: call.promptTokens,
          completionTokens: call.completionTokens,
          sizeBytes: call.responseSize
        });

        return new Response(call.responseBody, {
          status: call.statusCode,
          headers: new Headers(call.responseHeaders),
        });
      }

      // Replay miss
      broadcastEvent({ type: "mock_miss", url: maskedUrl, method });
      const errorMsg =
        `[Mock-Grid] No recorded mock found for safe endpoint ${method} ${maskedUrl}.\n` +
        `Run in "record" mode first to capture this transaction.`;
      logger.warn(errorMsg);
      endTraceSpan(rootSpan.id, { error: errorMsg });
      throw new Error(errorMsg);
    }
  }

  // ── Record Mode (or Unsafe Replay Forwarding) ─────────────────────────────
  logger.debug(`[FORWARD/RECORD] ${method} ${maskedUrl}`);
  const start = Date.now();
  let response: Response;

  const outSpan = startTraceSpan(traceId, `forward ${method} ${maskedUrl}`, "outbound_api");
  try {
    // Note: We MUST pass the original 'input' URL (unmasked) so the real API key goes to the server
    response = await originalFetch(input, init);
    endTraceSpan(outSpan.id, { statusCode: response.status });
  } catch (err) {
    endTraceSpan(outSpan.id, { error: err instanceof Error ? err.message : String(err) });
    broadcastEvent({
      type: "error",
      url: maskedUrl,
      message: err instanceof Error ? err.message : String(err),
    });
    endTraceSpan(rootSpan.id, { error: err instanceof Error ? err.message : String(err) });
    throw err;
  }

  const latencyMs = Date.now() - start;
  const cloned = response.clone();
  const responseBody = await cloned.text();
  const responseHeaders: Record<string, string> = {};
  response.headers.forEach((val, key) => {
    responseHeaders[key] = val;
  });

  const responseSize = Buffer.byteLength(responseBody, "utf8");
  const { promptTokens, completionTokens } = extractTokens(maskedUrl, bodyStr, responseBody);

  // Retrieve sequence step for session
  const seq = sessionSequenceMap.get(currentSessionId) || 0;
  sessionSequenceMap.set(currentSessionId, seq + 1);

  const callInput: CallInput = {
    sessionId: currentSessionId,
    url: maskedUrl,
    method,
    requestBody: bodyStr,
    responseBody,
    statusCode: response.status,
    responseHeaders,
    latencyMs,
    timestamp: Date.now(),
    promptTokens,
    completionTokens,
    responseSize,
    isSafe,
    normalizedUrl: normalizeUrl(maskedUrl),
    normalizedBody: normalizeBody(bodyStr),
    workflowId: currentSessionId,
    stepNumber: seq
  };

  // Persist asynchronously and execute drift audits
  recordCall(callInput).then(async () => {
    try {
      const match = db.prepare("SELECT id FROM calls WHERE url = ? AND method = ? AND session_id != ? LIMIT 1").get(callInput.url, callInput.method, callInput.sessionId) as any;
      if (match) {
        await detectResponseDrift(match.id, callInput.statusCode, callInput.responseBody, callInput.latencyMs);
      }
    } catch {
      // Ignore
    }
  }).catch((err) => {
    logger.error("Failed to persist call payload", err);
  });

  const estimatedCost = response.status === 200 ? callInput.responseSize : 0; // heuristic

  broadcastEvent({
    type: "live_call",
    url: maskedUrl,
    method,
    statusCode: response.status,
    latencyMs,
    estimatedCost,
    promptTokens,
    completionTokens,
    responseSize,
    isSafe,
  });

  logger.info(`[RECORDED] ${method} ${maskedUrl} — ${response.status} in ${latencyMs}ms`);

  endTraceSpan(rootSpan.id, {
    statusCode: response.status,
    promptTokens,
    completionTokens,
    sizeBytes: responseSize
  });

  return response;
}

// ---------------------------------------------------------------------------
// Low-level HTTP / HTTPS request patch
// ---------------------------------------------------------------------------

function createPatchRequest(protocol: "http:" | "https:") {
  const original = protocol === "http:" ? originalHttpRequest : originalHttpsRequest;

  return function patchedRequest(
    this: unknown,
    urlOrOptions: string | URL | http.RequestOptions,
    optionsOrCallback?: http.RequestOptions | ((res: http.IncomingMessage) => void),
    callback?: (res: http.IncomingMessage) => void
  ): http.ClientRequest {
    let resolvedOptions: http.RequestOptions = {};
    let resolvedUrl = "";

    // Parse options arguments in same way Node.js HTTP/HTTPS module does
    if (typeof urlOrOptions === "string") {
      resolvedUrl = urlOrOptions;
      if (typeof optionsOrCallback === "object") {
        resolvedOptions = optionsOrCallback;
      }
    } else if (urlOrOptions instanceof URL) {
      resolvedUrl = urlOrOptions.toString();
      if (typeof optionsOrCallback === "object") {
        resolvedOptions = optionsOrCallback;
      }
    } else {
      resolvedOptions = urlOrOptions;
      const host = resolvedOptions.hostname || resolvedOptions.host || "localhost";
      const path = resolvedOptions.path || "/";
      resolvedUrl = `${protocol}//${host}${path}`;
    }

    const method = (resolvedOptions.method || "GET").toUpperCase() as HttpMethod;

    // Check passthrough (unmasked)
    if (isPassthrough(resolvedUrl)) {
      return original.apply(this, arguments as any);
    }

    const maskedUrl = maskUrlSensitiveParams(resolvedUrl);

    // Since low-level http.request returns a stream, we intercept the write/end events to capture the body
    let requestBody = "";
    const callbackFn = callback || (typeof optionsOrCallback === "function" ? optionsOrCallback : undefined);

    // Note: We MUST call 'original' with the real URL (urlOrOptions, resolvedOptions) so it hits the real servers correctly
    const clientRequest = original.call(
      this,
      urlOrOptions as any,
      resolvedOptions as any,
      (res: http.IncomingMessage) => {
        // Intercept response stream
        let responseBody = "";
        res.on("data", (chunk: Buffer) => {
          responseBody += chunk.toString("utf8");
        });

        res.on("end", () => {
          // Record response once the stream closes
          const isSafe = classifyRequestSafety(maskedUrl, method);
          const responseHeaders: Record<string, string> = {};
          for (const key of Object.keys(res.headers)) {
            const val = res.headers[key];
            if (val) responseHeaders[key] = Array.isArray(val) ? val.join(", ") : val;
          }

          const responseSize = Buffer.byteLength(responseBody, "utf8");
          const { promptTokens, completionTokens } = extractTokens(maskedUrl, requestBody || null, responseBody);

          const seq = sessionSequenceMap.get(currentSessionId) || 0;
          sessionSequenceMap.set(currentSessionId, seq + 1);

          const callInput: CallInput = {
            sessionId: currentSessionId,
            url: maskedUrl,
            method,
            requestBody: requestBody || null,
            responseBody,
            statusCode: res.statusCode || 200,
            responseHeaders,
            latencyMs: 150, // default placeholder for socket stream
            timestamp: Date.now(),
            promptTokens,
            completionTokens,
            responseSize,
            isSafe,
            normalizedUrl: normalizeUrl(maskedUrl),
            normalizedBody: normalizeBody(requestBody || null),
            workflowId: currentSessionId,
            stepNumber: seq
          };

          // Persist and broadcast (using maskedUrl)
          if (currentMode === "record" || !isSafe) {
            recordCall(callInput).then(async () => {
              try {
                const match = db.prepare("SELECT id FROM calls WHERE url = ? AND method = ? AND session_id != ? LIMIT 1").get(callInput.url, callInput.method, callInput.sessionId) as any;
                if (match) {
                  await detectResponseDrift(match.id, callInput.statusCode, callInput.responseBody, callInput.latencyMs);
                }
              } catch {
                // Ignore
              }
            }).catch(() => {});
            broadcastEvent({
              type: "live_call",
              url: maskedUrl,
              method,
              statusCode: res.statusCode || 200,
              latencyMs: 150,
              estimatedCost: 0,
              promptTokens,
              completionTokens,
              responseSize,
              isSafe,
            });
          }
        });

        if (callbackFn) callbackFn(res);
      }
    );

    const originalWrite = clientRequest.write;
    clientRequest.write = function (chunk: any, _encoding?: any, _cb?: any) {
      if (chunk) {
        requestBody += Buffer.isBuffer(chunk) ? chunk.toString("utf8") : String(chunk);
      }
      return originalWrite.apply(this, arguments as any);
    };

    const originalEnd = clientRequest.end;
    clientRequest.end = function (chunk: any, _encoding?: any, _cb?: any) {
      if (chunk) {
        requestBody += Buffer.isBuffer(chunk) ? chunk.toString("utf8") : String(chunk);
      }
      return originalEnd.apply(this, arguments as any);
    };

    return clientRequest;
  };
}

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

export function initProxy(options?: {
  mode?: InterceptorMode;
  sessionId?: string;
}): void {
  if (isInstalled) return;

  if (options?.mode) currentMode = options.mode;
  if (options?.sessionId) currentSessionId = options.sessionId;

  // Intercept global fetch
  originalFetch = globalThis.fetch;
  globalThis.fetch = interceptedFetch as typeof globalThis.fetch;

  // Intercept socket level HTTP/HTTPS requests
  http.request = createPatchRequest("http:");
  https.request = createPatchRequest("https:");

  isInstalled = true;
  logger.info(`Proxy fully installed — mode: ${currentMode}, session: ${currentSessionId}`);

  broadcastEvent({
    type: "mode_change",
    mode: currentMode,
  });
}

export function setMode(mode: InterceptorMode, sessionId?: string): void {
  const previous = currentMode;
  currentMode = mode;

  if (sessionId) {
    currentSessionId = sessionId;
  } else if (mode !== previous) {
    currentSessionId = randomUUID();
  }

  logger.info(`Mode changed: ${previous} → ${mode} (session: ${currentSessionId})`);
  broadcastEvent({ type: "mode_change", mode });
}

export function getProxyState(): {
  mode: InterceptorMode;
  sessionId: string;
  isInstalled: boolean;
} {
  return {
    mode: currentMode,
    sessionId: currentSessionId,
    isInstalled,
  };
}

export function teardownProxy(): void {
  if (!isInstalled) return;

  globalThis.fetch = originalFetch;
  http.request = originalHttpRequest;
  https.request = originalHttpsRequest;

  isInstalled = false;
  logger.info("Proxy uninstalled — original HTTP implementations restored");
}
