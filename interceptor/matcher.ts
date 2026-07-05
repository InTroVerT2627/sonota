/**
 * interceptor/matcher.ts
 *
 * Intelligent request-matching engine for Mock-Grid replay mode.
 *
 * Matching Strategy (three-stage, progressive complexity):
 *
 *  Stage 1 — Exact Hash Match
 *    - Hashes parameters (URL, method, sorted JSON body) into SHA-256.
 *    - Fastest path (<1ms, no analysis needed).
 *
 *  Stage 2 — Normalized JSON Match
 *    - Compares request bodies after stripping dynamic keys:
 *      IDs, UUIDs, nonces, timestamps, created_at/updated_at fields.
 *    - Prevents false-misses due to generated IDs or timestamps.
 *
 *  Stage 3 — Semantic Similarity (Local all-MiniLM-L6-v2 Embeddings)
 *    - Invoked when Stage 1 & 2 fail.
 *    - Generates vector embeddings for request bodies using CPU pipeline.
 *    - Compares vectors using cosine similarity.
 *    - Matches if similarity score > threshold (from config).
 *    - Uses a memory cache for vectors to ensure fast, sub-30ms replay.
 */

import { createLogger } from "../shared/logger";
import type { MatchResult, RecordedCall, RequestFingerprint } from "../shared/types";
import { embedText } from "./embeddings";
import { findCandidates, findExactMatch, getThresholdForEndpoint } from "./store";
import { calculateHybridScore } from "./hybrid_matcher";

const logger = createLogger("matcher");

// ---------------------------------------------------------------------------
// In-Memory Vector Cache
// ---------------------------------------------------------------------------

const embeddingCache = new Map<string, number[]>();

async function getOrComputeEmbedding(text: string): Promise<number[]> {
  const trimmed = text.trim();
  let cached = embeddingCache.get(trimmed);
  if (!cached) {
    cached = await embedText(trimmed);
    embeddingCache.set(trimmed, cached);
  }
  return cached;
}

// ---------------------------------------------------------------------------

// Public API
// ---------------------------------------------------------------------------

export async function findMatch(
  fingerprint: RequestFingerprint & { sessionId?: string; sequence?: number; requestHeaders?: Record<string, string> }
): Promise<MatchResult | null> {
  const { url, method, body } = fingerprint;

  // ── Stage 1: Exact Match Fast Path ─────────────────────────────────────────
  const exactHit = await findExactMatch(url, method, body);
  if (exactHit) {
    logger.debug(`Stage 1 Exact match hit: ${exactHit.id}`);
    return { call: exactHit, strategy: "exact", score: 1.0 };
  }

  // ── Stage 2 & 3: Hybrid Scoring candidates ─────────────────────────────────
  const candidates = await findCandidates(url, method);
  if (candidates.length === 0) {
    logger.debug(`No matching candidates found for ${method} ${url}`);
    return null;
  }

  logger.debug(`Exact match missed — executing Hybrid Matching Engine across ${candidates.length} candidates...`);

  let incomingEmbedding: number[] | undefined;
  if (body) {
    try {
      incomingEmbedding = await getOrComputeEmbedding(body);
    } catch (err) {
      logger.warn("Failed to compute target embedding, falling back to string match", err);
    }
  }

  let bestCandidate: RecordedCall | null = null;
  let bestScore = -1;

  // Get threshold per endpoint pathname (e.g. /v1/chat/completions)
  let endpoint = url;
  try {
    endpoint = new URL(url).pathname;
  } catch {
    // Ignore
  }
  const threshold = getThresholdForEndpoint(endpoint);

  for (const candidate of candidates) {
    let candidateEmbedding: number[] | undefined;
    if (candidate.requestBody) {
      try {
        candidateEmbedding = await getOrComputeEmbedding(candidate.requestBody);
      } catch {
        // Ignore
      }
    }

    const { score } = await calculateHybridScore(
      fingerprint,
      candidate,
      candidateEmbedding,
      incomingEmbedding
    );

    if (score > bestScore) {
      bestScore = score;
      bestCandidate = candidate;
    }
  }

  if (bestCandidate && bestScore >= threshold) {
    const isNormalized = bestScore === 1.0 && body !== bestCandidate.requestBody;
    const strategy = isNormalized ? "normalized" : "semantic";
    logger.info(`Hybrid Match Hit: ${bestCandidate.id} (Score: ${bestScore.toFixed(3)}, Threshold: ${threshold})`);
    return { call: bestCandidate, strategy, score: bestScore };
  }

  logger.debug(`Best hybrid score ${bestScore.toFixed(3)} below threshold ${threshold}`);
  return null;
}
