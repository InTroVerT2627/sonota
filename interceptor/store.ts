/**
 * interceptor/store.ts
 *
 * SQLite storage layer for Mock-Grid using the built-in node:sqlite module.
 *
 * Responsibilities:
 *  - Open/initialise database and run schema migrations.
 *  - Persist captured requests, responses, token metrics, size, and safety flags.
 *  - Retrieve exact and candidates rows for the matching engine.
 *  - Read and update simulation configuration settings.
 *  - Handle session export and import mock packs.
 */

import { DatabaseSync, StatementSync } from "node:sqlite";
import { randomUUID } from "node:crypto";
import { mkdirSync } from "node:fs";
import { dirname } from "node:path";
import { config } from "../shared/config";
import { createLogger } from "../shared/logger";
import type {
  CallInput,
  CallRow,
  RecordedCall,
  Session,
  SimulationSettings,
} from "../shared/types";

import { encrypt, decrypt, redactSensitiveData } from "./security";
import { normalizeUrl, normalizeBody } from "./normalization";

const logger = createLogger("store");

// ---------------------------------------------------------------------------
// Database initialisation (module-level singleton)
// ---------------------------------------------------------------------------

function openDatabase(): DatabaseSync {
  mkdirSync(dirname(config.dbPath), { recursive: true });
  const db = new DatabaseSync(config.dbPath);

  db.exec("PRAGMA journal_mode = WAL");
  db.exec("PRAGMA foreign_keys = ON");
  db.exec("PRAGMA synchronous = NORMAL");
  db.exec("PRAGMA busy_timeout = 5000");

  return db;
}

const db = openDatabase();

// ---------------------------------------------------------------------------
// Schema Setup
// ---------------------------------------------------------------------------

db.exec(`
  CREATE TABLE IF NOT EXISTS calls (
    id                TEXT    PRIMARY KEY,
    session_id        TEXT    NOT NULL,
    sequence          INTEGER NOT NULL,
    url               TEXT    NOT NULL,
    method            TEXT    NOT NULL,
    request_body      TEXT,
    response_body     TEXT    NOT NULL,
    status_code       INTEGER NOT NULL,
    response_headers  TEXT    NOT NULL DEFAULT '{}',
    latency_ms        INTEGER NOT NULL DEFAULT 0,
    estimated_cost    REAL    NOT NULL DEFAULT 0,
    timestamp         INTEGER NOT NULL
  );

  CREATE TABLE IF NOT EXISTS simulations (
    id                     TEXT    PRIMARY KEY,
    offline_mode           INTEGER NOT NULL DEFAULT 0,
    rate_limit_429         INTEGER NOT NULL DEFAULT 0,
    server_error_500       INTEGER NOT NULL DEFAULT 0,
    artificial_latency_ms  INTEGER NOT NULL DEFAULT 0
  );

  CREATE INDEX IF NOT EXISTS idx_calls_session_id ON calls (session_id);
  CREATE INDEX IF NOT EXISTS idx_calls_url_method ON calls (url, method);
  CREATE INDEX IF NOT EXISTS idx_calls_session_sequence ON calls (session_id, sequence);
`);

// Run incremental migrations to add prompt_tokens, completion_tokens, response_size, and is_safe columns
try { db.exec("ALTER TABLE calls ADD COLUMN prompt_tokens INTEGER NOT NULL DEFAULT 0;"); } catch { /* Already exists */ }
try { db.exec("ALTER TABLE calls ADD COLUMN completion_tokens INTEGER NOT NULL DEFAULT 0;"); } catch { /* Already exists */ }
try { db.exec("ALTER TABLE calls ADD COLUMN response_size INTEGER NOT NULL DEFAULT 0;"); } catch { /* Already exists */ }
try { db.exec("ALTER TABLE calls ADD COLUMN is_safe INTEGER NOT NULL DEFAULT 1;"); } catch { /* Already exists */ }

