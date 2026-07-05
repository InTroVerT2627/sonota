/**
 * interceptor/observability.ts
 *
 * Observability, Trace Waterfall, and Performance Profiling context manager.
 * Tracks correlation IDs, request IDs, database spans, and API latency waterfalls.
 */

import { randomUUID } from "node:crypto";
import { getProviderName } from "./hybrid_matcher_v2";

export interface TraceSpan {
  id: string;
  traceId: string;
  parentId?: string;
  name: string;
  type: "gateway_interception" | "db_lookup" | "outbound_api" | "normalizer" | "embeddings";
  url?: string;
  method?: string;
  startTime: number;
  endTime?: number;
  durationMs?: number;
  statusCode?: number;
  promptTokens?: number;
  completionTokens?: number;
  sizeBytes?: number;
  error?: string;
}

// In-Memory active trace trace store
const traceSpans: TraceSpan[] = [];

/**
 * Starts a new distributed trace span context.
 */
export function startTraceSpan(
  traceId: string,
  name: string,
  type: TraceSpan["type"],
  options: Partial<TraceSpan> = {}
): TraceSpan {
  const span: TraceSpan = {
    id: randomUUID(),
    traceId,
    name,
    type,
    startTime: performance.now(),
    ...options
  };
  
  traceSpans.push(span);
  
  // Cap in-memory traces to prevent memory leaks (e.g. max 5000 spans)
  if (traceSpans.length > 5000) {
    traceSpans.shift();
  }

  return span;
}

/**
 * Closes an active trace span, calculating durations.
 */
export function endTraceSpan(
  spanId: string,
  details: Partial<Omit<TraceSpan, "id" | "startTime">> = {}
): TraceSpan | null {
  const span = traceSpans.find((s) => s.id === spanId);
  if (!span) return null;

  span.endTime = performance.now();
  span.durationMs = parseFloat((span.endTime - span.startTime).toFixed(3));
  Object.assign(span, details);

  return span;
}

/**
 * Returns all spans recorded for a specific trace ID (request flow).
 */
export function getTraceSpansForTrace(traceId: string): TraceSpan[] {
  return traceSpans.filter((s) => s.traceId === traceId);
}

/**
 * Returns the latest traced requests waterfall profile for the dashboard.
 */
export function getTraceWaterfallLogs(): any[] {
  // Group spans by traceId
  const traces = new Map<string, TraceSpan[]>();
  traceSpans.forEach((span) => {
    const list = traces.get(span.traceId) || [];
    list.push(span);
    traces.set(span.traceId, list);
  });

  return Array.from(traces.entries()).map(([traceId, spans]) => {
    const rootSpan = spans.find((s) => s.type === "gateway_interception");
    const totalDuration = spans.reduce((sum, s) => sum + (s.durationMs || 0), 0);
    const apiCall = spans.find((s) => s.type === "outbound_api");
    const provider = apiCall?.url ? getProviderName(apiCall.url) : "Cache DB";

    return {
      traceId,
      name: rootSpan?.name || "API Interception",
      provider,
      url: rootSpan?.url || apiCall?.url || "Unknown",
      method: rootSpan?.method || apiCall?.method || "GET",
      statusCode: rootSpan?.statusCode || apiCall?.statusCode || 200,
      totalDurationMs: parseFloat(totalDuration.toFixed(3)),
      spanCount: spans.length,
      spans: spans.map((s) => ({
        id: s.id,
        name: s.name,
        type: s.type,
        startOffsetMs: parseFloat((s.startTime - (rootSpan?.startTime || s.startTime)).toFixed(3)),
        durationMs: s.durationMs || 0,
        promptTokens: s.promptTokens,
        completionTokens: s.completionTokens,
        sizeBytes: s.sizeBytes,
        error: s.error
      }))
    };
  }).reverse().slice(0, 50); // limit to latest 50 request waterfall flows
}
