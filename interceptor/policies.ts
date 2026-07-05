/**
 * interceptor/policies.ts
 *
 * Enterprise Cache Policy and Replay Rules Engine for Mock-Grid V2.0.
 * Manages TTLs, sliding expirations, unsafe registries, and per-provider replay modes
 * (Frozen, Strict, Adaptive, Live).
 */

import { getPolicy, db } from "./store";
import { createLogger } from "../shared/logger";

const logger = createLogger("policies");

// Unsafe endpoints list that should never be cached or replayed
const UNSAFE_ENDPOINTS_REGISTRY = new Set([
  "/v1/payment_intents",
  "/v1/charges",
  "/v1/refunds",
  "/v1/transfers",
  "/v1/payouts",
  "/v1/customers",
  "/messages.json",
  "/calls.json",
  "/v3/mail/send"
]);

/**
 * Checks if a URL matches an unsafe/state-modifying registry path.
 */
export function isRegistryUnsafe(url: string): boolean {
  try {
    const path = new URL(url).pathname;
    return Array.from(UNSAFE_ENDPOINTS_REGISTRY).some((unsafePath) =>
      path.includes(unsafePath)
    );
  } catch {
    return false;
  }
}

/**
 * Resolves the replay mode policy for a given provider (OpenAI, Gemini, etc.).
 * Modes: 'frozen' | 'strict' | 'adaptive' | 'live'
 */
export function getReplayPolicyForProvider(provider: string): "frozen" | "strict" | "adaptive" | "live" {
  const policyKey = `policy_replay_${provider.toLowerCase()}`;
  // Fall back to default global policy if no provider-specific policy is set
  const defaultMode = getPolicy("replay_mode", "adaptive") as any;
  return getPolicy(policyKey, defaultMode) as any;
}

/**
 * Checks if a cached mock call has expired based on TTL.
 */
export function isCacheExpired(recordedTimestamp: number, ttlSecondsOverride?: number | null): boolean {
  const defaultTtl = parseInt(getPolicy("ttl_seconds", "86400"), 10);
  const ttl = ttlSecondsOverride !== undefined && ttlSecondsOverride !== null ? ttlSecondsOverride : defaultTtl;
  
  if (ttl <= 0) return false; // 0 or negative means infinite cache life

  const age = (Date.now() - recordedTimestamp) / 1000;
  return age > ttl;
}

/**
 * Updates a recorded call's timestamp (sliding expiration).
 */
export function touchSlidingExpiration(callId: string): void {
  const slidingEnabled = getPolicy("sliding_expiration", "false") === "true";
  if (!slidingEnabled) return;

  try {
    db.prepare("UPDATE calls SET timestamp = ? WHERE id = ?").run(Date.now(), callId);
    logger.debug(`Touched sliding expiration for call ${callId}`);
  } catch (err) {
    logger.error("Failed to touch sliding expiration", err);
  }
}

/**
 * Adds an endpoint to the unsafe registry.
 */
export function registerUnsafeEndpoint(path: string): void {
  UNSAFE_ENDPOINTS_REGISTRY.add(path);
  logger.info(`Registered unsafe endpoint path: ${path}`);
}