// Run V2.0 incremental migrations
try { db.exec("ALTER TABLE calls ADD COLUMN normalized_url TEXT;"); } catch { /* Already exists */ }
try { db.exec("ALTER TABLE calls ADD COLUMN normalized_body TEXT;"); } catch { /* Already exists */ }
try { db.exec("ALTER TABLE calls ADD COLUMN workflow_id TEXT;"); } catch { /* Already exists */ }
try { db.exec("ALTER TABLE calls ADD COLUMN step_number INTEGER DEFAULT 0;"); } catch { /* Already exists */ }
try { db.exec("ALTER TABLE calls ADD COLUMN ttl_seconds INTEGER;"); } catch { /* Already exists */ }
try { db.exec("ALTER TABLE calls ADD COLUMN expiration_timestamp INTEGER;"); } catch { /* Already exists */ }

// Create V2.0 tables
db.exec(`
  CREATE TABLE IF NOT EXISTS learning_rates (
    endpoint            TEXT    PRIMARY KEY,
    threshold           REAL    NOT NULL DEFAULT 0.75,
    positive_feedback   INTEGER NOT NULL DEFAULT 0,
    negative_feedback   INTEGER NOT NULL DEFAULT 0
  );

  CREATE TABLE IF NOT EXISTS drift_reports (
    id                  TEXT    PRIMARY KEY,
    call_id             TEXT    NOT NULL,
    diffs               TEXT    NOT NULL,
    latency_drift       INTEGER NOT NULL,
    status              TEXT    NOT NULL,
    timestamp           INTEGER NOT NULL
  );

  CREATE TABLE IF NOT EXISTS policies (
    key                 TEXT    PRIMARY KEY,
    value               TEXT    NOT NULL
  );

  CREATE TABLE IF NOT EXISTS provider_health (
    provider            TEXT    PRIMARY KEY,
    success_count       INTEGER NOT NULL DEFAULT 0,
    failure_count       INTEGER NOT NULL DEFAULT 0,
    total_latency_ms    INTEGER NOT NULL DEFAULT 0,
    saved_cost          REAL    NOT NULL DEFAULT 0,
    saved_tokens        INTEGER NOT NULL DEFAULT 0,
    drift_count         INTEGER NOT NULL DEFAULT 0
  );

  CREATE TABLE IF NOT EXISTS workflow_steps (
    id                  TEXT    PRIMARY KEY,
    workflow_id         TEXT    NOT NULL,
    agent_name          TEXT    NOT NULL,
    session_id          TEXT    NOT NULL,
    step_number         INTEGER NOT NULL,
    url                 TEXT    NOT NULL,
    method              TEXT    NOT NULL,
    request_body        TEXT,
    match_id            TEXT,
    timestamp           INTEGER NOT NULL
  );

  CREATE TABLE IF NOT EXISTS recorded_webhooks (
    id                  TEXT    PRIMARY KEY,
    provider            TEXT    NOT NULL,
    headers             TEXT    NOT NULL,
    payload             TEXT    NOT NULL,
    timestamp           INTEGER NOT NULL
  );

  CREATE TABLE IF NOT EXISTS audit_logs (
    id                  TEXT    PRIMARY KEY,
    action              TEXT    NOT NULL,
    details             TEXT    NOT NULL,
    timestamp           INTEGER NOT NULL
  );
`);

// Populate default policies if missing
try {
  db.exec(`
    INSERT OR IGNORE INTO policies (key, value) VALUES ('ttl_seconds', '86400');
    INSERT OR IGNORE INTO policies (key, value) VALUES ('replay_mode', 'deterministic');
    INSERT OR IGNORE INTO policies (key, value) VALUES ('encryption_enabled', 'true');
  `);
} catch {
  // Ignore
}

// Populate default simulation configuration if missing
db.exec(`
  INSERT OR IGNORE INTO simulations (id, offline_mode, rate_limit_429, server_error_500, artificial_latency_ms)
  VALUES ('default', 0, 0, 0, 0);
`);

