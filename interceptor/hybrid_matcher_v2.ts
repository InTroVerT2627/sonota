/**
 * interceptor/hybrid_matcher_v2.ts
 *
 * HybridMatcherV2 Engine for Mock-Grid V2.0.
 * Implements a weighted 10-point confidence scoring model combining URL, Method,
 * Query parameters, JSON structure, Semantic embeddings, Headers, Session context,
 * Sequence order, Provider health history, and Endpoint feedback accuracy.
 */

import { URL } from "node:url";
import type { RecordedCall, RequestFingerprint } from "../shared/types";
import { cosineSimilarity } from "./embeddings";
import { db, getPolicy } from "./store";

export interface HybridV2ScoreBreakdown {
  urlScore: number;
  methodScore: number;
  paramsScore: number;
  structureScore: number;
  embeddingScore: number;
  headersScore: number;
  sessionScore: number;
  sequenceScore: number;
  providerScore: number;
  historyScore: number;
}

export interface HybridV2MatchResult {
  score: number;
  breakdown: HybridV2ScoreBreakdown;
}

/**
 * Helper to identify provider from API request URL.
 */
export function getProviderName(url: string): string {
  const u = url.toLowerCase();
  if (u.includes("api.openai.com")) return "OpenAI";
  if (u.includes("api.anthropic.com")) return "Anthropic";
  if (u.includes("generativelanguage.googleapis.com")) return "Gemini";
  if (u.includes("api.stripe.com")) return "Stripe";
  if (u.includes("api.twilio.com")) return "Twilio";
  if (u.includes("api.sendgrid.com")) return "SendGrid";
  return "Custom";
}

/**
 * Extracts nested key path signatures from a JSON object.
 */
function getJsonStructureKeys(obj: any, prefix = ""): string[] {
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
 * Helper: Query parameter similarity.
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
 * Helper: Header similarity.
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
 * Helper: JSON structural similarity.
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
 * Retrieves Provider Confidence Score.
 */
function getProviderScore(providerName: string): number {
  try {
    const row = db.prepare("SELECT success_count, failure_count FROM provider_health WHERE provider = ?").get(providerName) as any;
    if (row && (row.success_count + row.failure_count) > 0) {
      return row.success_count / (row.success_count + row.failure_count);
    }
  } catch {
    // Ignore
  }
  return 0.85; // Default fallback score
}

/**
 * Retrieves Historical Accuracy Score for endpoint.
 */
function getHistoryScore(endpoint: string): number {
  try {
    const row = db.prepare("SELECT positive_feedback, negative_feedback FROM learning_rates WHERE endpoint = ?").get(endpoint) as any;
    if (row && (row.positive_feedback + row.negative_feedback) > 0) {
      return row.positive_feedback / (row.positive_feedback + row.negative_feedback);
    }
  } catch {
    // Ignore
  }
  return 0.80; // Default fallback accuracy
}

/**
 * Computes V2 Hybrid Matching Score.
 */
export async function calculateHybridScoreV2(
  incoming: RequestFingerprint & { sessionId?: string; sequence?: number; requestHeaders?: Record<string, string> },
  candidate: RecordedCall & { requestHeaders?: Record<string, string> },
  candidateEmbedding?: number[],
  incomingEmbedding?: number[]
): Promise<HybridV2MatchResult> {
  
  // 1. Method verification (Required)
  const methodScore = incoming.method.toUpperCase() === candidate.method.toUpperCase() ? 1.0 : 0.0;
  if (methodScore === 0.0) {
    return {
      score: 0.0,
      breakdown: { urlScore: 0, methodScore: 0, paramsScore: 0, structureScore: 0, embeddingScore: 0, headersScore: 0, sessionScore: 0, sequenceScore: 0, providerScore: 0, historyScore: 0 }
    };
  }

  // 2. URL Path Match
  let urlScore = 0.0;
  try {
    const pathA = new URL(incoming.url).pathname;
    const pathB = new URL(candidate.url).pathname;
    urlScore = pathA === pathB ? 1.0 : 0.0;
  } catch {
    urlScore = incoming.url === candidate.url ? 1.0 : 0.0;
  }

  // 3. Query Parameter Similarity
  const paramsScore = getQueryParamsScore(incoming.url, candidate.url);

  // 4. JSON Structural Similarity
  const structureScore = getJsonStructureScore(incoming.body, candidate.requestBody);

  // 5. Semantic Request Body Cosine Similarity
  let embeddingScore = 0.0;
  if (!incoming.body && !candidate.requestBody) {
    embeddingScore = 1.0;
  } else if (incomingEmbedding && candidateEmbedding) {
    embeddingScore = cosineSimilarity(incomingEmbedding, candidateEmbedding);
  } else if (incoming.body === candidate.requestBody) {
    embeddingScore = 1.0;
  }

  // 6. Header Similarity (ignoring authentication)
  const headersScore = getHeadersScore(
    incoming.requestHeaders || {},
    candidate.requestHeaders || {}
  );

  // 7. Session Context alignment
  const sessionScore = incoming.sessionId === candidate.sessionId ? 1.0 : 0.0;

  // 8. Sequence alignment score
  const sequenceScore = incoming.sequence !== undefined 
    ? (1.0 - Math.min(1.0, Math.abs((candidate.sequence || 0) - incoming.sequence) / 10))
    : 1.0;

  // 9. Provider health score
  const providerName = getProviderName(incoming.url);
  const providerScore = getProviderScore(providerName);

  // 10. Historical Accuracy score
  let pathname = incoming.url;
  try {
    pathname = new URL(incoming.url).pathname;
  } catch {
    // Ignore
  }
  const historyScore = getHistoryScore(pathname);

  // Load custom weights or default fallback weights
  const weights = {
    url: parseFloat(getPolicy("weight_url", "0.35")),
    method: parseFloat(getPolicy("weight_method", "0.05")),
    params: parseFloat(getPolicy("weight_params", "0.10")),
    structure: parseFloat(getPolicy("weight_structure", "0.15")),
    embedding: parseFloat(getPolicy("weight_embedding", "0.25")),
    headers: parseFloat(getPolicy("weight_headers", "0.05")),
    session: parseFloat(getPolicy("weight_session", "0.02")),
    sequence: parseFloat(getPolicy("weight_sequence", "0.02")),
    provider: parseFloat(getPolicy("weight_provider", "0.01")),
    history: parseFloat(getPolicy("weight_history", "0.01"))
  };

  // Compile final confidence score
  const finalScore = 
    (urlScore * weights.url) +
    (methodScore * weights.method) +
    (paramsScore * weights.params) +
    (structureScore * weights.structure) +
    (embeddingScore * weights.embedding) +
    (headersScore * weights.headers) +
    (sessionScore * weights.session) +
    (sequenceScore * weights.sequence) +
    (providerScore * weights.provider) +
    (historyScore * weights.history);

  return {
    score: Math.max(0.0, Math.min(1.0, finalScore)),
    breakdown: {
      urlScore,
      methodScore,
      paramsScore,
      structureScore,
      embeddingScore,
      headersScore,
      sessionScore,
      sequenceScore,
      providerScore,
      historyScore
    }
  };
}
