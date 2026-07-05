/**
 * shared/config.ts
 *
 * Central configuration for Mock-Grid.
 * Reads from environment variables with typed defaults.
 * Consumed by the interceptor, store, and CLI.
 *
 * Pattern: import { config } from "@shared/config.js" — never read process.env
 * directly in feature code.
 */

import { resolve, dirname } from "path";
import { fileURLToPath } from "url";
import type { InterceptorMode } from "./types";

// ---------------------------------------------------------------------------
// Resolve project root (works from any subdirectory)
// ---------------------------------------------------------------------------

const __dirname = dirname(fileURLToPath(import.meta.url));
const PROJECT_ROOT = resolve(__dirname, "..");

// ---------------------------------------------------------------------------
// Typed environment reader
// ---------------------------------------------------------------------------

function env(key: string, fallback: string): string {
  return process.env[key] ?? fallback;
}

function envNumber(key: string, fallback: number): number {
  const raw = process.env[key];
  if (raw === undefined) return fallback;
  const parsed = Number(raw);
  if (Number.isNaN(parsed)) {
    throw new Error(
      `[Mock-Grid Config] Environment variable "${key}" must be a number, got "${raw}"`
    );
  }
  return parsed;
}

function envEnum<T extends string>(
  key: string,
  allowed: readonly T[],
  fallback: T
): T {
  const raw = process.env[key];
  if (raw === undefined) return fallback;
  if (!allowed.includes(raw as T)) {
    throw new Error(
      `[Mock-Grid Config] "${key}" must be one of [${allowed.join(", ")}], got "${raw}"`
    );
  }
  return raw as T;
}

// ---------------------------------------------------------------------------
// Exported configuration object
// ---------------------------------------------------------------------------

export const config = {
  // ---- Runtime ----

  /** Working directory for SQLite db file */
  dataDir: env("MOCKGRID_DATA_DIR", resolve(PROJECT_ROOT, "data")),

  /** SQLite database filename */
  dbFilename: env("MOCKGRID_DB_FILENAME", "sessions.db"),

  /** Computed absolute path to the SQLite file */
  get dbPath(): string {
    return resolve(this.dataDir, this.dbFilename);
  },

  // ---- Interceptor ----

  /** Starting mode when the interceptor initialises */
  initialMode: envEnum(
    "MOCKGRID_MODE",
    ["record", "replay"] as const,
    "record"
  ) satisfies InterceptorMode,

  /**
   * Comma-separated list of hostnames to bypass interception.
   * Always includes localhost variants automatically.
   */
  passthroughHosts: env(
    "MOCKGRID_PASSTHROUGH_HOSTS",
    "localhost,127.0.0.1,::1"
  )
    .split(",")
    .map((h) => h.trim())
    .filter(Boolean),

  // ---- Matching engine ----

  /**
   * Minimum Jaccard similarity score [0, 1] for structural matching to
   * accept a candidate as a valid mock match.
   * Tune upward if you get too many false positives.
   */
  structuralSimilarityThreshold: envNumber(
    "MOCKGRID_SIMILARITY_THRESHOLD",
    0.7
  ),

  // ---- Cost estimation ----

  /** Cost per 1,000 tokens (USD) — used for OpenAI/Anthropic estimates */
  llmCostPer1kTokens: envNumber("MOCKGRID_LLM_COST_PER_1K_TOKENS", 0.003),

  /** Assumed average characters per token (rough heuristic) */
  charsPerToken: envNumber("MOCKGRID_CHARS_PER_TOKEN", 4),

  // ---- Dashboard / SSE ----

  /** Next.js dev server port */
  dashboardPort: envNumber("MOCKGRID_DASHBOARD_PORT", 3000),

  /** Max number of SSE events kept in the in-memory ring buffer */
  eventBufferSize: envNumber("MOCKGRID_EVENT_BUFFER_SIZE", 500),

  // ---- Logging ----

  /** Log verbosity */
  logLevel: envEnum(
    "MOCKGRID_LOG_LEVEL",
    ["debug", "info", "warn", "error", "silent"] as const,
    "info"
  ),
} as const;

export type Config = typeof config;
