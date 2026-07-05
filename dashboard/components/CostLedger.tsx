/**
 * dashboard/components/CostLedger.tsx
 *
 * Real-time metric card displaying API costs avoided, latency saved,
 * LLM token usage details, cache hit ratios, and bandwidth saved.
 * Fully styled with Tailwind CSS and custom numbers animation.
 */

"use client";

import { useEffect, useRef, useState } from "react";
import { Coins, Cpu, Database, Clock } from "lucide-react";

interface CostLedgerProps {
  totalSavedCost: number;
  totalSavedMs: number;
  liveCallCount: number;
  mockHitCount: number;
  mockMissCount: number;
  events: any[];
}

function useAnimatedValue(value: number, decimals = 4): string {
  const [displayed, setDisplayed] = useState(value);
  const prev = useRef(value);
  const raf  = useRef<number | null>(null);

  useEffect(() => {
    if (value === prev.current) return;

    const start = prev.current;
    const end = value;
    const startMs = performance.now();
    const duration = 800;

    function step(now: number) {
      const t = Math.min((now - startMs) / duration, 1);
      const eased = 1 - Math.pow(1 - t, 3); // easeOutCubic
      setDisplayed(start + (end - start) * eased);
      if (t < 1) raf.current = requestAnimationFrame(step);
      else prev.current = end;
    }

    if (raf.current) cancelAnimationFrame(raf.current);
    raf.current = requestAnimationFrame(step);

    return () => {
      if (raf.current) cancelAnimationFrame(raf.current);
    };
  }, [value]);

  return displayed.toFixed(decimals);
}

function formatMs(ms: number): string {
  if (ms < 1000) return `${Math.round(ms)}ms`;
  if (ms < 60_000) return `${(ms / 1000).toFixed(1)}s`;
  return `${(ms / 60_000).toFixed(1)}m`;
}

function formatBytes(bytes: number): string {
  if (bytes === 0) return "0 B";
  const k = 1024;
  const sizes = ["B", "KB", "MB"];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return parseFloat((bytes / Math.pow(k, i)).toFixed(1)) + " " + (sizes[i] || "");
}

