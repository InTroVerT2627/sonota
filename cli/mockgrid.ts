#!/usr/bin/env node
/**
 * cli/mockgrid.ts
 *
 * Mock-Grid CLI — the developer-facing entrypoint.
 *
 * Usage:
 *   mockgrid record <script.ts>   — runs script against real APIs, recording all outbound calls.
 *   mockgrid replay <script.ts>   — runs same script against mock store, bypassing network.
 *   mockgrid status               — shows recorded session statistics.
 *   mockgrid clear [sessionId]    — wipes session database.
 *   mockgrid export <session> <f> — exports a recorded session to a JSON mock pack.
 *   mockgrid import <file.json>   — imports a JSON mock pack.
 */

import { resolve, isAbsolute } from "node:path";
import { existsSync, writeFileSync, readFileSync } from "node:fs";
import { randomUUID } from "node:crypto";
import { pathToFileURL } from "node:url";
import "dotenv/config";

import { initProxy, getProxyState } from "../interceptor/proxy";
import { enableHttpBridge } from "../interceptor/events";
import {
  getSessions,
  clearSession,
  exportMockPack,
  importMockPack,
} from "../interceptor/store";
import { config } from "../shared/config";
import { createLogger } from "../shared/logger";

const logger = createLogger("cli");

// ─── Arg parsing ─────────────────────────────────────────────────────────────

const [, , command, ...rest] = process.argv;

// ─── Helpers ─────────────────────────────────────────────────────────────────

function resolveScript(scriptArg: string | undefined): string {
  if (!scriptArg) {
    console.error("❌  Missing script argument.\n    Usage: mockgrid record|replay <script.ts>");
    process.exit(1);
  }
  const abs = isAbsolute(scriptArg) ? scriptArg : resolve(process.cwd(), scriptArg);
  if (!existsSync(abs)) {
    console.error(`❌  Script not found: ${abs}`);
    process.exit(1);
  }
  return abs;
}

function printBanner(mode: "record" | "replay", sessionId: string, scriptPath: string) {
  const modeLabel = mode === "record"
    ? "\x1b[33m● RECORD\x1b[0m"
    : "\x1b[36m● REPLAY\x1b[0m";

  console.log(`
  ┌──────────────────────────────────────────┐
  │  ⚡  Mock-Grid                            │
  │  ${modeLabel}                              │
  │  Session: ${sessionId.slice(0, 8)}…        │
  │  Script:  ${scriptPath.split(/[/\\]/).pop() ?? scriptPath}
  │  DB:      ${config.dbPath}
  │  Dashboard: http://localhost:${config.dashboardPort}  │
  └──────────────────────────────────────────┘
`);
}

// ─── Commands ────────────────────────────────────────────────────────────────

async function runRecord(args: string[]) {
  const scriptPath = resolveScript(args[0]);
  const sessionId  = args[1] ?? randomUUID();

  process.env.MOCKGRID_MODE = "record";
  initProxy({ mode: "record", sessionId });
  enableHttpBridge(`http://localhost:${config.dashboardPort}`);

  printBanner("record", sessionId, scriptPath);
  logger.info(`Recording session ${sessionId}`);

  try {
    await import(pathToFileURL(scriptPath).href);
  } catch (err) {
    logger.error("Agent script threw an error", err);
    process.exitCode = 1;
  } finally {
    const state = getProxyState();
    logger.info(`Recording complete — session: ${state.sessionId}`);
    console.log(`\n  ✅ Session recorded: ${state.sessionId}`);
    console.log(`     Run again with: mockgrid replay ${args[0] ?? "<script>"}\n`);
  }
}

async function runReplay(args: string[]) {
  const scriptPath = resolveScript(args[0]);
  const sessionId  = args[1] ?? randomUUID();

  process.env.MOCKGRID_MODE = "replay";
  initProxy({ mode: "replay", sessionId });
  enableHttpBridge(`http://localhost:${config.dashboardPort}`);

  printBanner("replay", sessionId, scriptPath);
  logger.info(`Replaying against mock store (session: ${sessionId})`);

  try {
    await import(pathToFileURL(scriptPath).href);
    console.log("\n  ✅ Replay complete — zero real network calls made\n");
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    if (msg.includes("Mock-Grid")) {
      console.error(`\n  ⚠️  Mock miss: ${msg}\n`);
      console.error(`     Run "mockgrid record ${args[0] ?? "<script>"}" first.\n`);
    } else {
      logger.error("Agent script threw an error", err);
    }
    process.exitCode = 1;
  }
}

