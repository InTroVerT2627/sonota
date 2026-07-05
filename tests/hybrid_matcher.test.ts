/**
 * tests/hybrid_matcher.test.ts
 *
 * Unit tests for the Weighted Hybrid Matcher Engine.
 */

import { calculateHybridScore, getJsonStructureKeys } from "../interceptor/hybrid_matcher";
import type { RecordedCall, RequestFingerprint } from "../shared/types";
import assert from "node:assert";

async function runTests() {
  console.log("Running Hybrid Matcher tests...");

  // 1. JSON structure path extraction
  const structure = {
    a: 1,
    b: {
      c: "hello",
      d: [1, 2]
    }
  };
  const keys = getJsonStructureKeys(structure);
  assert.ok(keys.includes("a"), "Should extract top level key 'a'");
  assert.ok(keys.includes("b.c"), "Should extract nested key path 'b.c'");
  assert.ok(keys.includes("b.d"), "Should extract array parent key 'b.d'");
  console.log("✓ JSON structure parser passed");

  // 2. Exact match candidate evaluation
  const incoming: RequestFingerprint & { sessionId: string; sequence: number } = {
    url: "https://api.openai.com/v1/chat/completions",
    method: "POST",
    body: JSON.stringify({ model: "gpt-4", messages: [{ role: "user", content: "hello" }] }),
    sessionId: "session-a",
    sequence: 1
  };

  const candidate: RecordedCall = {
    id: "call-1",
    sessionId: "session-a",
    sequence: 1,
    url: "https://api.openai.com/v1/chat/completions",
    method: "POST",
    requestBody: JSON.stringify({ model: "gpt-4", messages: [{ role: "user", content: "hello" }] }),
    responseBody: "hi",
    statusCode: 200,
    responseHeaders: {},
    latencyMs: 120,
    estimatedCost: 0.01,
    timestamp: Date.now(),
    promptTokens: 10,
    completionTokens: 5,
    responseSize: 20,
    isSafe: true
  };

  const exactResult = await calculateHybridScore(incoming, candidate);
  assert.strictEqual(exactResult.score, 1.0, "Exact match should score 1.0");
  console.log("✓ Hybrid exact match passed");

  // 3. Method mismatch check
  const methodMismatch = await calculateHybridScore(
    { ...incoming, method: "GET" },
    candidate
  );
  assert.strictEqual(methodMismatch.score, 0.0, "Method mismatch should discard candidate (score 0.0)");
  console.log("✓ Hybrid method validation passed");

  // 4. Session mismatch check
  const sessionMismatch = await calculateHybridScore(
    { ...incoming, sessionId: "session-b" },
    candidate
  );
  // Weight of session context is 0.05. Score should decrease to 0.95.
  assert.ok(sessionMismatch.score < 1.0, "Session mismatch should reduce match confidence");
  console.log("✓ Hybrid session context check passed");

  console.log("All Hybrid Matcher tests successfully completed!");
}

runTests().catch(console.error);
