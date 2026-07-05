/**
 * interceptor/matcher_v2.ts
 *
 * HybridMatcherV2 Replay Matching Engine for Mock-Grid V2.0.
 * Orchestrates weighted 10-point confidence comparisons, HNSW search index optimization,
 * and endpoint-specific matching thresholds.
 */

import { createLogger } from "../shared/logger";
import type { MatchResult, RecordedCall, RequestFingerprint } from "../shared/types";
import { embedText } from "./embeddings";
import { findCandidates, findExactMatch, getThresholdForEndpoint } from "./store";
import { calculateHybridScoreV2 } from "./hybrid_matcher_v2";
import { searchVectors } from "./vector_index";

const logger = createLogger("matcher-v2");

// In-Memory Vector Cache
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

export interface MatchResultV2 extends MatchResult {
  breakdown?: any;
}

/**
 * Main V2 matching entry point.
 */
export async function findMatchV2(
  fingerprint: RequestFingerprint & { sessionId?: string; sequence?: number; requestHeaders?: Record<string, string> }
): Promise<MatchResultV2 | null> {
  const { url, method, body } = fingerprint;

  // ── Stage 1: Exact Match Fast Path ─────────────────────────────────────────
  const exactHit = await findExactMatch(url, method, body);
  if (exactHit) {
    logger.debug(`Stage 1 Exact match hit: ${exactHit.id}`);
    return { call: exactHit, strategy: "exact", score: 1.0 };
  }

  // ── Stage 2: Retrieve candidates ───────────────────────────────────────────
  const candidates = await findCandidates(url, method);
  if (candidates.length === 0) {
    logger.debug(`No matching candidates found for ${method} ${url}`);
    return null;
  }

  logger.debug(`Exact match missed — executing Hybrid Matching V2 Engine across ${candidates.length} candidates...`);

  // Compute target embedding
  let incomingEmbedding: number[] | undefined;
  if (body) {
    try {
      incomingEmbedding = await getOrComputeEmbedding(body);
    } catch (err) {
      logger.warn("Failed to compute target embedding", err);
    }
  }

  // Optimize candidate retrieval with Vector Search (HNSW or Matrix Fallback)
  let bestCandidateId: string | null = null;
  let vectorSearchMatchedScore = -1;

  if (incomingEmbedding) {
    const candidateVectors: { id: string; vector: number[] }[] = [];
    for (const c of candidates) {
      if (c.requestBody) {
        try {
          const v = await getOrComputeEmbedding(c.requestBody);
          candidateVectors.push({ id: c.id, vector: v });
        } catch {
          // Ignore
        }
      }
    }
    
    if (candidateVectors.length > 0) {
      const searchRes = await searchVectors(incomingEmbedding, candidateVectors);
      if (searchRes) {
        bestCandidateId = searchRes.id;
        vectorSearchMatchedScore = searchRes.score;
      }
    }
  }

  // Evaluate candidate scores using 10-point Weighted Model
  let bestCandidate: RecordedCall | null = null;
  let bestScore = -1;
  let bestBreakdown: any = null;

  // Resolve custom threshold for this url pathname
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

    const { score, breakdown } = await calculateHybridScoreV2(
      fingerprint,
      candidate,
      candidateEmbedding,
      incomingEmbedding
    );

    // If this candidate was matching via HNSW vector index, boost slightly
    let finalScore = score;
    if (candidate.id === bestCandidateId && vectorSearchMatchedScore > 0) {
      finalScore = Math.max(score, (score * 0.9 + vectorSearchMatchedScore * 0.1));
    }

    if (finalScore > bestScore) {
      bestScore = finalScore;
      bestCandidate = candidate;
      bestBreakdown = breakdown;
    }
  }

  if (bestCandidate && bestScore >= threshold) {
    const isNormalized = bestScore === 1.0 && body !== bestCandidate.requestBody;
    const strategy = isNormalized ? "normalized" : "semantic";
    logger.info(`V2 Hybrid Match Hit: ${bestCandidate.id} (Score: ${bestScore.toFixed(3)}, Threshold: ${threshold})`);
    
    return {
      call: bestCandidate,
      strategy,
      score: bestScore,
      breakdown: bestBreakdown
    };
  }

  logger.debug(`Best hybrid V2 score ${bestScore.toFixed(3)} below threshold ${threshold}`);
  return null;
}
