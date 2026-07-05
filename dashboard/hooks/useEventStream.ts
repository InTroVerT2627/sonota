/**
 * dashboard/hooks/useEventStream.ts
 *
 * React hook that opens an SSE connection to /api/stream and
 * accumulates events into a typed state array.
 *
 * Features:
 *  - Auto-reconnects with exponential backoff on connection drop
 *  - Caps the event list at `maxEvents` to prevent memory growth
 *  - Exposes derived cost/latency totals as computed values
 *  - Type-narrows each event variant for safe consumption in components
 *  - Syncs failure injection SimulationSettings in real-time
 */

"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { InterceptorMode, MockGridEvent, SimulationSettings } from "../../shared/types";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export interface EventStreamState {
  events: MockGridEvent[];
  mode: InterceptorMode;
  totalSavedCost: number;
  totalSavedMs: number;
  liveCallCount: number;
  mockHitCount: number;
  mockMissCount: number;
  isConnected: boolean;
  simulationSettings: SimulationSettings;
  updateSimulation: (settings: Partial<SimulationSettings>) => Promise<void>;
}

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------

const MAX_EVENTS = 200;
const INITIAL_RETRY_MS = 1_000;
const MAX_RETRY_MS = 30_000;

const DEFAULT_SIMULATION: SimulationSettings = {
  offlineMode: false,
  rateLimit429: false,
  serverError500: false,
  artificialLatencyMs: 0,
};

// ---------------------------------------------------------------------------
// Hook
// ---------------------------------------------------------------------------

export function useEventStream(): EventStreamState {
  const [events, setEvents] = useState<MockGridEvent[]>([]);
  const [mode, setMode] = useState<InterceptorMode>("record");
  const [totalSavedCost, setTotalSavedCost] = useState(0);
  const [totalSavedMs, setTotalSavedMs] = useState(0);
  const [liveCallCount, setLiveCallCount] = useState(0);
  const [mockHitCount, setMockHitCount] = useState(0);
  const [mockMissCount, setMockMissCount] = useState(0);
  const [isConnected, setIsConnected] = useState(false);
  
  const [simulationSettings, setSimulationSettings] = useState<SimulationSettings>(DEFAULT_SIMULATION);

  const retryMs = useRef(INITIAL_RETRY_MS);
  const retryTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const esRef = useRef<EventSource | null>(null);

  const connect = useCallback(() => {
    if (esRef.current) {
      esRef.current.close();
    }

    const es = new EventSource("/api/stream");
    esRef.current = es;

    es.onopen = () => {
      setIsConnected(true);
      retryMs.current = INITIAL_RETRY_MS;
    };

    es.onmessage = (e: MessageEvent<string>) => {
      try {
        const event = JSON.parse(e.data) as MockGridEvent;

        setEvents((prev) => {
          const next = [event, ...prev];
          return next.length > MAX_EVENTS ? next.slice(0, MAX_EVENTS) : next;
        });

        // Update derived counters
        if (event.type === "mock_hit") {
          setTotalSavedCost((c) => c + event.savedCost);
          setTotalSavedMs((ms) => ms + event.savedMs);
          setMockHitCount((n) => n + 1);
        } else if (event.type === "live_call") {
          setLiveCallCount((n) => n + 1);
        } else if (event.type === "mock_miss") {
          setMockMissCount((n) => n + 1);
        } else if (event.type === "mode_change") {
          setMode(event.mode);
        } else if (event.type === "simulation_update") {
          setSimulationSettings(event.settings);
        }
      } catch {
        // Malformed event — skip silently
      }
    };

    es.onerror = () => {
      setIsConnected(false);
      es.close();
      esRef.current = null;

      // Exponential backoff reconnect
      retryTimer.current = setTimeout(() => {
        retryMs.current = Math.min(retryMs.current * 2, MAX_RETRY_MS);
        connect();
      }, retryMs.current);
    };
  }, []);

  // Update simulation settings via API
  const updateSimulation = async (newSettings: Partial<SimulationSettings>) => {
    try {
      const res = await fetch("/api/simulation", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(newSettings),
      });
      if (!res.ok) throw new Error("Failed to update simulation settings");
      const data = (await res.json()) as SimulationSettings;
      setSimulationSettings(data);
    } catch (err) {
      console.error(err);
    }
  };

  useEffect(() => {
    // Fetch initial mode
    void fetch("/api/mode")
      .then((r) => r.json())
      .then((data: { mode: InterceptorMode }) => setMode(data.mode))
      .catch(() => {/* ignore */});

    // Fetch initial simulation settings
    void fetch("/api/simulation")
      .then((r) => r.json())
      .then((data: SimulationSettings) => setSimulationSettings(data))
      .catch(() => {/* ignore */});

    connect();

    return () => {
      esRef.current?.close();
      if (retryTimer.current) clearTimeout(retryTimer.current);
    };
  }, [connect]);

  return {
    events,
    mode,
    totalSavedCost,
    totalSavedMs,
    liveCallCount,
    mockHitCount,
    mockMissCount,
    isConnected,
    simulationSettings,
    updateSimulation,
  };
}