logger.info(`Database initialized and ready at ${config.dbPath}`);

// ---------------------------------------------------------------------------
// Row ↔ Model Mapping
// ---------------------------------------------------------------------------

function rowToRecordedCall(row: CallRow): RecordedCall {
  return {
    id: row.id,
    sessionId: row.session_id,
    sequence: row.sequence,
    url: row.url,
    method: row.method as RecordedCall["method"],
    requestBody: row.request_body,
    responseBody: decrypt(row.response_body),
    statusCode: row.status_code,
    responseHeaders: JSON.parse(row.response_headers) as Record<string, string>,
    latencyMs: row.latency_ms,
    estimatedCost: row.estimated_cost,
    timestamp: row.timestamp,
    promptTokens: row.prompt_tokens ?? 0,
    completionTokens: row.completion_tokens ?? 0,
    responseSize: row.response_size ?? 0,
    isSafe: row.is_safe === 1,
    normalizedUrl: row.normalized_url ?? null,
    normalizedBody: row.normalized_body ?? null,
    workflowId: row.workflow_id ?? null,
    stepNumber: row.step_number ?? 0,
    ttlSeconds: row.ttl_seconds ?? null,
    expirationTimestamp: row.expiration_timestamp ?? null,
  };
}

// ---------------------------------------------------------------------------
// Cost Estimator
// ---------------------------------------------------------------------------

export function estimateCost(url: string, body: string | null): number {
  if (url.includes("stripe.com")) return 0.0;
  if (url.includes("twilio.com")) return 0.0075;
  if (url.includes("sendgrid.com")) return 0.0006;
  if (
    url.includes("anthropic.com") ||
    url.includes("openai.com") ||
    url.includes("generativelanguage.googleapis.com")
  ) {
    const tokens = (body?.length ?? 0) / config.charsPerToken;
    return (tokens / 1000) * config.llmCostPer1kTokens;
  }
  return 0;
}

// ---------------------------------------------------------------------------
// Prepared Statements
// ---------------------------------------------------------------------------

const insertCallStmt: StatementSync = db.prepare(`
  INSERT INTO calls (
    id, session_id, sequence, url, method,
    request_body, response_body, status_code,
    response_headers, latency_ms, estimated_cost, timestamp,
    prompt_tokens, completion_tokens, response_size, is_safe,
    normalized_url, normalized_body, workflow_id, step_number,
    ttl_seconds, expiration_timestamp
  )
  VALUES (
    ?, ?,
    (SELECT COALESCE(MAX(sequence) + 1, 0) FROM calls WHERE session_id = ?),
    ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?
  )
`);

const selectByIdStmt: StatementSync = db.prepare(
  "SELECT * FROM calls WHERE id = ?"
);

const selectExactMatchStmt: StatementSync = db.prepare(`
  SELECT * FROM calls
  WHERE url = ? AND method = ? AND (request_body = ? OR (request_body IS NULL AND ? IS NULL))
  ORDER BY timestamp DESC
  LIMIT 1
`);

const selectCandidatesStmt: StatementSync = db.prepare(`
  SELECT * FROM calls
  WHERE url = ? AND method = ?
  ORDER BY timestamp DESC
  LIMIT 50
`);

const selectSessionAggregatesStmt: StatementSync = db.prepare(`
  SELECT
    session_id                AS id,
    COUNT(*)                  AS callCount,
    COALESCE(SUM(estimated_cost), 0) AS totalCost,
    COALESCE(SUM(latency_ms), 0)     AS totalLatencyMs,
    MIN(timestamp)            AS startedAt,
    MAX(timestamp)            AS lastCallAt
  FROM calls
  GROUP BY session_id
  ORDER BY lastCallAt DESC
`);

const selectCallsBySessionStmt: StatementSync = db.prepare(`
  SELECT * FROM calls
  WHERE session_id = ?
  ORDER BY sequence ASC
  LIMIT ? OFFSET ?
`);

