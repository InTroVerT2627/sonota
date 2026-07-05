/**
 * interceptor/events.ts
 *
 * In-process pub/sub broadcaster for Mock-Grid SSE events.
 *
 * Architecture:
 *  - Producer: interceptor/proxy.ts calls broadcastEvent()
 *  - Consumer: dashboard/app/api/stream/route.ts calls subscribe()
 *
 * Cross-process bridge (for CLI ↔ Dashboard two-process mode):
 *  When running as a separate CLI process, the interceptor cannot share
 *  memory with the Next.js dashboard process. Call enableHttpBridge(url)
 *  to also forward every event to the dashboard's /api/events endpoint via
 *  a fire-and-forget HTTP POST. The dashboard route receives the POST and
 *  re-broadcasts it to its local SSE subscribers. The dashboard process
 *  never calls enableHttpBridge(), preventing infinite loops.
 *
 * Features:
 *  - Ring buffer: stores the last N events so late-connecting dashboard
 *    clients receive recent history immediately on subscribe.
 *  - Typed events: every event variant is discriminated-union typed.
 *  - Unsubscribe: subscribe() returns a cleanup function.
 *  - HTTP bridge: optional forwarding to a dashboard process.
 */

import { config } from "../shared/config";
import { createLogger } from "../shared/logger";
import type { MockGridEvent } from "../shared/types";

const logger = createLogger("events");

/**
 * Helper: strip `timestamp` from each member of the MockGridEvent union
 * while preserving the discriminant `type` field for type narrowing.
 * Using `Omit` directly on a union collapses all members — this approach
 * distributes the Omit correctly over each variant.
 */
type OmitTimestamp<T> = T extends unknown ? Omit<T, "timestamp"> : never;

// ---------------------------------------------------------------------------
// Listener type
// ---------------------------------------------------------------------------

type EventListener = (event: MockGridEvent) => void;

// ---------------------------------------------------------------------------
// Module-level state (intentional singleton — one event bus per process)
// ---------------------------------------------------------------------------

/** Active push-listeners (one per connected dashboard SSE client) */
const listeners = new Set<EventListener>();

/**
 * Fixed-size ring buffer of recent events.
 * Allows new dashboard clients to "catch up" without a separate HTTP fetch.
 */
const eventBuffer: MockGridEvent[] = [];

/** URL of the dashboard process for cross-process event forwarding */
let httpBridgeUrl: string | null = null;

// ---------------------------------------------------------------------------
// HTTP bridge (cross-process forwarding)
// ---------------------------------------------------------------------------

/**
 * Enable forwarding of all events to a remote dashboard process.
 * Call this ONLY from the CLI process — never from the dashboard process itself.
 *
 * @param dashboardUrl  Base URL, e.g. "http://localhost:3000"
 */
export function enableHttpBridge(dashboardUrl: string): void {
  httpBridgeUrl = dashboardUrl.replace(/\/$/, "");
  logger.info(`HTTP bridge enabled → ${httpBridgeUrl}/api/events`);
}

/**
 * Fire-and-forget POST to the dashboard process.
 * Failures are silently swallowed — the dashboard may not be running.
 */
async function forwardToDashboard(event: MockGridEvent): Promise<void> {
  if (!httpBridgeUrl) return;
  try {
    await fetch(`${httpBridgeUrl}/api/events`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        // Prevents the dashboard from re-forwarding the event back to itself
        "X-MockGrid-Bridge": "1",
      },
      body: JSON.stringify(event),
    });
  } catch {
    // Dashboard may not be running — silently ignore
  }
}

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

/**
 * Publish an event to all active listeners and append it to the ring buffer.
 * Also forwards to the dashboard process if the HTTP bridge is enabled.
 *
 * Called by the proxy on every intercepted request/response cycle.
 * Timestamp is injected here so callers never have to manage it.
 */
export function broadcastEvent(
  event: OmitTimestamp<MockGridEvent>
): void {
  const stamped = {
    ...event,
    timestamp: new Date().toISOString(),
  } as MockGridEvent;

  // Append to ring buffer, evict oldest if full
  eventBuffer.push(stamped);
  if (eventBuffer.length > config.eventBufferSize) {
    eventBuffer.shift();
  }

  logger.debug(`Broadcasting: ${stamped.type}`, {
    listeners: listeners.size,
    bridge: httpBridgeUrl !== null,
  });

  for (const listener of listeners) {
    try {
      listener(stamped);
    } catch (err) {
      // A single bad listener must not break others
      logger.warn("Listener threw during broadcastEvent", err);
    }
  }

  // Non-blocking: forward to dashboard process if bridge is enabled
  void forwardToDashboard(stamped);
}

/**
 * Subscribe to the event stream.
 *
 * @param listener       Called synchronously for every future event.
 * @param replayBuffer   If true, immediately replay buffered events to the
 *                       new subscriber. Defaults to true.
 * @returns Unsubscribe function — call when the SSE connection closes.
 */
export function subscribe(
  listener: EventListener,
  replayBuffer = true
): () => void {
  listeners.add(listener);
  logger.debug(`Subscriber added — total: ${listeners.size}`);

  if (replayBuffer && eventBuffer.length > 0) {
    logger.debug(`Replaying ${eventBuffer.length} buffered event(s) to new subscriber`);
    for (const event of [...eventBuffer]) {
      try {
        listener(event);
      } catch (err) {
        logger.warn("Listener threw during buffer replay", err);
      }
    }
  }

  return function unsubscribe() {
    listeners.delete(listener);
    logger.debug(`Subscriber removed — total: ${listeners.size}`);
  };
}

/**
 * Returns a snapshot of the current ring buffer.
 * Used by the dashboard REST API for initial page-load hydration.
 */
export function getBufferedEvents(): readonly MockGridEvent[] {
  return [...eventBuffer];
}

/**
 * Clears all listeners and the ring buffer.
 * Primarily for test teardown — resets the module to a clean state.
 */
export function reset(): void {
  listeners.clear();
  eventBuffer.length = 0;
  httpBridgeUrl = null;
}