async function runStatus() {
  const sessions = await getSessions();

  if (sessions.length === 0) {
    console.log("\n  No sessions recorded yet.\n");
    return;
  }

  console.log(`\n  Mock-Grid — ${sessions.length} session(s)\n`);
  console.log("  ID                                   Calls  Cost       Last call");
  console.log("  " + "─".repeat(72));

  for (const s of sessions) {
    const id   = s.id.slice(0, 36);
    const cost = `$${s.totalCost.toFixed(4)}`.padStart(10);
    const last = new Date(s.lastCallAt).toLocaleString();
    console.log(`  ${id}  ${String(s.callCount).padStart(5)}  ${cost}  ${last}`);
  }

  const total = sessions.reduce((acc, s) => acc + s.totalCost, 0);
  console.log("  " + "─".repeat(72));
  console.log(`  Total recorded cost: $${total.toFixed(4)}\n`);
}

async function runClear(args: string[]) {
  const sessionId = args[0];
  if (sessionId) {
    await clearSession(sessionId);
    console.log(`  ✅ Cleared session: ${sessionId}\n`);
  } else {
    const sessions = await getSessions();
    for (const s of sessions) {
      await clearSession(s.id);
    }
    console.log(`  ✅ Cleared ${sessions.length} session(s)\n`);
  }
}

async function runExport(args: string[]) {
  const sessionId = args[0];
  const outputPath = args[1];
  if (!sessionId || !outputPath) {
    console.error("❌  Usage: mockgrid export <sessionId> <outputPath.json>");
    process.exit(1);
  }
  try {
    const data = await exportMockPack(sessionId);
    writeFileSync(outputPath, data, "utf8");
    console.log(`  ✅ Exported session ${sessionId} successfully to ${outputPath}\n`);
  } catch (err) {
    logger.error("Failed to export mock pack", err);
    process.exit(1);
  }
}

async function runImport(args: string[]) {
  const inputPath = args[0];
  if (!inputPath) {
    console.error("❌  Usage: mockgrid import <inputPath.json>");
    process.exit(1);
  }
  try {
    const data = readFileSync(inputPath, "utf8");
    await importMockPack(data);
    console.log(`  ✅ Imported mock pack from ${inputPath} successfully\n`);
  } catch (err) {
    logger.error("Failed to import mock pack", err);
    process.exit(1);
  }
}

function printHelp() {
  console.log(`
  Mock-Grid — Local API testing sandbox for multi-agent LLM workflows

  Usage:
    mockgrid record <script.ts> [sessionId]
      Run agent script against real APIs, recording all outbound calls.

    mockgrid replay <script.ts> [sessionId]
      Run agent script against the mock store — zero real network calls.

    mockgrid status
      Show recorded session statistics.

    mockgrid clear [sessionId]
      Wipe a specific session, or all sessions if no ID given.

    mockgrid export <sessionId> <outputPath.json>
      Export a recorded session to a JSON mock pack file.

    mockgrid import <inputPath.json>
      Import a JSON mock pack file into the local SQLite store.

    mockgrid help
      Show this help message.

  Environment variables (see .env.example for full list):
    MOCKGRID_MODE       Starting mode (record|replay)
    MOCKGRID_LOG_LEVEL  Verbosity (debug|info|warn|error|silent)
    MOCKGRID_DATA_DIR   Directory for sessions.db
`);
}

// ─── Dispatch ─────────────────────────────────────────────────────────────────

switch (command) {
  case "record":  await runRecord(rest);  break;
  case "replay":  await runReplay(rest);  break;
  case "status":  await runStatus();      break;
  case "clear":   await runClear(rest);   break;
  case "export":  await runExport(rest);  break;
  case "import":  await runImport(rest);  break;
  case "help":
  case "--help":
  case "-h":      printHelp();            break;
  default:
    console.error(`❌  Unknown command: "${command ?? ""}"`);
    printHelp();
    process.exit(1);
}