const deleteBySessionStmt: StatementSync = db.prepare(
  "DELETE FROM calls WHERE session_id = ?"
);

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

export async function recordCall(input: CallInput): Promise<RecordedCall> {
  const id = randomUUID();
  const estimatedCost = estimateCost(input.url, input.requestBody);
  const responseHeadersJson = JSON.stringify(input.responseHeaders);

  // Redact credentials and encrypt the response body
  const scrubbedRequest = redactSensitiveData(input.requestBody);
  const scrubbedResponse = redactSensitiveData(input.responseBody) || "";
  const encryptedResponse = encrypt(scrubbedResponse);

  insertCallStmt.run(
    id,
    input.sessionId,
    input.sessionId,
    input.url,
    input.method,
    scrubbedRequest,
    encryptedResponse,
    input.statusCode,
    responseHeadersJson,
    input.latencyMs,
    estimatedCost,
    input.timestamp,
    input.promptTokens,
    input.completionTokens,
    input.responseSize,
    input.isSafe ? 1 : 0,
    input.normalizedUrl || null,
    input.normalizedBody || null,
    input.workflowId || null,
    input.stepNumber ?? 0,
    input.ttlSeconds || null,
    input.expirationTimestamp || null
  );

  const row = selectByIdStmt.get(id) as unknown as CallRow;
  return rowToRecordedCall(row);
}

export async function findExactMatch(
  url: string,
  method: string,
  body: string | null
): Promise<RecordedCall | null> {
  const row = selectExactMatchStmt.get(url, method, body, body) as unknown as
    | CallRow
    | undefined;
  return row ? rowToRecordedCall(row) : null;
}

export async function findCandidates(
  url: string,
  method: string
): Promise<RecordedCall[]> {
  const rows = selectCandidatesStmt.all(url, method) as unknown as CallRow[];
  return rows.map(rowToRecordedCall);
}

export async function getSessions(): Promise<Session[]> {
  const rows = selectSessionAggregatesStmt.all() as unknown as Array<{
    id: string;
    callCount: number;
    totalCost: number;
    totalLatencyMs: number;
    startedAt: number;
    lastCallAt: number;
  }>;

  return rows.map((r) => ({
    id: r.id,
    callCount: r.callCount,
    totalCost: r.totalCost,
    totalLatencyMs: r.totalLatencyMs,
    startedAt: r.startedAt,
    lastCallAt: r.lastCallAt,
  }));
}

export async function getCalls(
  sessionId: string,
  limit = 50,
  offset = 0
): Promise<RecordedCall[]> {
  const rows = selectCallsBySessionStmt.all(sessionId, limit, offset) as unknown as CallRow[];
  return rows.map(rowToRecordedCall);
}

export async function clearSession(sessionId: string): Promise<void> {
  const result = deleteBySessionStmt.run(sessionId);
  logger.info(`Cleared session ${sessionId}`, { deletedRows: result.changes });
}

// ---------------------------------------------------------------------------
// Simulation Configuration API
// ---------------------------------------------------------------------------

export async function getSimulationSettings(): Promise<SimulationSettings> {
  const row = db.prepare("SELECT * FROM simulations WHERE id = 'default'").get() as any;
  if (!row) {
    return { offlineMode: false, rateLimit429: false, serverError500: false, artificialLatencyMs: 0 };
  }
  return {
    offlineMode: row.offline_mode === 1,
    rateLimit429: row.rate_limit_429 === 1,
    serverError500: row.server_error_500 === 1,
    artificialLatencyMs: row.artificial_latency_ms,
  };
}

export async function updateSimulationSettings(
  settings: Partial<SimulationSettings>
): Promise<SimulationSettings> {
  const current = await getSimulationSettings();
  const next = { ...current, ...settings };

  db.prepare(`
    UPDATE simulations
    SET offline_mode = ?, rate_limit_429 = ?, server_error_500 = ?, artificial_latency_ms = ?
    WHERE id = 'default'
  `).run(
    next.offlineMode ? 1 : 0,
    next.rateLimit429 ? 1 : 0,
    next.serverError500 ? 1 : 0,
    next.artificialLatencyMs
  );

  return next;
}

