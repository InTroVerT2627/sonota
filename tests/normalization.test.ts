/**
 * tests/normalization.test.ts
 *
 * Unit tests for the intelligent request normalization engine.
 */

import { normalizeUrl, normalizeBody, normalizeString } from "../interceptor/normalization";
import assert from "node:assert";

function runTests() {
  console.log("Running Normalization tests...");

  // 1. String normalization
  const uuid = "4f8490a4-e918-47e2-8924-f72be5ee229d";
  const date = "2026-07-04T12:00:00.000Z";
  const text = `User ID: ${uuid}, Created: ${date}`;
  const normalizedText = normalizeString(text);
  assert.ok(normalizedText.includes("__UUID__"), "Should replace UUID");
  assert.ok(normalizedText.includes("__DATE__"), "Should replace ISO date");
  console.log("✓ String normalization passed");

  // 2. URL query parameters normalization
  const url = `https://api.stripe.com/v1/charges?customer=cus_12345&sig=abc123xyz&created=1719999999`;
  const normalizedUrl = normalizeUrl(url);
  assert.ok(normalizedUrl.includes("sig=__DYNAMIC__"), "Should redact sig parameter");
  assert.ok(normalizedUrl.includes("created=__DYNAMIC__"), "Should redact created timestamp parameter");
  console.log("✓ URL normalization passed");

  // 3. Recursive JSON normalization
  const body = JSON.stringify({
    userId: "user_9876",
    sessionToken: "sess_abcxyz",
    amount: 1500,
    nested: {
      timestamp: 1719999999000,
      value: "hello world"
    }
  });
  const normalizedBody = normalizeBody(body);
  assert.ok(normalizedBody, "Normalized body should not be null");
  
  const parsed = JSON.parse(normalizedBody);
  assert.strictEqual(parsed.userId, "__DYNAMIC__", "Should mask userId key");
  assert.strictEqual(parsed.sessionToken, "__DYNAMIC__", "Should mask sessionToken key");
  assert.strictEqual(parsed.amount, "__DYNAMIC__", "Should mask amount key");
  assert.strictEqual(parsed.nested.timestamp, "__DYNAMIC__", "Should mask nested timestamp key");
  assert.strictEqual(parsed.nested.value, "hello world", "Should preserve static keys value");
  console.log("✓ JSON body normalization passed");

  console.log("All Normalization tests successfully completed!");
}

runTests();