export default function CostLedger({
  totalSavedCost,
  totalSavedMs,
  liveCallCount,
  mockHitCount,
  mockMissCount,
  events,
}: CostLedgerProps) {
  const costStr = useAnimatedValue(totalSavedCost, 4);
  const [glimmer, setGlimmer] = useState(false);

  // Compute total tokens and bandwidth saved from events stream
  let savedPromptTokens = 0;
  let savedCompletionTokens = 0;
  let savedBandwidthBytes = 0;

  for (const e of events) {
    if (e.type === "mock_hit") {
      savedPromptTokens += e.promptTokens ?? 0;
      savedCompletionTokens += e.completionTokens ?? 0;
      savedBandwidthBytes += e.responseSize ?? 0;
    }
  }

  const prevCost = useRef(totalSavedCost);
  useEffect(() => {
    if (totalSavedCost !== prevCost.current && totalSavedCost > 0) {
      prevCost.current = totalSavedCost;
      setGlimmer(true);
      const t = setTimeout(() => setGlimmer(false), 1400);
      return () => clearTimeout(t);
    }
  }, [totalSavedCost]);

  const totalCalls = liveCallCount + mockHitCount;
  const hitRate = totalCalls > 0 ? ((mockHitCount / totalCalls) * 100).toFixed(0) : "0";

  return (
    <div className="grid grid-cols-2 gap-4">
      {/* CARD 1: MONEY SAVED */}
      <div className="bg-white border border-gray-200 rounded-3xl p-5 shadow-md hover:shadow-lg transition-all duration-300 relative overflow-hidden flex flex-col justify-between min-h-[140px]">
        <div className="absolute top-0 left-0 right-0 h-1 bg-gradient-to-r from-blue-500 to-blue-600" />
        <div className="flex justify-between items-start">
          <span className="text-[10px] font-bold uppercase tracking-wider text-[#6B7280]">
            Avoided API Cost
          </span>
          <div className="w-7 h-7 rounded-lg bg-blue-50 border border-blue-200 flex items-center justify-center text-[#2563EB]">
            <Coins size={14} />
          </div>
        </div>
        <div className="mt-2">
          <div
            className={`text-2xl font-extrabold tracking-tight text-[#111111] transition-all duration-300 ${
              glimmer ? "scale-105 text-[#2563EB]" : ""
            }`}
            aria-live="polite"
          >
            ${costStr}
          </div>
          <div className="w-full h-1 bg-gray-100 rounded-full mt-3 overflow-hidden">
            <div className="h-full bg-[#2563EB] rounded-full" style={{ width: "85%" }} />
          </div>
        </div>
      </div>

      {/* CARD 2: LATENCY SAVED */}
      <div className="bg-white border border-gray-200 rounded-3xl p-5 shadow-md hover:shadow-lg transition-all duration-300 relative overflow-hidden flex flex-col justify-between min-h-[140px]">
        <div className="absolute top-0 left-0 right-0 h-1 bg-gradient-to-r from-blue-500 to-blue-600" />
        <div className="flex justify-between items-start">
          <span className="text-[10px] font-bold uppercase tracking-wider text-[#6B7280]">
            Latency Avoided
          </span>
          <div className="w-7 h-7 rounded-lg bg-blue-50 border border-blue-200 flex items-center justify-center text-[#2563EB]">
            <Clock size={14} />
          </div>
        </div>
        <div className="mt-2">
          <div className="text-2xl font-extrabold tracking-tight text-[#111111]">
            {formatMs(totalSavedMs)}
          </div>
          <div className="w-full h-1 bg-gray-100 rounded-full mt-3 overflow-hidden">
            <div className="h-full bg-[#2563EB] rounded-full" style={{ width: "70%" }} />
          </div>
        </div>
      </div>

      {/* CARD 3: TOKENS SAVED */}
      <div className="bg-white border border-gray-200 rounded-3xl p-5 shadow-md hover:shadow-lg transition-all duration-300 relative overflow-hidden flex flex-col justify-between min-h-[140px]">
        <div className="absolute top-0 left-0 right-0 h-1 bg-gradient-to-r from-blue-500 to-blue-600" />
        <div className="flex justify-between items-start">
          <span className="text-[10px] font-bold uppercase tracking-wider text-[#6B7280]">
            Tokens Saved
          </span>
          <div className="w-7 h-7 rounded-lg bg-blue-50 border border-blue-200 flex items-center justify-center text-[#2563EB]">
            <Cpu size={14} />
          </div>
        </div>
        <div className="mt-2">
          <div className="text-2xl font-extrabold tracking-tight text-[#111111]">
            {savedPromptTokens + savedCompletionTokens}
          </div>
          <div className="w-full h-1 bg-gray-100 rounded-full mt-3 overflow-hidden">
            <div className="h-full bg-[#2563EB] rounded-full" style={{ width: "55%" }} />
          </div>
        </div>
      </div>

      {/* CARD 4: CACHE HITS */}
      <div className="bg-white border border-gray-200 rounded-3xl p-5 shadow-md hover:shadow-lg transition-all duration-300 relative overflow-hidden flex flex-col justify-between min-h-[140px]">
        <div className="absolute top-0 left-0 right-0 h-1 bg-gradient-to-r from-blue-500 to-blue-600" />
        <div className="flex justify-between items-start">
          <span className="text-[10px] font-bold uppercase tracking-wider text-[#6B7280]">
            Cache Hits ({hitRate}%)
          </span>
          <div className="w-7 h-7 rounded-lg bg-blue-50 border border-blue-200 flex items-center justify-center text-[#2563EB]">
            <Database size={14} />
          </div>
        </div>
        <div className="mt-2">
          <div className="text-2xl font-extrabold tracking-tight text-[#111111]">
            {mockHitCount} / {totalCalls}
          </div>
          <div className="w-full h-1 bg-gray-100 rounded-full mt-3 overflow-hidden">
            <div className="h-full bg-[#2563EB] rounded-full" style={{ width: `${hitRate}%` }} />
          </div>
        </div>
      </div>
    </div>
  );
}
