/**
 * interceptor/drift.ts
 *
 * Drift Detection Engine for Mock-Grid V2.0.
 * Audits incoming live API responses against cached mock targets to detect structural schema drift
 * (missing/extra fields, value type shifts), status code changes, and latency regressions.
 */

import { db } from "./store";
import { randomUUID } from "node:crypto";
import { createLogger } from "../shared/logger";

const logger = createLogger("drift-detector");

export interface SchemaDiff {
  type: "missing_field" | "extra_field" | "type_mismatch" | "status_mismatch" | "latency_regression";
  path?: string;
  expected: string;
  actual: string;
}

export interface DriftReport {
  id: string;
  callId: string;
  diffs: SchemaDiff[];
  latencyDrift: number;
  status: "green" | "yellow" | "red";
  timestamp: number;
}

/**
 * Traverses JSON objects to map key paths and value types.
 * e.g. { a: 1, b: "hi" } => { "a": "number", "b": "string" }
 */
function getJsonSchema(obj: any, prefix = ""): Record<string, string> {
  if (obj === null) return { [prefix]: "null" };
  if (typeof obj !== "object") return { [prefix]: typeof obj };

  let schema: Record<string, string> = {};
  for (const k of Object.keys(obj)) {
    const path = prefix ? `${prefix}.${k}` : k;
    if (obj[k] === null) {
      schema[path] = "null";
    } else if (Array.isArray(obj[k])) {
      schema[path] = "array";
      if (obj[k].length > 0) {
        schema = { ...schema, ...getJsonSchema(obj[k][0], `${path}[]`) };
      }
    } else if (typeof obj[k] === "object") {
      schema[path] = "object";
      schema = { ...schema, ...getJsonSchema(obj[k], path) };
    } else {
      schema[path] = typeof obj[k];
    }
  }
  return schema;
}

/**
 * Audit live API response against database candidate to record drift details.
 */
export async function detectResponseDrift(
  callId: string,
  liveStatusCode: number,
  liveResponseBody: string,
  liveLatencyMs: number
): Promise<DriftReport> {
  const diffs: SchemaDiff[] = [];
  
  // 1. Fetch stored call
  const stored = db.prepare("SELECT * FROM calls WHERE id = ?").get(callId) as any;
  if (!stored) {
    throw new Error(`Call ID ${callId} not found in store for drift audit.`);
  }

  // 2. Status code check
  if (stored.status_code !== liveStatusCode) {
    diffs.push({
      type: "status_mismatch",
      expected: String(stored.status_code),
      actual: String(liveStatusCode)
    });
  }

  // 3. Schema Check
  let storedObj: any;
  let liveObj: any;
  try {
    storedObj = JSON.parse(stored.response_body);
    liveObj = JSON.parse(liveResponseBody);
  } catch {
    // Treat as raw text. Match exact text.
    if (stored.response_body.trim() !== liveResponseBody.trim()) {
      diffs.push({
        type: "type_mismatch",
        path: "body",
        expected: "Raw Text Matches",
        actual: "Raw Text Mismatches"
      });
    }
  }

  if (storedObj && liveObj) {
    const schemaStored = getJsonSchema(storedObj);
    const schemaLive = getJsonSchema(liveObj);
    
    // Check missing fields and type shifts
    for (const path of Object.keys(schemaStored)) {
      if (!(path in schemaLive)) {
        diffs.push({
          type: "missing_field",
          path,
          expected: schemaStored[path] || "",
          actual: "undefined"
        });
      } else if (schemaStored[path] !== schemaLive[path] && schemaStored[path] !== "null" && schemaLive[path] !== "null") {
        diffs.push({
          type: "type_mismatch",
          path,
          expected: schemaStored[path] || "",
          actual: schemaLive[path] || ""
        });
      }
    }

    // Check extra fields
    for (const path of Object.keys(schemaLive)) {
      if (!(path in schemaStored)) {
        diffs.push({
          type: "extra_field",
          path,
          expected: "undefined",
          actual: schemaLive[path] || ""
        });
      }
    }
  }

  // 4. Latency check (Alert if live latency is > 1.5x the stored latency)
  const latencyDrift = liveLatencyMs - stored.latency_ms;
  if (liveLatencyMs > stored.latency_ms * 1.5 && latencyDrift > 200) {
    diffs.push({
      type: "latency_regression",
      expected: `${stored.latency_ms}ms`,
      actual: `${liveLatencyMs}ms`
    });
  }

  // Determine Severity Status
  let status: "green" | "yellow" | "red" = "green";
  if (diffs.some((d) => d.type === "missing_field" || d.type === "type_mismatch" || d.type === "status_mismatch")) {
    status = "red"; // breaking changes
  } else if (diffs.some((d) => d.type === "extra_field" || d.type === "latency_regression")) {
    status = "yellow"; // minor extensions or latency shifts
  }

  const report: DriftReport = {
    id: randomUUID(),
    callId,
    diffs,
    latencyDrift,
    status,
    timestamp: Date.now()
  };

  // Persist report in DB
  try {
    db.prepare(`
      INSERT INTO drift_reports (id, call_id, diffs, latency_drift, status, timestamp)
      VALUES (?, ?, ?, ?, ?, ?)
    `).run(
      report.id,
      report.callId,
      JSON.stringify(report.diffs),
      report.latencyDrift,
      report.status,
      report.timestamp
    );
  } catch (err) {
    logger.error("Failed to store drift report", err);
  }

  return report;
}

/**
 * Returns all drift audit reports.
 */
export function getDriftReports(): any[] {
  try {
    const rows = db.prepare(`
      SELECT d.*, c.url, c.method
      FROM drift_reports d
      JOIN calls c ON d.call_id = c.id
      ORDER BY d.timestamp DESC
    `).all() as any[];
    return rows.map((r) => ({
      id: r.id,
      callId: r.call_id,
      url: r.url,
      method: r.method,
      diffs: JSON.parse(r.diffs),
      latencyDrift: r.latency_drift,
      status: r.status,
      timestamp: r.timestamp
    }));
  } catch {
    return [];
  }
}
