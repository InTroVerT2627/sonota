/**
 * dashboard/components/EventLog.tsx
 *
 * Real-time event logging viewer.
 * Provides live scrolling list of network intercepts, cache hits,
 * rate limit simulations, and mode changes. Styled with Tailwind CSS.
 */

"use client";

import type { MockGridEvent } from "../../shared/types";

interface EventLogProps {
  events: MockGridEvent[];
}

function dotClass(type: MockGridEvent["type"]): string {
  switch (type) {
    case "live_call":   return "w-2.5 h-2.5 rounded-full mt-1.5 flex-shrink-0 bg-blue-500 shadow-[0_0_8px_rgba(59,130,246,0.5)]";
    case "mock_hit":    return "w-2.5 h-2.5 rounded-full mt-1.5 flex-shrink-0 bg-blue-500 shadow-[0_0_8px_rgba(59,130,246,0.5)]";
    case "mock_miss":   return "w-2.5 h-2.5 rounded-full mt-1.5 flex-shrink-0 bg-red-500 shadow-[0_0_8px_rgba(239,68,68,0.5)]";
    case "mode_change": return "w-2.5 h-2.5 rounded-full mt-1.5 flex-shrink-0 bg-blue-500 shadow-[0_0_8px_rgba(59,130,246,0.5)]";
    case "simulation_update": return "w-2.5 h-2.5 rounded-full mt-1.5 flex-shrink-0 bg-blue-500 shadow-[0_0_8px_rgba(59,130,246,0.5)]";
    case "error":       return "w-2.5 h-2.5 rounded-full mt-1.5 flex-shrink-0 bg-red-600 shadow-[0_0_8px_rgba(220,38,38,0.5)]";
  }
}

function formatTime(iso: string): string {
  try {
    return new Date(iso).toLocaleTimeString("en-US", {
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hour12: false,
    });
  } catch {
    return "--:--:--";
  }
}

function truncateUrl(url: string, max = 50): string {
  try {
    const u = new URL(url);
    const path = u.pathname + u.search;
    const host = u.hostname;
    if (host.length + path.length > max) {
      return host + path.slice(0, max - host.length - 1) + "…";
    }
    return host + path;
  } catch {
    return url.slice(0, max);
  }
}