// ---------------------------------------------------------------------------
// Mock Packs Import / Export API
// ---------------------------------------------------------------------------

export async function exportMockPack(sessionId: string): Promise<string> {
  const calls = await getCalls(sessionId, 5000, 0);
  
  let learningRates: any[] = [];
  try {
    learningRates = db.prepare("SELECT * FROM learning_rates").all();
  } catch {}

  let policies: any[] = [];
  try {
    policies = db.prepare("SELECT * FROM policies").all();
  } catch {}

  const envelope = {
    version: "2.0",
    sessionId,
    exportedAt: Date.now(),
    policies,
    learningRates,
    calls
  };

  return JSON.stringify(envelope, null, 2);
}

export async function importMockPack(jsonString: string): Promise<void> {
  const parsed = JSON.parse(jsonString);
  let calls: RecordedCall[] = [];

  if (parsed && typeof parsed === "object" && "version" in parsed && parsed.version === "2.0") {
    calls = parsed.calls || [];
    
    if (Array.isArray(parsed.policies)) {
      for (const p of parsed.policies) {
        try {
          db.prepare("INSERT OR REPLACE INTO policies (key, value) VALUES (?, ?)").run(p.key, p.value);
        } catch {}
      }
    }

    if (Array.isArray(parsed.learningRates)) {
      for (const lr of parsed.learningRates) {
        try {
          db.prepare(`
            INSERT OR REPLACE INTO learning_rates (endpoint, threshold, positive_feedback, negative_feedback)
            VALUES (?, ?, ?, ?)
          `).run(lr.endpoint, lr.threshold, lr.positive_feedback, lr.negative_feedback);
        } catch {}
      }
    }
  } else if (Array.isArray(parsed)) {
    calls = parsed;
  }

  for (const call of calls) {
    const normUrl = call.normalizedUrl || normalizeUrl(call.url);
    const normBody = call.normalizedBody || normalizeBody(call.requestBody);

    db.prepare(`
      INSERT OR REPLACE INTO calls (
        id, session_id, sequence, url, method, request_body, response_body, status_code, response_headers, latency_ms, estimated_cost, timestamp, prompt_tokens, completion_tokens, response_size, is_safe,
        normalized_url, normalized_body, workflow_id, step_number, ttl_seconds, expiration_timestamp
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      call.id,
      call.sessionId,
      call.sequence,
      call.url,
      call.method,
      call.requestBody,
      call.responseBody,
      call.statusCode,
      JSON.stringify(call.responseHeaders),
      call.latencyMs,
      call.estimatedCost,
      call.timestamp,
      call.promptTokens,
      call.completionTokens,
      call.responseSize,
      call.isSafe ? 1 : 0,
      normUrl || null,
      normBody || null,
      call.workflowId || null,
      call.stepNumber ?? 0,
      call.ttlSeconds || null,
      call.expirationTimestamp || null
    );
  }
}

export function getThresholdForEndpoint(endpoint: string): number {
  try {
    const row = db.prepare("SELECT threshold FROM learning_rates WHERE endpoint = ?").get(endpoint) as any;
    return row ? row.threshold : config.structuralSimilarityThreshold;
  } catch {
    return config.structuralSimilarityThreshold;
  }
}

export function updateThresholdForEndpoint(
  endpoint: string,
  threshold: number,
  pos: number,
  neg: number
): void {
  try {
    db.prepare(`
      INSERT INTO learning_rates (endpoint, threshold, positive_feedback, negative_feedback)
      VALUES (?, ?, ?, ?)
      ON CONFLICT(endpoint) DO UPDATE SET
        threshold = excluded.threshold,
        positive_feedback = excluded.positive_feedback,
        negative_feedback = excluded.negative_feedback
    `).run(endpoint, threshold, pos, neg);
  } catch (err) {
    logger.error("Failed to update threshold", err);
  }
}

export function getPolicy(key: string, defaultValue: string): string {
  try {
    const row = db.prepare("SELECT value FROM policies WHERE key = ?").get(key) as any;
    return row ? row.value : defaultValue;
  } catch {
    return defaultValue;
  }
}

export function setPolicy(key: string, value: string): void {
  try {
    db.prepare("INSERT OR REPLACE INTO policies (key, value) VALUES (?, ?)").run(key, value);
  } catch (err) {
    logger.error("Failed to update policy", err);
  }
}

export function updateProviderStats(
  provider: string,
  success: boolean,
  latencyMs: number,
  cost: number,
  tokens: number,
  isDrift: boolean
): void {
  try {
    db.prepare(`
      INSERT INTO provider_health (provider, success_count, failure_count, total_latency_ms, saved_cost, saved_tokens, drift_count)
      VALUES (?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(provider) DO UPDATE SET
        success_count = success_count + ?,
        failure_count = failure_count + ?,
        total_latency_ms = total_latency_ms + ?,
        saved_cost = saved_cost + ?,
        saved_tokens = saved_tokens + ?,
        drift_count = drift_count + ?
    `).run(
      provider,
      success ? 1 : 0,
      success ? 0 : 1,
      latencyMs,
      cost,
      tokens,
      isDrift ? 1 : 0,
      success ? 1 : 0,
      success ? 0 : 1,
      latencyMs,
      cost,
      tokens,
      isDrift ? 1 : 0
    );
  } catch (err) {
    logger.error("Failed to update provider stats", err);
  }
}

export function getAllProviderStats(): any[] {
  try {
    return db.prepare("SELECT * FROM provider_health").all();
  } catch {
    return [];
  }
}

export function logWorkflowStep(
  workflowId: string,
  agentName: string,
  sessionId: string,
  stepNumber: number,
  url: string,
  method: string,
  requestBody: string | null,
  matchId: string | null
): void {
  try {
    db.prepare(`
      INSERT OR REPLACE INTO workflow_steps (id, workflow_id, agent_name, session_id, step_number, url, method, request_body, match_id, timestamp)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      randomUUID(),
      workflowId,
      agentName,
      sessionId,
      stepNumber,
      url,
      method,
      requestBody,
      matchId,
      Date.now()
    );
  } catch (err) {
    logger.error("Failed to log workflow step", err);
  }
}

export function getWorkflowSteps(workflowId: string): any[] {
  try {
    return db.prepare("SELECT * FROM workflow_steps WHERE workflow_id = ? ORDER BY step_number ASC").all(workflowId);
  } catch {
    return [];
  }
}

export function recordInboundWebhook(
  provider: string,
  headers: Record<string, string>,
  payload: string
): string {
  const id = randomUUID();
  try {
    db.prepare(`
      INSERT INTO recorded_webhooks (id, provider, headers, payload, timestamp)
      VALUES (?, ?, ?, ?, ?)
    `).run(id, provider, JSON.stringify(headers), payload, Date.now());
  } catch (err) {
    logger.error("Failed to record webhook", err);
  }
  return id;
}

export function getRecordedWebhooks(): any[] {
  try {
    return db.prepare("SELECT * FROM recorded_webhooks ORDER BY timestamp DESC").all();
  } catch {
    return [];
  }
}

export function logAudit(action: string, details: string): void {
  try {
    db.prepare(`
      INSERT INTO audit_logs (id, action, details, timestamp)
      VALUES (?, ?, ?, ?)
    `).run(randomUUID(), action, details, Date.now());
  } catch (err) {
    logger.error("Failed to log audit", err);
  }
}

export function getAuditLogs(): any[] {
  try {
    return db.prepare("SELECT * FROM audit_logs ORDER BY timestamp DESC LIMIT 100").all();
  } catch {
    return [];
  }
}

export { db };
