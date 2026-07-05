/**
 * dashboard/app/page.tsx
 *
 * Senior Designer Grade SaaS Landing Page for Mock-Grid.
 * Built with Framer Motion, Tailwind CSS, and Lucide Icons.
 */

"use client";

import Link from "next/link";
import { useState, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  ArrowRight,
  Zap,
  ShieldCheck,
  Sliders,
  Cpu,
  Coins,
  Sparkles,
  CheckCircle2,
  Database,
  ArrowRightLeft,
  Terminal,
  Activity,
  Layers
} from "lucide-react";

export default function LandingPage() {
  const [activeSimMode, setActiveSimMode] = useState<"live" | "replay">("live");
  const [accumulatedCost, setAccumulatedCost] = useState(1482.40);
  const [networkCallsPrevented, setNetworkCallsPrevented] = useState(24530);

  useEffect(() => {
    const interval = setInterval(() => {
      setAccumulatedCost((prev) => prev + (Math.random() * 0.12));
      setNetworkCallsPrevented((prev) => prev + Math.floor(Math.random() * 3) + 1);
    }, 2500);
    return () => clearInterval(interval);
  }, []);

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-[#111827] overflow-x-hidden flex flex-col font-sans select-none relative">
      
      {/* ─── PREMIUM GRADIENT BLOBS & GRID BACKGROUND ────────────────────────── */}
      <div className="absolute inset-0 grid-bg-overlay pointer-events-none" />
      <div className="absolute top-0 inset-x-0 h-[600px] bg-gradient-to-b from-blue-500/5 to-transparent blur-[100px] pointer-events-none" />
      
      <motion.div
        animate={{
          scale: [1, 1.2, 1],
          x: [0, 40, 0],
          y: [0, -30, 0],
        }}
        transition={{
          duration: 12,
          repeat: Infinity,
          ease: "easeInOut",
        }}
        className="absolute top-[10%] left-[-10%] w-[500px] h-[500px] rounded-full bg-blue-500/5 blur-[130px] pointer-events-none"
      />

      <motion.div
        animate={{
          scale: [1, 1.1, 1],
          x: [0, -40, 0],
          y: [0, 50, 0],
        }}
        transition={{
          duration: 16,
          repeat: Infinity,
          ease: "easeInOut",
        }}
        className="absolute bottom-[10%] right-[-10%] w-[500px] h-[500px] rounded-full bg-blue-500/5 blur-[130px] pointer-events-none"
      />

      {/* ─── TOP HEADER ──────────────────────────────────────────────────────── */}
      <header className="sticky top-0 z-50 flex items-center justify-between px-8 h-16 border-b border-gray-200 bg-white/80 backdrop-blur-xl shadow-sm">
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-blue-500 to-blue-600 flex items-center justify-center shadow-lg shadow-blue-500/25 text-sm text-white">
            ⚡
          </div>
          <div>
            <span className="text-sm font-extrabold tracking-tight text-[#111111]">
              Mock-Grid
            </span>
            <span className="block text-[9px] text-[#6B7280] uppercase tracking-widest font-semibold mt-0.5">
              AI API Gateway
            </span>
          </div>
        </div>

        <nav className="flex gap-6 text-xs text-[#374151] font-semibold items-center" aria-label="Landing Navigation">
          <a href="#features" className="hover:text-black transition-colors">Features</a>
          <a href="#simulator" className="hover:text-black transition-colors">Simulator</a>
          <a href="#pricing" className="hover:text-black transition-colors">Pricing</a>
          <Link
            href="/dashboard"
            className="px-4 py-1.5 bg-white border-2 border-[#2563EB] rounded-lg text-black font-bold hover:bg-blue-50 transition-all cursor-pointer flex items-center gap-1.5 shadow-sm"
          >
            Launch Console
            <ArrowRight size={13} className="text-[#2563EB]" />
          </Link>
        </nav>
      </header>
      
      <main className="flex-1 max-w-6xl w-full mx-auto px-6 pt-16 pb-12 flex flex-col lg:flex-row gap-12 items-center">
        
        {/* Left Column: Headline & CTA */}
        <div className="flex-1 flex flex-col gap-6 text-left items-start">
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6 }}
            className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-blue-50 border border-blue-200 text-[10px] text-blue-600 font-bold uppercase tracking-wider"
          >
            <Sparkles size={11} />
            Intelligent Local Developer Gateway
          </motion.div>

          <motion.h1
            initial={{ opacity: 0, y: 15 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6, delay: 0.1 }}
            className="text-4xl md:text-5xl lg:text-6xl font-extrabold tracking-tight text-[#111111] leading-[1.1] max-w-2xl"
          >
            Reduce AI API Costs by{" "}
            <span className="text-[#2563EB]">
              90%
            </span>{" "}
            with Intelligent API Replay.
          </motion.h1>

          <motion.p
            initial={{ opacity: 0, y: 15 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6, delay: 0.2 }}
            className="text-sm md:text-base text-[#6B7280] max-w-lg leading-relaxed font-medium"
          >
            Mock-Grid sits between your AI agents and external endpoints. Intercept requests, cache safe calls dynamically via semantic matching, and bypass unsafe endpoints like Stripe or Twilio automatically.
          </motion.p>

          <motion.div
            initial={{ opacity: 0, y: 15 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6, delay: 0.3 }}
            className="flex gap-4 mt-2"
          >
            <Link
              href="/dashboard"
              className="px-6 py-3 bg-[#2563EB] hover:bg-[#1d4ed8] rounded-xl text-white font-bold hover:shadow-lg hover:shadow-blue-500/20 transition-all cursor-pointer flex items-center gap-2 text-xs"
            >
              Start Recording
              <ArrowRight size={14} />
            </Link>
            <a
              href="#simulator"
              className="px-6 py-3 bg-white border-2 border-[#2563EB] hover:bg-blue-50 rounded-xl text-black font-bold transition-all text-xs cursor-pointer shadow-sm"
            >
              View Live Demo
            </a>
          </motion.div>
        </div>

        {/* Right Column: Visual Architecture Flow Diagram */}
        <div className="flex-1 w-full max-w-md lg:max-w-none">
          <motion.div
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.8 }}
            className="bg-white border border-gray-200 rounded-3xl p-6 relative aspect-[5/4] flex items-center justify-center overflow-hidden shadow-2xl"
          >
            <div className="absolute inset-0 bg-gradient-to-tr from-blue-500/5 to-blue-500/5 pointer-events-none" />
            
            {/* Interactive SVG Flow Diagram */}
            <svg viewBox="0 0 500 400" className="w-full h-full z-10">
              {/* Paths */}
              <path d="M 80,200 L 250,200" stroke="rgba(0,0,0,0.08)" strokeWidth={3} fill="none" />
              
              {/* Path to live API */}
              <motion.path
                d="M 250,200 C 300,120 350,120 420,120"
                stroke={activeSimMode === "live" ? "#3b82f6" : "rgba(0,0,0,0.08)"}
                strokeWidth={2}
                fill="none"
                className={activeSimMode === "live" ? "flow-edge-animate" : ""}
                animate={{ strokeWidth: activeSimMode === "live" ? 3 : 2 }}
              />

              {/* Path to Cache database */}
              <motion.path
                d="M 250,200 C 300,280 350,280 420,280"
                stroke={activeSimMode === "replay" ? "#3b82f6" : "rgba(0,0,0,0.08)"}
                strokeWidth={2}
                fill="none"
                className={activeSimMode === "replay" ? "flow-edge-animate" : ""}
                animate={{ strokeWidth: activeSimMode === "replay" ? 3 : 2 }}
              />

              {/* Node 1: AI Agent */}
              <g transform="translate(80, 200)">
                <circle r={24} fill="#ffffff" stroke="rgba(0,0,0,0.08)" strokeWidth={1} />
                <foreignObject x={-12} y={-12} width={24} height={24}>
                  <Terminal size={24} className="text-[#374151]" />
                </foreignObject>
                <text y={40} textAnchor="middle" fill="#6B7280" fontSize={9} fontWeight="bold">AI AGENT</text>
              </g>

              {/* Node 2: Gateway Hub */}
              <g transform="translate(250, 200)">
                <circle r={32} fill="#ffffff" stroke="#2563EB" strokeWidth={2} className="shadow-lg" />
                <foreignObject x={-16} y={-16} width={32} height={32}>
                  <Layers size={32} className="text-[#2563EB]" />
                </foreignObject>
                <text y={48} textAnchor="middle" fill="#2563EB" fontSize={9} fontWeight="bold">GATEWAY</text>
              </g>

              {/* Node 3: Live API */}
              <g transform="translate(420, 120)">
                <circle r={24} fill="#ffffff" stroke="rgba(0,0,0,0.08)" strokeWidth={1} />
                <foreignObject x={-12} y={-12} width={24} height={24}>
                  <Activity size={24} className="text-[#2563EB]" />
                </foreignObject>
                <text y={40} textAnchor="middle" fill="#6B7280" fontSize={9} fontWeight="bold">LIVE NETWORK</text>
              </g>

              {/* Node 4: Cache DB */}
              <g transform="translate(420, 280)">
                <circle r={24} fill="#ffffff" stroke="rgba(0,0,0,0.08)" strokeWidth={1} />
                <foreignObject x={-12} y={-12} width={24} height={24}>
                  <Database size={24} className="text-[#2563EB]" />
                </foreignObject>
                <text y={40} textAnchor="middle" fill="#6B7280" fontSize={9} fontWeight="bold">LOCAL CACHE</text>
              </g>
            </svg>
            
            {/* Mode Controls overlay */}
            <div className="absolute bottom-4 inset-x-0 flex justify-center z-20">
              <div className="bg-white border border-gray-200 px-2.5 py-1.5 rounded-full backdrop-blur-md flex gap-2 shadow-md">
                <button
                  onClick={() => setActiveSimMode("live")}
                  className={`px-3 py-1 rounded-full text-[10px] font-bold uppercase transition-colors cursor-pointer ${
                    activeSimMode === "live" ? "bg-[#2563EB] text-white" : "text-[#6B7280]"
                  }`}
                >
                  Live Run
                </button>
                <button
                  onClick={() => setActiveSimMode("replay")}
                  className={`px-3 py-1 rounded-full text-[10px] font-bold uppercase transition-colors cursor-pointer ${
                    activeSimMode === "replay" ? "bg-[#2563EB] text-white" : "text-[#6B7280]"
                  }`}
                >
                  Replay Run
                </button>
              </div>
            </div>
          </motion.div>
        </div>
      </main>

      {/* ─── LIVE COUNTERS HIGHLIGHT ────────────────────────────────────────── */}
      <section className="max-w-6xl w-full mx-auto px-6 py-12 border-y border-gray-200 grid grid-cols-1 md:grid-cols-2 gap-8 bg-[#F1F5F9] shadow-sm rounded-3xl">
        <div className="flex justify-between items-center px-6">
          <div>
            <div className="text-[10px] font-bold uppercase tracking-wider text-[#6B7280]">Total Prevented Calls</div>
            <div className="text-4xl font-extrabold font-mono text-[#2563EB] mt-1.5">{networkCallsPrevented.toLocaleString()}</div>
          </div>
          <Cpu className="text-blue-600/20" size={40} />
        </div>

        <div className="flex justify-between items-center px-6">
          <div>
            <div className="text-[10px] font-bold uppercase tracking-wider text-[#6B7280]">Total API Cost Saved</div>
            <div className="text-4xl font-extrabold font-mono text-[#2563EB] mt-1.5">${accumulatedCost.toFixed(2)}</div>
          </div>
          <Coins className="text-blue-600/20" size={40} />
        </div>
      </section>

      {/* ─── FEATURES SECTION ────────────────────────────────────────────────── */}
      <section id="features" className="max-w-5xl w-full mx-auto px-6 py-20 flex flex-col gap-12">
        <div className="text-center">
          <h2 className="text-3xl font-extrabold tracking-tight text-[#111111]">Engineered for Modern Agents</h2>
          <p className="text-xs text-[#6B7280] font-medium mt-1">Sits natively in the network loop, matching dynamic prompts locally</p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <div className="bg-white border border-gray-200 p-6 rounded-2xl flex flex-col gap-4 shadow-md hover:border-blue-300 transition-colors">
            <div className="w-10 h-10 rounded-xl bg-blue-50 border border-blue-200 flex items-center justify-center text-blue-600">
              <Zap size={18} />
            </div>
            <div>
              <h4 className="font-bold text-sm text-[#111111]">Level 3 Semantic Cache</h4>
              <p className="text-xs text-[#6B7280] leading-relaxed mt-1 font-medium">
                Utilizes local ONNX transformers to compute cosine similarities. Fallback matches queries even if prompt wording varies slightly.
              </p>
            </div>
          </div>

          <div className="bg-white border border-gray-200 p-6 rounded-2xl flex flex-col gap-4 shadow-md hover:border-blue-300 transition-colors">
            <div className="w-10 h-10 rounded-xl bg-blue-50 border border-blue-200 flex items-center justify-center text-blue-600">
              <ShieldCheck size={18} />
            </div>
            <div>
              <h4 className="font-bold text-sm text-[#111111]">Safety Audit Classifier</h4>
              <p className="text-xs text-[#6B7280] leading-relaxed mt-1 font-medium">
                Examines request schemas and methods. Read queries cache locally, but transactional endpoints (Stripe payments, Twilio SMS) execute live.
              </p>
            </div>
          </div>

          <div className="bg-white border border-gray-200 p-6 rounded-2xl flex flex-col gap-4 shadow-md hover:border-blue-300 transition-colors">
            <div className="w-10 h-10 rounded-xl bg-blue-50 border border-blue-200 flex items-center justify-center text-blue-600">
              <Sliders size={18} />
            </div>
            <div>
              <h4 className="font-bold text-sm text-[#111111]">Sandbox Injector</h4>
              <p className="text-xs text-[#6B7280] leading-relaxed mt-1 font-medium">
                Enables testing connection delays, 429 rate limit exceptions, and 500 server crashes to guarantee agent error resilience.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* ─── SIMULATOR SECTION ───────────────────────────────────────────────── */}
      <section id="simulator" className="max-w-5xl w-full mx-auto px-6 py-12">
        <div className="bg-white border border-gray-200 rounded-3xl p-8 relative overflow-hidden flex flex-col gap-6 shadow-2xl">
          <div className="absolute top-0 right-0 w-64 h-64 bg-blue-500/5 blur-[90px] pointer-events-none" />

          <div className="flex justify-between items-center border-b border-gray-200 pb-4">
            <div>
              <h3 className="text-xl font-extrabold text-[#111111]">API Latency Comparison</h3>
              <p className="text-xs text-[#6B7280] font-medium mt-0.5">Compare local replays against real-world external HTTP networks</p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-8 items-center mt-2">
            {/* Live stats */}
            <div className="bg-gray-50 border border-gray-200 p-5 rounded-2xl flex flex-col gap-3 shadow-sm">
              <div className="flex justify-between text-xs text-[#6B7280] font-bold uppercase">
                <span>Real Network Call</span>
                <span className="text-[#2563EB]">LIVE</span>
              </div>
              <div className="text-3xl font-extrabold font-mono text-black mt-1">2,480ms</div>
              <div className="text-xs text-[#6B7280] font-medium">Requires live connections, pays token fees, subject to rate limits.</div>
              <div className="w-full h-1 bg-gray-200 rounded-full overflow-hidden mt-2">
                <div className="h-full bg-blue-600 w-full" />
              </div>
            </div>

            {/* Replay stats */}
            <div className="bg-gray-50 border border-gray-200 p-5 rounded-2xl flex flex-col gap-3 shadow-sm">
              <div className="flex justify-between text-xs text-[#6B7280] font-bold uppercase">
                <span>Intelligent Replay</span>
                <span className="text-[#2563EB]">CACHED</span>
              </div>
              <div className="text-3xl font-extrabold font-mono text-[#2563EB] mt-1">12ms</div>
              <div className="text-xs text-[#6B7280] font-medium">Zero outbound traffic, zero token fees, fully offline-capable.</div>
              <div className="w-full h-1 bg-gray-200 rounded-full overflow-hidden mt-2">
                <div className="h-full bg-[#2563EB] w-[2%]" />
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ─── PRICING ────────────────────────────────────────────────────────── */}
      <section id="pricing" className="max-w-5xl w-full mx-auto px-6 py-16 flex flex-col gap-12">
        <div className="text-center">
          <h2 className="text-3xl font-extrabold tracking-tight text-[#111111]">Transparent Local Pricing</h2>
          <p className="text-xs text-[#6B7280] font-medium mt-1">Free forever for single developer integrations. Upgrade for teams.</p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 max-w-xl mx-auto w-full">
          <div className="bg-white border border-gray-200 p-6 rounded-2xl flex flex-col justify-between gap-6 shadow-md">
            <div>
              <div className="font-bold text-sm text-[#111111]">Local Core</div>
              <div className="text-3xl font-extrabold font-mono mt-3 text-black">$0</div>
              <div className="text-[10px] text-[#6B7280] font-medium mt-1">Free developer download</div>
              <ul className="flex flex-col gap-2.5 text-xs text-[#374151] font-medium mt-5">
                <li className="flex items-center gap-2">
                  <CheckCircle2 size={13} className="text-[#2563EB]" /> SQLite Local Storage
                </li>
                <li className="flex items-center gap-2">
                  <CheckCircle2 size={13} className="text-[#2563EB]" /> Node http/https Patches
                </li>
                <li className="flex items-center gap-2">
                  <CheckCircle2 size={13} className="text-[#2563EB]" /> Local Semantic Embeddings
                </li>
              </ul>
            </div>
            <Link
              href="/dashboard"
              className="w-full text-center py-2.5 bg-white border-2 border-[#2563EB] text-black hover:bg-blue-50 rounded-xl text-xs font-bold transition-all cursor-pointer shadow-sm"
            >
              Start Recording
            </Link>
          </div>

          <div className="bg-white border-2 border-[#2563EB] p-6 rounded-2xl flex flex-col justify-between gap-6 relative overflow-hidden shadow-md">
            <div className="absolute top-0 right-0 w-24 h-24 bg-blue-500/10 blur-xl pointer-events-none" />
            <div>
              <div className="font-bold text-sm text-[#2563EB]">Gateway Cloud</div>
              <div className="text-3xl font-extrabold font-mono mt-3 text-black">$29<span className="text-xs text-[#6B7280] font-medium">/mo</span></div>
              <div className="text-[10px] text-[#6B7280] font-medium mt-1">Shared caching loops for CI/CD</div>
              <ul className="flex flex-col gap-2.5 text-xs text-[#374151] font-medium mt-5">
                <li className="flex items-center gap-2">
                  <CheckCircle2 size={13} className="text-[#2563EB]" /> Shared Postgres cloud tables
                </li>
                <li className="flex items-center gap-2">
                  <CheckCircle2 size={13} className="text-[#2563EB]" /> JSON Mock Pack uploads/exports
                </li>
                <li className="flex items-center gap-2">
                  <CheckCircle2 size={13} className="text-[#2563EB]" /> Team simulation settings sync
                </li>
              </ul>
            </div>
            <Link
              href="/dashboard"
              className="w-full text-center py-2.5 bg-[#2563EB] hover:bg-[#1d4ed8] text-white rounded-xl text-xs font-bold hover:opacity-90 transition-all cursor-pointer shadow-md"
            >
              Get Team License
            </Link>
          </div>
        </div>
      </section>

      {/* ─── FOOTER ─────────────────────────────────────────────────────────── */}
      <footer className="mt-auto border-t border-gray-200 bg-gray-50 py-8 px-6 text-center text-xs text-[#6B7280] font-medium flex flex-col md:flex-row justify-between items-center gap-4 max-w-6xl w-full mx-auto">
        <div className="flex items-center gap-2">
          <div className="w-5 h-5 rounded bg-gradient-to-br from-blue-500 to-blue-600 flex items-center justify-center text-[10px] text-white">
            ⚡
          </div>
          <span className="font-semibold text-[#374151]">Mock-Grid © 2026</span>
        </div>
        <div className="flex gap-6 font-semibold">
          <a href="#" className="hover:text-black transition-colors">Docs</a>
          <a href="#" className="hover:text-black transition-colors">GitHub</a>
          <a href="#" className="hover:text-black transition-colors">Privacy</a>
        </div>
      </footer>
    </div>
  );
}
