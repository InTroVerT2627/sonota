/**
 * Phase 3 smoke test — runs without Visual Studio, without a real API key.
 * Verifies:
 *   1. initProxy() installs the fetch patch
 *   2. Record mode captures a call to a real public API (httpbin.org)
 *   3. Replay mode returns the stored response without network
 *   4. Replay mode throws on mock miss
 *   5. Events are broadcast correctly
 */

// Load dotenv so config picks up any .env file
import "dotenv/config";

import { initProxy, setMode, teardownProxy } from "../interceptor/proxy";
import { subscribe } from "../interceptor/events";
import type { MockGridEvent } from "../shared/types";

const events: MockGridEvent[] = [];
const unsubscribe = subscribe((e) => events.push(e), false);

// ── Test 1: Record mode ───────────────────────────────────────────────────

console.log("\n=== Test 1: Record mode ===");
initProxy({ mode: "record" });

try {
  const res = await fetch("https://httpbin.org/get?mock-grid=test");
  const body = await res.json() as unknown;
  console.log("✅ Record mode: real request succeeded, status", res.status);
  console.log(
    "   Response preview:",
    JSON.stringify(body).slice(0, 80) + "..."
  );
} catch (err) {
  console.warn("⚠️  Could not reach httpbin.org (offline?) — skipping record test");
  console.warn("   This is expected in offline environments");
}

// ── Test 2: Replay mode ───────────────────────────────────────────────────

console.log("\n=== Test 2: Replay mode (should hit mock) ===");
setMode("replay");

let replayOk = false;
try {
  const res = await fetch("https://httpbin.org/get?mock-grid=test");
  const text = await res.text();
  if (text.length > 0) {
    console.log("✅ Replay mode: mock hit, response length:", text.length);
    replayOk = true;
  }
} catch (err) {
  const msg = err instanceof Error ? err.message : String(err);
  if (msg.includes("Mock-Grid")) {
    console.log(
      "⚠️  Replay miss (no recorded mock — expected if record test was skipped):",
      msg.split("\n")[0]
    );
  } else {
    console.error("❌ Unexpected error:", msg);
  }
}

// ── Test 3: Mock miss ─────────────────────────────────────────────────────

console.log("\n=== Test 3: Mock miss (should throw) ===");
try {
  await fetch("https://httpbin.org/post?never-recorded=true", {
    method: "POST",
    body: JSON.stringify({ data: "not-in-db" }),
  });
  console.error("❌ Expected an error but got a response");
} catch (err) {
  const msg = err instanceof Error ? err.message : String(err);
  if (msg.includes("Mock-Grid")) {
    console.log("✅ Mock miss thrown correctly:", msg.split("\n")[0]);
  } else {
    console.error("❌ Wrong error:", msg);
  }
}

// ── Test 4: Events ────────────────────────────────────────────────────────

console.log("\n=== Test 4: Event stream ===");
console.log(`Events captured: ${events.length}`);
for (const e of events) {
  console.log(` - ${e.type}${"url" in e ? `: ${e.url}` : ""}`);
}

unsubscribe();
teardownProxy();

console.log("\n✅ Phase 3 smoke test complete\n");
