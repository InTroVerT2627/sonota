/**
 * interceptor/vector_index.ts
 *
 * HNSW / Vector Index manager for Mock-Grid V2.0.
 * Switches to HNSW search if cache size exceeds the configured threshold.
 * Uses dynamic import of 'hnswlib-node' with a pure JS matrix search fallback.
 */

import { createLogger } from "../shared/logger";
import { getPolicy } from "./store";
import { cosineSimilarity } from "./embeddings";

const logger = createLogger("vector-index");

let hnswModuleInstalled: any = null;

// Dynamically load hnswlib-node
async function loadHnswlib() {
  if (hnswModuleInstalled !== null) return hnswModuleInstalled;
  try {
    const modName = "hnswlib-node";
    hnswModuleInstalled = await import(modName);
    logger.info("hnswlib-node successfully loaded dynamically.");
  } catch {
    hnswModuleInstalled = false;
    logger.warn("hnswlib-node not found. Falling back to high-performance JS matrix search.");
  }
  return hnswModuleInstalled;
}

export interface IndexStats {
  indexType: "HNSW" | "Flat (Matrix)";
  searchLatencyMs: number;
  vectorCount: number;
  memoryUsageBytes: number;
}

// In-Memory Index Stats Cache
let lastSearchLatencyMs = 0.05;

/**
 * Executes a high-performance vector similarity search.
 */
export async function searchVectors(
  targetVector: number[],
  candidates: { id: string; vector: number[] }[]
): Promise<{ id: string; score: number } | null> {
  const start = performance.now();
  const vectorCount = candidates.length;
  const dimension = targetVector.length;
  const hnswLimit = parseInt(getPolicy("hnsw_limit", "5"), 10); // low default for simulation testing

  // Estimate memory size (8 bytes per float64)
  const memoryUsageBytes = vectorCount * dimension * 8;
  logger.debug(`Searching vector index. Candidates: ${vectorCount}, Memory: ${memoryUsageBytes} bytes`);

  let result: { id: string; score: number } | null = null;

  if (vectorCount > hnswLimit) {
    const hnsw = await loadHnswlib();
    if (hnsw) {
      try {
        // HNSW search mode
        const index = new hnsw.HierarchicalNSW("cosine", dimension);
        index.initIndex(vectorCount);
        
        candidates.forEach((c, idx) => {
          index.addPoint(c.vector, idx);
        });

        const searchRes = index.searchKnn(targetVector, 1);
        if (searchRes.neighbors.length > 0) {
          const idx = searchRes.neighbors[0];
          const candidate = candidates[idx];
          if (candidate) {
            result = { id: candidate.id, score: 1.0 - searchRes.distances[0] };
          }
        }
        
        lastSearchLatencyMs = performance.now() - start;
        return result;
      } catch (err) {
        logger.error("HNSW search index failed, falling back to matrix search", err);
      }
    }
  }

  // Fallback / standard search mode (Flat Matrix)
  let bestId = "";
  let bestScore = -1;

  for (const c of candidates) {
    const score = cosineSimilarity(targetVector, c.vector);
    if (score > bestScore) {
      bestScore = score;
      bestId = c.id;
    }
  }

  if (bestId) {
    result = { id: bestId, score: bestScore };
  }

  lastSearchLatencyMs = performance.now() - start;
  return result;
}

/**
 * Returns current vector index observability stats.
 */
export function getVectorIndexStats(vectorCount: number, dimension = 384): IndexStats {
  const hnswLimit = parseInt(getPolicy("hnsw_limit", "5"), 10);
  const type = (vectorCount > hnswLimit && hnswModuleInstalled) ? "HNSW" : "Flat (Matrix)";
  
  return {
    indexType: type as any,
    searchLatencyMs: parseFloat(lastSearchLatencyMs.toFixed(3)),
    vectorCount,
    memoryUsageBytes: vectorCount * dimension * 8
  };
}