function EventRow({ event }: { event: MockGridEvent }) {
  const time = formatTime(event.timestamp);

  if (event.type === "mode_change") {
    return (
      <li className="flex gap-3 px-5 py-3 border-b border-gray-200 hover:bg-gray-50/55 transition-colors">
        <span className={dotClass(event.type)} />
        <div className="flex-1">
          <div className="text-xs font-semibold text-black">
            Interceptor mode changed to <strong className="text-[#2563EB] uppercase">{event.mode}</strong>
          </div>
        </div>
        <span className="text-[10px] font-mono text-[#6B7280]">{time}</span>
      </li>
    );
  }

  if (event.type === "simulation_update") {
    return (
      <li className="flex gap-3 px-5 py-3 border-b border-gray-200 hover:bg-gray-50/55 transition-colors">
        <span className={dotClass(event.type)} />
        <div className="flex-1">
          <div className="text-xs font-semibold text-black">
            Failure simulation config settings synchronized
          </div>
          <div className="flex flex-wrap gap-2 mt-1">
            <span className={`text-[9px] px-1 rounded font-semibold ${event.settings.offlineMode ? "bg-red-50 text-[#DC2626] border border-red-200" : "bg-gray-50 text-[#9CA3AF]"}`}>
              Offline: {event.settings.offlineMode ? "ON" : "OFF"}
            </span>
            <span className={`text-[9px] px-1 rounded font-semibold ${event.settings.rateLimit429 ? "bg-red-50 text-[#DC2626] border border-red-200" : "bg-gray-50 text-[#9CA3AF]"}`}>
              429 Injected: {event.settings.rateLimit429 ? "ON" : "OFF"}
            </span>
            <span className={`text-[9px] px-1 rounded font-semibold ${event.settings.artificialLatencyMs > 0 ? "bg-blue-50 text-[#2563EB] border border-blue-200" : "bg-gray-50 text-[#9CA3AF]"}`}>
              Delay: {event.settings.artificialLatencyMs}ms
            </span>
          </div>
        </div>
        <span className="text-[10px] font-mono text-[#6B7280]">{time}</span>
      </li>
    );
  }

  if (event.type === "error") {
    return (
      <li className="flex gap-3 px-5 py-3 border-b border-gray-200 hover:bg-gray-50/55 transition-colors">
        <span className={dotClass(event.type)} />
        <div className="flex-1">
          <div className="text-xs font-semibold text-[#DC2626]">
            <strong>Error</strong>{event.url ? ` — ${truncateUrl(event.url)}` : ""}
          </div>
          <div className="text-[10px] text-[#6B7280] mt-1 font-semibold">
            {event.message.slice(0, 100)}
          </div>
        </div>
        <span className="text-[10px] font-mono text-[#6B7280]">{time}</span>
      </li>
    );
  }

  const url = "url" in event ? event.url : "";
  const method = "method" in event ? event.method : "GET";

  return (
    <li className="flex gap-3 px-5 py-3 border-b border-gray-200 hover:bg-gray-50/55 transition-colors">
      <span className={dotClass(event.type)} />
      <div className="flex-1">
        <div className="text-xs text-black font-mono">
          <strong className="text-black font-bold">{method}</strong> {truncateUrl(url)}
        </div>
        <div className="flex flex-wrap gap-2 items-center mt-1">
          {event.type === "live_call" && (
            <>
              <span className="text-[9px] font-bold px-1 py-0.5 rounded bg-blue-50 text-[#2563EB] uppercase border border-blue-100">
                Live
              </span>
              <span className="text-[10px] text-[#6B7280] font-mono">
                {event.latencyMs}ms · {event.statusCode} · {event.responseSize} B
              </span>
              <span className={`text-[9px] px-1 py-0.5 rounded font-bold uppercase ${event.isSafe ? "bg-blue-50 text-[#2563EB] border border-blue-100" : "bg-red-50 text-[#DC2626] border border-red-100"}`}>
                {event.isSafe ? "Safe" : "Unsafe"}
              </span>
            </>
          )}
          {event.type === "mock_hit" && (
            <>
              <span className="text-[9px] font-bold px-1 py-0.5 rounded bg-blue-50 text-[#2563EB] uppercase border border-blue-100">
                Mock Hit
              </span>
              <span className="text-[10px] text-[#2563EB] font-mono font-semibold">
                saved {event.savedMs}ms · ${event.savedCost.toFixed(4)}
              </span>
              <span className="text-[9px] px-1 py-0.5 rounded bg-gray-100 text-[#374151] uppercase font-semibold font-mono">
                {event.matchStrategy}
              </span>
            </>
          )}
          {event.type === "mock_miss" && (
            <span className="text-[9px] font-bold px-1 py-0.5 rounded bg-red-50 text-[#DC2626] uppercase border border-red-100">
              Miss
            </span>
          )}
        </div>
      </div>
      <span className="text-[10px] font-mono text-[#6B7280]">{time}</span>
    </li>
  );
}

export default function EventLog({ events }: EventLogProps) {
  return (
    <div className="bg-white border border-gray-200 rounded-3xl shadow-md overflow-hidden relative flex flex-col h-[380px]">
      <div className="absolute top-0 left-0 right-0 h-1 bg-gradient-to-r from-blue-500 to-blue-600" />
      {/* Header */}
      <div className="flex items-center justify-between border-b border-gray-200 px-5 py-4 mt-1">
        <span className="text-xs font-semibold tracking-wider uppercase text-[#374151]">
          ⚡ Live Event Stream
        </span>
        {events.length > 0 && (
          <span className="px-2 py-0.5 text-[10px] font-semibold bg-gray-100 border border-gray-200 rounded-full text-[#374151]">
            {events.length} events
          </span>
        )}
      </div>

      {events.length === 0 ? (
        <div className="flex-1 flex flex-col items-center justify-center text-center text-[#6B7280] p-8 gap-1.5">
          <span className="text-2xl opacity-50">📡</span>
          <span className="text-xs font-semibold">Waiting for API traffic…</span>
          <span className="text-[11px] text-[#6B7280]">
            Run an agent loop with <code className="bg-gray-100 px-1 py-0.5 rounded text-[#374151] text-[10px]">mockgrid record</code>
          </span>
        </div>
      ) : (
        <ul className="flex-1 overflow-y-auto" aria-label="Live event stream" role="list">
          {events.map((event, i) => (
            <EventRow key={`${event.timestamp}-${i}`} event={event} />
          ))}
        </ul>
      )}
    </div>
  );
}
