/**
 * dashboard/components/AgentGraph.tsx
 *
 * Senior Designer Grade Agent Flow Topology.
 * Renders a visual pipeline representing Agent -> Middleware -> Providers.
 * Features:
 *   - Outbound flow lines with traveling gradient particles.
 *   - Route switching animations between Live (Outbound Blue/Orange) and Replay (Inbound Green).
 *   - Nodes showing active statuses, glowing halos, and micro logo assets.
 */

"use client";

import { motion, AnimatePresence } from "framer-motion";
import { useEffect, useState } from "react";
import {
  Cpu,
  Database,
  Globe,
  CornerRightDown,
  Layers,
  ArrowRight,
  RefreshCw,
  Sparkles
} from "lucide-react";
import type { MockGridEvent } from "../../shared/types";

interface AgentGraphProps {
  mode: "record" | "replay";
  events: MockGridEvent[];
}

export default function AgentGraph({ mode, events }: AgentGraphProps) {
  const isMock = mode === "replay";
  const [activeProvider, setActiveProvider] = useState<string | null>(null);

  // Monitor events to flash active nodes in real-time
  useEffect(() => {
    const latest = events[0];
    if (latest && (latest.type === "mock_hit" || latest.type === "live_call")) {
      const u = (latest as any).url?.toLowerCase() || "";
      let prov = "Gemini";
      if (u.includes("stripe.com")) prov = "Stripe";
      else if (u.includes("twilio.com")) prov = "Twilio";
      else if (u.includes("sendgrid.com")) prov = "SendGrid";
      else if (u.includes("open-meteo")) prov = "Weather";
      else if (u.includes("restcountries")) prov = "Countries";

      setActiveProvider(prov);
      const timer = setTimeout(() => setActiveProvider(null), 1800);
      return () => clearTimeout(timer);
    }
  }, [events]);

  return (
    <div className="w-full aspect-[9/5] bg-white border border-gray-200 rounded-3xl relative overflow-hidden flex items-center justify-center p-6 shadow-sm">
      
      {/* Decorative background grid */}
      <div className="absolute inset-0 grid-bg-overlay opacity-30 pointer-events-none" />

      {/* SVG Canvas for connecting flows */}
      <svg className="absolute inset-0 w-full h-full pointer-events-none z-0">
        <defs>
          <linearGradient id="liveGrad" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#3b82f6" stopOpacity="0.8" />
            <stop offset="100%" stopColor="#2563eb" stopOpacity="0.8" />
          </linearGradient>
          <linearGradient id="replayGrad" x1="100%" y1="0%" x2="0%" y2="0%">
            <stop offset="0%" stopColor="#3b82f6" stopOpacity="0.8" />
            <stop offset="100%" stopColor="#e5e7eb" stopOpacity="0.8" />
          </linearGradient>
          <linearGradient id="unsafeGrad" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#3b82f6" stopOpacity="0.8" />
            <stop offset="100%" stopColor="#ef4444" stopOpacity="0.8" />
          </linearGradient>
        </defs>

        {/* --- Paths Connecting Nodes --- */}
        {/* Agent to Middleware Path */}
        <path d="M 80,150 L 220,150" stroke="rgba(0,0,0,0.06)" strokeWidth={2} fill="none" />

        {/* Middleware to Live API spoke */}
        <motion.path
          d="M 280,150 C 330,80 360,80 420,80"
          stroke={!isMock ? "url(#liveGrad)" : "rgba(0,0,0,0.04)"}
          strokeWidth={!isMock ? 2 : 1}
          fill="none"
          animate={{ strokeWidth: !isMock ? 2.5 : 1 }}
        />

        {/* Middleware to Local DB spoke */}
        <motion.path
          d="M 280,150 C 330,220 360,220 420,220"
          stroke={isMock ? "url(#replayGrad)" : "rgba(0,0,0,0.04)"}
          strokeWidth={isMock ? 2 : 1}
          fill="none"
          animate={{ strokeWidth: isMock ? 2.5 : 1 }}
        />

        {/* --- Animated Flow Particles --- */}
        {/* Live Outbound Flow */}
        {!isMock && (
          <motion.circle
            r={4}
            fill="#3b82f6"
            className="shadow-[0_0_8px_#3b82f6]"
            animate={{
              cx: [80, 220, 220, 280, 330, 420],
              cy: [150, 150, 150, 150, 80, 80],
            }}
            transition={{
              duration: 2,
              repeat: Infinity,
              ease: "linear",
            }}
          />
        )}

        {/* Replay Inbound Flow (particles return from Local Storage Database, white with blue glow!) */}
        {isMock && (
          <motion.circle
            r={4}
            fill="#ffffff"
            className="shadow-[0_0_8px_#3b82f6]"
            animate={{
              cx: [420, 360, 280, 220, 80],
              cy: [220, 220, 150, 150, 150],
            }}
            transition={{
              duration: 2,
              repeat: Infinity,
              ease: "linear",
            }}
          />
        )}
      </svg>

      {/* --- Node Elements Overlay --- */}
      <div className="w-full h-full flex justify-between items-center relative z-10">
        
        {/* Column 1: AI Agent */}
        <motion.div
          whileHover={{ scale: 1.05 }}
          className="flex flex-col items-center gap-2"
        >
          <div className="w-14 h-14 rounded-2xl bg-white border border-gray-200 shadow-md flex items-center justify-center relative">
            <div className="absolute inset-0 bg-blue-600/5 rounded-2xl blur-md" />
            <Cpu size={24} className="text-gray-800" />
            {/* Active pulsing dot */}
            <span className="absolute top-1 right-1 w-2.5 h-2.5 bg-blue-600 rounded-full shadow-[0_0_6px_#2563eb]" />
          </div>
          <span className="text-[10px] font-bold tracking-wider uppercase text-[#6B7280]">AI Agent</span>
        </motion.div>

        {/* Column 2: Gateway Hub */}
        <motion.div
          whileHover={{ scale: 1.05 }}
          className="flex flex-col items-center gap-2"
        >
          <div className="w-16 h-16 rounded-2xl bg-white border-2 border-blue-600 flex items-center justify-center relative shadow-lg">
            <div className="absolute inset-0 bg-blue-600/10 rounded-2xl blur-lg animate-pulse" />
            <Layers size={30} className="text-blue-600" />
          </div>
          <span className="text-[10px] font-bold tracking-wider uppercase text-blue-600 font-mono">Gateway</span>
        </motion.div>

        {/* Column 3: Destination Node Options */}
        <div className="flex flex-col justify-between h-full py-4 gap-8">
          {/* Node 3A: Live Endpoint spoke */}
          <motion.div
            parent-id="live"
            animate={{ opacity: !isMock ? 1 : 0.4 }}
            whileHover={{ scale: 1.05 }}
            className="flex flex-col items-center gap-2"
          >
            <div className={`w-14 h-14 rounded-2xl bg-white border flex items-center justify-center relative transition-all duration-300 ${
              !isMock ? "border-blue-600/40 shadow-[0_0_12px_rgba(59,130,246,0.1)]" : "border-gray-200"
            }`}>
              <Globe size={24} className={!isMock ? "text-blue-600" : "text-[#6B7280]"} />
              {!isMock && (
                <span className="absolute -top-1 -right-1 px-1.5 py-0.5 text-[8px] bg-blue-50 text-[#2563EB] border border-blue-200 rounded font-bold uppercase tracking-wider">
                  Live
                </span>
              )}
            </div>
            <span className="text-[10px] font-bold tracking-wider uppercase text-[#6B7280]">Outbound API</span>
          </motion.div>

          {/* Node 3B: Database spoke */}
          <motion.div
            parent-id="cache"
            animate={{ opacity: isMock ? 1 : 0.4 }}
            whileHover={{ scale: 1.05 }}
            className="flex flex-col items-center gap-2"
          >
            <div className={`w-14 h-14 rounded-2xl bg-white border flex items-center justify-center relative transition-all duration-300 ${
              isMock ? "border-blue-600/40 shadow-[0_0_12px_rgba(59,130,246,0.1)]" : "border-gray-200"
            }`}>
              <Database size={24} className={isMock ? "text-blue-600" : "text-[#6B7280]"} />
              {isMock && (
                <span className="absolute -top-1 -right-1 px-1.5 py-0.5 text-[8px] bg-blue-50 text-[#2563EB] border border-blue-200 rounded font-bold uppercase tracking-wider">
                  Local
                </span>
              )}
            </div>
            <span className="text-[10px] font-bold tracking-wider uppercase text-[#6B7280]">Cache Disk</span>
          </motion.div>
        </div>

      </div>

      {/* Info Overlay Box */}
      <div className="absolute bottom-4 left-4 bg-white/80 border border-gray-200 rounded-xl px-3 py-1.5 flex items-center gap-2 text-[10px] text-[#374151] shadow-sm">
        <Sparkles size={11} className="text-blue-600" />
        <span>Mode: <strong className="text-black font-mono uppercase">{mode}</strong></span>
      </div>
    </div>
  );
}
