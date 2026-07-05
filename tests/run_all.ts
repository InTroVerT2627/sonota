/**
 * tests/run_all.ts
 *
 * Runs all V2.0 unit test suites in sequence.
 */

import { execSync } from "node:child_process";

function run() {
  console.log("=========================================");
  console.log("STARTING MOCK-GRID V2.0 TEST VERIFICATION");
  console.log("=========================================");

  try {
    console.log("\nExecuting Normalization tests...");
    execSync("pnpm exec tsx tests/normalization.test.ts", { stdio: "inherit" });

    console.log("\nExecuting Hybrid Matcher tests...");
    execSync("pnpm exec tsx tests/hybrid_matcher.test.ts", { stdio: "inherit" });

    console.log("\nExecuting Security & Cryptography tests...");
    execSync("pnpm exec tsx tests/security.test.ts", { stdio: "inherit" });

    console.log("\n=========================================");
    console.log("SUCCESS: ALL MOCK-GRID V2.0 TESTS PASSED!");
    console.log("=========================================");
  } catch (err) {
    console.error("\nERROR: Verification failed during test runs.");
    process.exit(1);
  }
}

run();
