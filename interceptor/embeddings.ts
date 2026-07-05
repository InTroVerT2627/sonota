/**
 * interceptor/embeddings.ts
 *
 * Local embedding service for Mock-Grid semantic request matching.
 *
 * Responsibilities:
 *  - Initialize the feature extraction pipeline using Transformers.js.
 *  - Use the Xenova/all-MiniLM-L6-v2 model (runs fully on CPU, ~90MB size).
 *  - Convert text payloads into numerical vectors (embeddings).
 *  - Compute cosine similarity between vector embeddings.
 *
 * Performance:
 *  - The model is downloaded once on first execution and cached locally
 *    in the system's home directory.
 *  - Running inference on CPU takes roughly 15-50ms per prompt, avoiding
 *    any network calls or external embedding API fees.
 */

import { pipeline, type FeatureExtractionPipeline } from "@huggingface/transformers";
import { createLogger } from "../shared/logger";

const logger = createLogger("embeddings");

// ---------------------------------------------------------------------------
// Pipeline Singleton State
// ---------------------------------------------------------------------------

let extractorPromise: Promise<FeatureExtractionPipeline> | null = null;

/**
 * Get or initialize the feature extraction pipeline.
 * Ensures the model is loaded only once and cached.
 */
function getExtractor(): Promise<FeatureExtractionPipeline> {
  if (!extractorPromise) {
    logger.info("Initializing local HuggingFace all-MiniLM-L6-v2 pipeline...");
    extractorPromise = pipeline("feature-extraction", "Xenova/all-MiniLM-L6-v2")
      .then((p) => {
        logger.info("Local embedding pipeline successfully initialized!");
        return p;
      })
      .catch((err) => {
        logger.error("Failed to load local embedding pipeline", err);
        extractorPromise = null; // Reset on failure so we can retry next time
        throw err;
      });
  }
  return extractorPromise;
}

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

/**
 * Generate a vector embedding for a given text prompt.
 *
 * Parameters:
 *  - text: The request body or prompt string to encode.
 *
 * Returns a 1D array of 384 numbers representing the semantic embedding.
 */
export async function embedText(text: string): Promise<number[]> {
  try {
    const extractor = await getExtractor();
    
    // Mean pooling & normalization matches standard sentence-transformers
    const result = await extractor(text, { pooling: "mean", normalize: true });
    
    // Convert the ONNX tensor output into a plain JavaScript flat number array
    const embedding = result.tolist()[0] as number[];
    return embedding;
  } catch (err) {
    logger.error("Embedding generation failed", err);
    throw new Error(`[Mock-Grid Embeddings] Failed to generate local semantic embedding: ${String(err)}`);
  }
}

/**
 * Calculate the cosine similarity score between two vector embeddings.
 *
 * Cosine Similarity = (A • B) / (||A|| * ||B||)
 * Returns a score between -1.0 and 1.0 (1.0 represents exact semantic match).
 */
export function cosineSimilarity(vecA: number[], vecB: number[]): number {
  if (vecA.length !== vecB.length) {
    throw new Error(`[Mock-Grid Embeddings] Vector dimensions do not match: ${vecA.length} vs ${vecB.length}`);
  }

  let dotProduct = 0;
  let normA = 0;
  let normB = 0;

  for (let i = 0; i < vecA.length; i++) {
    const a = vecA[i] ?? 0;
    const b = vecB[i] ?? 0;
    dotProduct += a * b;
    normA += a * a;
    normB += b * b;
  }

  const denominator = Math.sqrt(normA) * Math.sqrt(normB);
  return denominator === 0 ? 0 : dotProduct / denominator;
}
