/**
 * tests/security.test.ts
 *
 * Unit tests for the Cryptography and payload scrubbing security module.
 */

import { encrypt, decrypt, redactSensitiveData } from "../interceptor/security";
import assert from "node:assert";

function runTests() {
  console.log("Running Security & Cryptography tests...");

  // 1. Encryption and Decryption loop
  const rawText = "Secret developer payload: token_abc_123_xyz";
  const cipher = encrypt(rawText);
  assert.notStrictEqual(cipher, rawText, "Cipher should not match raw text");
  assert.ok(cipher.includes(":"), "Cipher should contain GCM format delimiters");

  const plainText = decrypt(cipher);
  assert.strictEqual(plainText, rawText, "Decrypted text should match the original text");
  console.log("✓ AES-256-GCM encryption loop passed");

  // 2. Sensitive data redaction
  const jsonPayload = JSON.stringify({
    username: "dev_agent",
    password: "super_secret_password_123",
    cardDetails: {
      number: "4111 1111 1111 1111", // Visa CC
      cvc: "123"
    },
    message: "Authorization: Bearer my_secret_jwt_token_value"
  });

  const scrubbedBody = redactSensitiveData(jsonPayload);
  assert.ok(scrubbedBody, "Scrubbed body should not be null");
  
  const parsed = JSON.parse(scrubbedBody);
  assert.strictEqual(parsed.password, "[REDACTED_SENSITIVE]", "Should scrub password property");
  assert.strictEqual(parsed.cardDetails.cvc, "[REDACTED_SENSITIVE]", "Should scrub CVC property");
  assert.ok(
    parsed.cardDetails.number === "[REDACTED_CARD]" || parsed.cardDetails.number === "[REDACTED_SENSITIVE]",
    "Should identify and scrub card number pattern"
  );
  assert.ok(parsed.message.includes("[REDACTED_TOKEN]"), "Should redact Authorization bearer tokens inside strings");
  console.log("✓ JSON sensitive scrubber passed");

  console.log("All Security & Cryptography tests successfully completed!");
}

runTests();
