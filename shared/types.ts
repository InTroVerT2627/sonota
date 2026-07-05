/**
 * shared/types.ts
 *
 * Canonical type definitions for Mock-Grid.
 * Imported by interceptor, dashboard API routes, and CLI alike.
 * These are pure data shapes — no runtime logic lives here.
 */

// ---------------------------------------------------------------------------
// Interceptor operating modes
// ---------------------------------------------------------------------------

export type InterceptorMode = "record" | "replay";

// ---------------------------------------------------------------------------
// A single recorded API call — the atomic unit of the storage layer
// ---------------------------------------------------------------------------

export interface RecordedCall {
  /** UUID v4 primary key */
  id: string;

  /** Groups calls belonging to a single agent run */
  sessionId: string;

  /**
   * Monotonic index within the session (0-based).
   * Used for ordered replay when exact matching is ambiguous.
   */
  sequence: number;

  /** Full request URL including query params */
  url: string;

  /** HTTP verb */
  method: HttpMethod;

  /** Serialised request body, null for GET/HEAD */
  requestBody: string | null;

  /** Raw response body as text */
  responseBody: string;

  /** HTTP status code returned by the upstream server */
  statusCode: number;

  /** Response headers as a plain key-value map */
  responseHeaders: Record<string, string>;

  /** Round-trip latency in milliseconds (recorded once, replayed as metadata) */
  latencyMs: number;

  /**
   * Dollar-cost estimate for this API call.
   * Computed at record time using provider-specific heuristics.
   */
  estimatedCost: number;

  /** Unix timestamp (ms) when the call was made */
  timestamp: number;

  /** Prompt tokens for LLM requests (or 0 for non-LLM) */
  promptTokens: number;

  /** Completion tokens for LLM requests (or 0 for non-LLM) */
  completionTokens: number;

  /** Response size in bytes (bandwidth tracking) */
  responseSize: number;

  /** True if the API is classified as Safe (GET, search, completions) vs state-modifying */
  isSafe: boolean;

  /** V2.0 Gateway Caching & Context Metadata */
  normalizedUrl?: string | null;
  normalizedBody?: string | null;
  workflowId?: string | null;
  stepNumber?: number;
  ttlSeconds?: number | null;
  expirationTimestamp?: number | null;
}

// ---------------------------------------------------------------------------
// Subset written to the DB at record time (id, sequence auto-computed)
// ---------------------------------------------------------------------------

export type CallInput = Omit<RecordedCall, "id" | "sequence" | "estimatedCost">;

// ---------------------------------------------------------------------------
// Minimum fingerprint used for request matching
// ---------------------------------------------------------------------------

export interface RequestFingerprint {
  url: string;
  method: HttpMethod;
  body: string | null;
}

// ---------------------------------------------------------------------------
// SSE event shapes emitted by the interceptor and consumed by the dashboard
// ---------------------------------------------------------------------------

export type MockGridEventType =
  | "live_call"
  | "mock_hit"
  | "mock_miss"
  | "mode_change"
  | "simulation_update"
  | "error";

interface BaseEvent {
  /** ISO-8601 timestamp, added by broadcastEvent */
  timestamp: string;
}

export interface LiveCallEvent extends BaseEvent {
  type: "live_call";
  url: string;
  method: HttpMethod;
  statusCode: number;
  latencyMs: number;
  estimatedCost: number;
  promptTokens: number;
  completionTokens: number;
  responseSize: number;
  isSafe: boolean;
}

export interface MockHitEvent extends BaseEvent {
  type: "mock_hit";
  url: string;
  method: HttpMethod;
  statusCode: number;
  /** Latency saved by not hitting the real network */
  savedMs: number;
  /** Cost avoided by serving from the mock store */
  savedCost: number;
  /** How the match was found */
  matchStrategy: "exact" | "normalized" | "semantic";
  promptTokens: number;
  completionTokens: number;
  responseSize: number;
}

export interface MockMissEvent extends BaseEvent {
  type: "mock_miss";
  url: string;
  method: HttpMethod;
}

export interface ModeChangeEvent extends BaseEvent {
  type: "mode_change";
  mode: InterceptorMode;
}

export interface SimulationUpdateEvent extends BaseEvent {
  type: "simulation_update";
  settings: SimulationSettings;
}

export interface ErrorEvent extends BaseEvent {
  type: "error";
  message: string;
  url?: string;
}

export type MockGridEvent =
  | LiveCallEvent
  | MockHitEvent
  | MockMissEvent
  | ModeChangeEvent
  | SimulationUpdateEvent
  | ErrorEvent;

// ---------------------------------------------------------------------------
// Session metadata (aggregate view used by the dashboard)
// ---------------------------------------------------------------------------

export interface Session {
  id: string;
  /** Number of calls recorded in this session */
  callCount: number;
  /** Total estimated cost of all calls */
  totalCost: number;
  /** Total latency across all calls (ms) */
  totalLatencyMs: number;
  /** Unix timestamp (ms) of the first call */
  startedAt: number;
  /** Unix timestamp (ms) of the most recent call */
  lastCallAt: number;
}

// ---------------------------------------------------------------------------
// Cost ledger entry (per-provider breakdown)
// ---------------------------------------------------------------------------

export interface CostEntry {
  provider: string;
  callCount: number;
  totalCost: number;
  savedCost: number;
}

// ---------------------------------------------------------------------------
// Matching result — returned by the matching engine
// ---------------------------------------------------------------------------

export interface MatchResult {
  call: RecordedCall;
  strategy: "exact" | "normalized" | "semantic";
  /** Similarity score [0, 1]; always 1 for exact matches */
  score: number;
}

// ---------------------------------------------------------------------------
// HTTP utilities
// ---------------------------------------------------------------------------

export type HttpMethod =
  | "GET"
  | "POST"
  | "PUT"
  | "PATCH"
  | "DELETE"
  | "HEAD"
  | "OPTIONS"
  | "TRACE";

// ---------------------------------------------------------------------------
// CLI argument shapes
// ---------------------------------------------------------------------------

export interface CliArgs {
  command: "record" | "replay";
  /** Path to the agent script to run */
  scriptPath: string;
  /** Optional session ID override */
  sessionId?: string;
}

// ---------------------------------------------------------------------------
// Failure Injection & Latency Simulation Settings
// ---------------------------------------------------------------------------

export interface SimulationSettings {
  offlineMode: boolean;
  rateLimit429: boolean;
  serverError500: boolean;
  artificialLatencyMs: number;
}

// ---------------------------------------------------------------------------
// Raw SQLite row shape (snake_case, from node:sqlite)
// Mapped to RecordedCall by the store layer
// ---------------------------------------------------------------------------

export interface CallRow {
  id: string;
  session_id: string;
  sequence: number;
  url: string;
  method: string;
  request_body: string | null;
  response_body: string;
  status_code: number;
  response_headers: string; // JSON string
  latency_ms: number;
  estimated_cost: number;
  timestamp: number;
  prompt_tokens: number;
  completion_tokens: number;
  response_size: number;
  is_safe: number; // 0 or 1
  normalized_url?: string | null;
  normalized_body?: string | null;
  workflow_id?: string | null;
  step_number?: number;
  ttl_seconds?: number | null;
  expiration_timestamp?: number | null;
}
