/**
 * dashboard/components/SimulationControls.tsx
 *
 * Developer control panel for failure injection and latency simulations.
 * Displays switch controls for Offline Mode, 429 Rate Limits, 500 Server Errors,
 * and a slider to adjust artificial response latency.
 */

"use client";

import type { SimulationSettings } from "../../shared/types";

interface SimulationControlsProps {
  settings: SimulationSettings;
  updateSimulation: (settings: Partial<SimulationSettings>) => Promise<void>;
}

export default function SimulationControls({
  settings,
  updateSimulation,
}: SimulationControlsProps) {
  const handleToggle = (key: keyof Omit<SimulationSettings, "artificialLatencyMs">) => {
    void updateSimulation({ [key]: !settings[key] });
  };

  const handleLatencyChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = parseInt(e.target.value, 10) || 0;
    void updateSimulation({ artificialLatencyMs: val });
  };

  return (
    <div className="bg-white border border-gray-200 rounded-3xl shadow-md overflow-hidden relative">
      <div className="absolute top-0 left-0 right-0 h-1 bg-gradient-to-r from-blue-500 to-blue-600" />
      {/* Header */}
      <div className="flex items-center justify-between border-b border-gray-200 px-5 py-4 mt-1">
        <span className="text-xs font-semibold tracking-wider uppercase text-[#374151]">
          ⚙️ Simulation Controls
        </span>
        <span className="px-2 py-0.5 text-[10px] font-semibold bg-red-50 border border-red-200 rounded-full text-[#DC2626]">
          Sandbox
        </span>
      </div>

      <div className="p-5 flex flex-col gap-4 text-sm">
        {/* Offline Mode */}
        <div className="flex items-center justify-between">
          <div>
            <div className="font-bold text-black">Offline Mode</div>
            <div className="text-[11px] text-[#6B7280]">Aborts outgoing connections</div>
          </div>
          <button
            onClick={() => handleToggle("offlineMode")}
            className={`w-10 h-5 rounded-full p-0.5 transition-colors duration-200 cursor-pointer ${
              settings.offlineMode ? "bg-[#DC2626]" : "bg-gray-200"
            }`}
          >
            <span
              className={`block w-4 h-4 rounded-full bg-white transition-transform duration-200 ${
                settings.offlineMode ? "translate-x-5" : "translate-x-0"
              }`}
            />
          </button>
        </div>

        {/* 429 Rate Limit */}
        <div className="flex items-center justify-between">
          <div>
            <div className="font-bold text-black">429 Rate Limit</div>
            <div className="text-[11px] text-[#6B7280]">Injects Too Many Requests response</div>
          </div>
          <button
            onClick={() => handleToggle("rateLimit429")}
            className={`w-10 h-5 rounded-full p-0.5 transition-colors duration-200 cursor-pointer ${
              settings.rateLimit429 ? "bg-[#DC2626]" : "bg-gray-200"
            }`}
          >
            <span
              className={`block w-4 h-4 rounded-full bg-white transition-transform duration-200 ${
                settings.rateLimit429 ? "translate-x-5" : "translate-x-0"
              }`}
            />
          </button>
        </div>

        {/* 500 Server Error */}
        <div className="flex items-center justify-between">
          <div>
            <div className="font-bold text-black">500 Server Error</div>
            <div className="text-[11px] text-[#6B7280]">Injects Internal Server Error response</div>
          </div>
          <button
            onClick={() => handleToggle("serverError500")}
            className={`w-10 h-5 rounded-full p-0.5 transition-colors duration-200 cursor-pointer ${
              settings.serverError500 ? "bg-[#DC2626]" : "bg-gray-200"
            }`}
          >
            <span
              className={`block w-4 h-4 rounded-full bg-white transition-transform duration-200 ${
                settings.serverError500 ? "translate-x-5" : "translate-x-0"
              }`}
            />
          </button>
        </div>

        {/* Artificial Latency */}
        <div className="mt-2 border-t border-gray-200 pt-3">
          <div className="flex justify-between text-xs font-semibold text-[#374151] mb-2">
            <span>Artificial Latency</span>
            <span className="font-mono text-[#2563EB] font-bold">{settings.artificialLatencyMs}ms</span>
          </div>
          <input
            type="range"
            min="0"
            max="3000"
            step="100"
            value={settings.artificialLatencyMs}
            onChange={handleLatencyChange}
            className="w-full h-1 bg-gray-200 rounded-lg appearance-none cursor-pointer accent-[#2563EB]"
          />
        </div>

        {/* Failure presets (Phase 15) */}
        <div className="border-t border-gray-200 pt-4 mt-2">
          <div className="text-xs font-semibold text-[#374151] mb-2">Failure Presets</div>
          <div className="grid grid-cols-2 gap-2">
            <button
              onClick={() => updateSimulation({ offlineMode: false, rateLimit429: false, serverError500: true, artificialLatencyMs: 1200 })}
              className="bg-red-600 text-white hover:bg-red-700 transition-all text-[10px] font-bold py-1.5 rounded-lg cursor-pointer text-center"
            >
              💥 Stripe Outage
            </button>
            <button
              onClick={() => updateSimulation({ offlineMode: false, rateLimit429: false, serverError500: false, artificialLatencyMs: 3000 })}
              className="bg-blue-600 text-white hover:bg-blue-700 transition-all text-[10px] font-bold py-1.5 rounded-lg cursor-pointer text-center"
            >
              ⏳ Gemini Timeout
            </button>
            <button
              onClick={() => updateSimulation({ offlineMode: false, rateLimit429: true, serverError500: false, artificialLatencyMs: 200 })}
              className="bg-red-600 text-white hover:bg-red-700 transition-all text-[10px] font-bold py-1.5 rounded-lg cursor-pointer text-center"
            >
              🛑 Twilio Rate Limit
            </button>
            <button
              onClick={() => updateSimulation({ offlineMode: false, rateLimit429: false, serverError500: false, artificialLatencyMs: 0 })}
              className="bg-white border border-gray-200 text-black hover:bg-gray-50 transition-all text-[10px] font-bold py-1.5 rounded-lg cursor-pointer text-center"
            >
              🔄 Reset Presets
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
