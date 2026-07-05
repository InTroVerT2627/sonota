/**
 * interceptor/hybrid_matcher.ts
 *
 * Weighted Hybrid Matcher Engine for Mock-Grid V2.0.
 * Computes individual sub-scores for URL path, Method, Query parameters,
 * headers, structural JSON trees, session contexts, sequences, and semantic embeddings,
 * compiling them into a single Weighted Confidence Score.
 */

import { URL } from "node:url";
import type { RecordedCall, RequestFingerprint } from "../shared/types";
import { cosineSimilarity } from "./embeddings";

export interface HybridScoreBreakdown {
  pathScore: number;
  methodScore: number;
  paramsScore: number;
  headersScore: number;
  semanticScore: number;
  structureScore: number;
  contextScore: number;
  sequenceScore: number;
}

export interface HybridMatchResult {
  score: number;
  breakdown: HybridScoreBreakdown;
}

/**
 * Extracts nested key path signatures from a JSON object.
 * e.g. { a: { b: 1 } } => ["a", "a.b"]
 */
export function getJsonStructureKeys(obj: any, prefix = ""): string[] {
  if (obj === null || typeof obj !== "object") return [];
  
  let keys: string[] = [];
  for (const k of Object.keys(obj)) {
    const path = prefix ? `${prefix}.${k}` : k;
    keys.push(path);
    if (typeof obj[k] === "object" && obj[k] !== null) {
      keys = keys.concat(getJsonStructureKeys(obj[k], path));
    }
  }
  return keys;
}

/**
 * Compares query parameters.
 */
function getQueryParamsScore(urlA: string, urlB: string): number {
  try {
    const paramsA = new URL(urlA).searchParams;
    const paramsB = new URL(urlB).searchParams;
    
    const setA = new Set(Array.from(paramsA.entries()).map(([k, v]) => `${k}=${v}`));
    const setB = new Set(Array.from(paramsB.entries()).map(([k, v]) => `${k}=${v}`));
    
    if (setA.size === 0 && setB.size === 0) return 1.0;
    
    let matches = 0;
    setA.forEach((item) => {
      if (setB.has(item)) matches++;
    });
    
    const union = new Set([...Array.from(setA), ...Array.from(setB)]).size;
    return matches / Math.max(1, union);
  } catch {
    return 0.0;
  }
}

/**
 * Compares headers, ignoring authorization and other dynamic keys.
 */
function getHeadersScore(headersA: Record<string, string>, headersB: Record<string, string>): number {
  const skipHeaders = new Set(["authorization", "cookie", "user-agent", "content-length", "host", "date"]);
  
  const cleanA = Object.keys(headersA)
    .filter((k) => !skipHeaders.has(k.toLowerCase()))
    .reduce((acc, k) => ({ ...acc, [k.toLowerCase()]: (headersA[k] || "") }), {} as Record<string, string>) as any;
    
  const cleanB = Object.keys(headersB)
    .filter((k) => !skipHeaders.has(k.toLowerCase()))
    .reduce((acc, k) => ({ ...acc, [k.toLowerCase()]: (headersB[k] || "") }), {} as Record<string, string>) as any;
    
  const keysA = Object.keys(cleanA);
  const keysB = Object.keys(cleanB);
  
  if (keysA.length === 0 && keysB.length === 0) return 1.0;
  
  let matches = 0;
  keysA.forEach((k) => {
    if (cleanB[k] !== undefined && cleanB[k] === cleanA[k]) matches++;
  });
  
  const union = new Set([...keysA, ...keysB]).size;
  return matches / Math.max(1, union);
}

/**
 * Compares JSON structural layout paths.
 */
function getJsonStructureScore(bodyA: string | null, bodyB: string | null): number {
  if (!bodyA && !bodyB) return 1.0;
  if (!bodyA || !bodyB) return 0.0;
  
  try {
    const keysA = getJsonStructureKeys(JSON.parse(bodyA));
    const keysB = getJsonStructureKeys(JSON.parse(bodyB));
    
    if (keysA.length === 0 && keysB.length === 0) return 1.0;
    
    const setA = new Set(keysA);
    const setB = new Set(keysB);
    
    let matches = 0;
    setA.forEach((k) => {
      if (setB.has(k)) matches++;
    });
    
    const union = new Set([...keysA, ...keysB]).size;
    return matches / Math.max(1, union);
  } catch {
    return bodyA.trim() === bodyB.trim() ? 1.0 : 0.0;
  }
}

/**
 * Computes the hybrid matching score.
 */
export async function calculateHybridScore(
  incoming: RequestFingerprint & { sessionId?: string; sequence?: number; requestHeaders?: Record<string, string> },
  candidate: RecordedCall & { requestHeaders?: Record<string, string> },
  candidateEmbedding?: number[],
  incomingEmbedding?: number[]
): Promise<HybridMatchResult> {
  
  // 1. Method verification (Required)
  if (incoming.method.toUpperCase() !== candidate.method.toUpperCase()) {
    return {
      score: 0.0,
      breakdown: { pathScore: 0, methodScore: 0, paramsScore: 0, headersScore: 0, semanticScore: 0, structureScore: 0, contextScore: 0, sequenceScore: 0 }
    };
  }

  // 2. URL Path Match (Weight: 0.35)
  let pathScore = 0.0;
  try {
    const pathA = new URL(incoming.url).pathname;
    const pathB = new URL(candidate.url).pathname;
    pathScore = pathA === pathB ? 1.0 : 0.0;
  } catch {
    pathScore = incoming.url === candidate.url ? 1.0 : 0.0;
  }

  // 3. Query Parameter Similarity (Weight: 0.10)
  const paramsScore = getQueryParamsScore(incoming.url, candidate.url);

  // 4. Header Similarity (Weight: 0.10)
  const headersScore = getHeadersScore(
    incoming.requestHeaders || {},
    candidate.requestHeaders || {}
  );

  // 5. Semantic Request Body Cosine Similarity (Weight: 0.25)
  let semanticScore = 0.0;
  if (!incoming.body && !candidate.requestBody) {
    semanticScore = 1.0;
  } else if (incomingEmbedding && candidateEmbedding) {
    semanticScore = cosineSimilarity(incomingEmbedding, candidateEmbedding);
  } else if (incoming.body === candidate.requestBody) {
    semanticScore = 1.0;
  }

  // 6. JSON Structural keys mapping (Weight: 0.10)
  const structureScore = getJsonStructureScore(incoming.body, candidate.requestBody);

  // 7. Session Context alignment (Weight: 0.05)
  const contextScore = incoming.sessionId === candidate.sessionId ? 1.0 : 0.0;

  // 8. Sequence alignment score (Weight: 0.05)
  const sequenceScore = incoming.sequence !== undefined 
    ? (1.0 - Math.min(1.0, Math.abs((candidate.sequence || 0) - incoming.sequence) / 10))
    : 1.0;

  // Compile final confidence score
  const finalScore = 
    (pathScore * 0.35) +
    (paramsScore * 0.10) +
    (headersScore * 0.10) +
    (semanticScore * 0.25) +
    (structureScore * 0.10) +
    (contextScore * 0.05) +
    (sequenceScore * 0.05);

  return {
    score: Math.max(0.0, Math.min(1.0, finalScore)),
    breakdown: {
      pathScore,
      methodScore: 1.0,
      paramsScore,
      headersScore,
      semanticScore,
      structureScore,
      contextScore,
      sequenceScore
    }
  };
}
