/**
 * shared/logger.ts
 *
 * Lightweight structured logger for Mock-Grid.
 * Uses chalk for coloured terminal output.
 * Respects MOCKGRID_LOG_LEVEL from config.
 *
 * Design: factory function createLogger(namespace) so each module
 * gets its own prefixed logger without global state.
 */

import chalk from "chalk";
import { config } from "./config";

// ---------------------------------------------------------------------------
// Log level hierarchy
// ---------------------------------------------------------------------------

const LEVELS = {
  debug: 0,
  info: 1,
  warn: 2,
  error: 3,
  silent: 4,
} as const;

type LogLevel = keyof typeof LEVELS;

// ---------------------------------------------------------------------------
// Log entry shape (also useful for future structured log sinks)
// ---------------------------------------------------------------------------

interface LogEntry {
  level: LogLevel;
  namespace: string;
  message: string;
  data?: unknown;
  timestamp: Date;
}

// ---------------------------------------------------------------------------
// Internal formatter
// ---------------------------------------------------------------------------

const PREFIX_BY_LEVEL: Record<LogLevel, string> = {
  debug: chalk.gray("[DEBUG]"),
  info: chalk.cyan("[INFO ]"),
  warn: chalk.yellow("[WARN ]"),
  error: chalk.red("[ERROR]"),
  silent: "",
};

const NAMESPACE_COLOR = chalk.magenta;
const DIM = chalk.dim;

function format(entry: LogEntry): string {
  const ts = DIM(entry.timestamp.toISOString());
  const prefix = PREFIX_BY_LEVEL[entry.level];
  const ns = NAMESPACE_COLOR(`[${entry.namespace}]`);
  const msg = entry.message;

  let line = `${ts} ${prefix} ${ns} ${msg}`;

  if (entry.data !== undefined) {
    const serialised =
      typeof entry.data === "string"
        ? entry.data
        : JSON.stringify(entry.data, null, 2);
    line += `\n${DIM(serialised)}`;
  }

  return line;
}

// ---------------------------------------------------------------------------
// Logger factory
// ---------------------------------------------------------------------------

export interface Logger {
  debug(message: string, data?: unknown): void;
  info(message: string, data?: unknown): void;
  warn(message: string, data?: unknown): void;
  error(message: string, data?: unknown): void;
  /** Create a child logger with an extended namespace */
  child(subNamespace: string): Logger;
}

export function createLogger(namespace: string): Logger {
  function log(level: LogLevel, message: string, data?: unknown): void {
    const configLevel = config.logLevel as LogLevel;
    if (LEVELS[level] < LEVELS[configLevel]) return;

    const entry: LogEntry = {
      level,
      namespace,
      message,
      data,
      timestamp: new Date(),
    };

    const formatted = format(entry);

    if (level === "error" || level === "warn") {
      process.stderr.write(formatted + "\n");
    } else {
      process.stdout.write(formatted + "\n");
    }
  }

  return {
    debug: (message, data) => log("debug", message, data),
    info: (message, data) => log("info", message, data),
    warn: (message, data) => log("warn", message, data),
    error: (message, data) => log("error", message, data),
    child: (subNamespace) => createLogger(`${namespace}:${subNamespace}`),
  };
}

// ---------------------------------------------------------------------------
// Root logger for one-off use (avoid in library code)
// ---------------------------------------------------------------------------

export const rootLogger = createLogger("mock-grid");
