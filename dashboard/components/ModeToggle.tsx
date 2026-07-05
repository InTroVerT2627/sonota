/**
 * dashboard/components/ModeToggle.tsx
 *
 * Real-time record/replay mode switch styled with Tailwind CSS.
 * Provides instant optimistic UI state updates and uses React 19 transition hook.
 */

"use client";

import { useState, useTransition } from "react";
import type { InterceptorMode } from "../../shared/types";

interface ModeToggleProps {
  mode: InterceptorMode;
  onModeChange?: (mode: InterceptorMode) => void;
}

export default function ModeToggle({ mode, onModeChange }: ModeToggleProps) {
  const [pending, startTransition] = useTransition();
  const [optimisticMode, setOptimisticMode] = useState<InterceptorMode | null>(null);

  const displayMode = optimisticMode ?? mode;
  const isLive = displayMode === "record";
  const isMock = displayMode === "replay";

  async function handleToggle() {
    const next: InterceptorMode = isLive ? "replay" : "record";
    setOptimisticMode(next);

    startTransition(async () => {
      try {
        const res = await fetch("/api/mode", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ mode: next }),
        });
        if (!res.ok) throw new Error("Request failed");
        const data = (await res.json()) as { mode: InterceptorMode };
        onModeChange?.(data.mode);
      } catch {
        setOptimisticMode(null);
      }
    });
  }

  return (
    <div className="flex items-center gap-3 bg-gray-100/80 border border-gray-200 rounded-full px-4 py-1.5" role="group" aria-label="Interceptor mode">
      <span className={`text-xs font-semibold uppercase tracking-wider transition-colors duration-200 ${isLive ? "text-[#2563EB] font-bold" : "text-[#6B7280]"}`}>
        Record
      </span>

      <button
        id="mode-toggle-btn"
        role="switch"
        aria-checked={isMock}
        aria-label={`Switch to ${isLive ? "mock replay" : "live record"} mode`}
        className="relative w-12 h-6 rounded-full border border-gray-200 p-0.5 cursor-pointer transition-all duration-300 bg-blue-50 shadow-sm"
        onClick={() => void handleToggle()}
        disabled={pending}
      >
        <span className={`block w-4.5 h-4.5 rounded-full shadow-md transform transition-all duration-300 bg-blue-600 ${isMock ? "translate-x-6" : "translate-x-0"}`} />
      </button>

      <span className={`text-xs font-semibold uppercase tracking-wider transition-colors duration-200 ${isMock ? "text-[#2563EB] font-bold" : "text-[#6B7280]"}`}>
        Replay
      </span>
    </div>
  );
}
