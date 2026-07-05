/**
 * interceptor/security.ts
 *
 * Security and Cryptography module for Mock-Grid V2.0.
 * Implements AES-256-GCM encryption for stored response payloads containing sensitive metrics,
 * and recursively scrubs/redacts passwords, card details, and Bearer tokens before database writes.
 */

import { createCipheriv, createDecipheriv, randomBytes, scryptSync } from "node:crypto";
import { createLogger } from "../shared/logger";

const logger = createLogger("security");

// Derive encryption key from environment variable, falling back to a default token for local development
const ENCRYPTION_SALT = "mockgrid-salt-v2";
const ENCRYPTION_KEY_RAW = process.env.MOCKGRID_ENCRYPTION_KEY || "mockgrid-default-secure-passphrase";
const ENCRYPTION_KEY = scryptSync(ENCRYPTION_KEY_RAW, ENCRYPTION_SALT, 32); // 256 bits

// Regex matching credit cards (allowing optional spaces or hyphens)
const CREDIT_CARD_REGEX = /\b(?:\d[ -]*?){13,19}\b/g;

/**
 * Encrypts a plain text string using AES-256-GCM.
 * Output format: iv_hex:auth_tag_hex:encrypted_hex
 */
export function encrypt(text: string): string {
  try {
    const iv = randomBytes(12); // 96 bits for GCM
    const cipher = createCipheriv("aes-256-gcm", ENCRYPTION_KEY, iv);
    
    let encrypted = cipher.update(text, "utf8", "hex");
    encrypted += cipher.final("hex");
    
    const tag = cipher.getAuthTag().toString("hex");
    return `${iv.toString("hex")}:${tag}:${encrypted}`;
  } catch (err) {
    logger.error("Encryption failed", err);
    return text; // Fallback to raw on failure to prevent data loss
  }
}

/**
 * Decrypts a payload encrypted by the encrypt function.
 */
export function decrypt(encryptedPayload: string): string {
  try {
    const parts = encryptedPayload.split(":");
    if (parts.length !== 3) {
      return encryptedPayload; // Not encrypted
    }
    
    const iv = Buffer.from(parts[0] as string, "hex");
    const tag = Buffer.from(parts[1] as string, "hex");
    const encryptedText = parts[2] as string;
    
    const decipher = createDecipheriv("aes-256-gcm", ENCRYPTION_KEY, iv);
    decipher.setAuthTag(tag);
    
    let decrypted: string = decipher.update(encryptedText, "hex", "utf8");
    decrypted += decipher.final("utf8");
    return decrypted;
  } catch {
    return encryptedPayload; // Fallback to raw if decryption fails (e.g. key changed or legacy unencrypted)
  }
}

/**
 * Scrubs credit cards and sensitive authorization values from text.
 */
export function scrubRawText(text: string): string {
  let cleaned = text;
  
  // 1. Redact credit card numbers
  cleaned = cleaned.replace(CREDIT_CARD_REGEX, "[REDACTED_CARD]");
  
  // 2. Redact authorization Bearer structure
  cleaned = cleaned.replace(/(Bearer\s+)[a-zA-Z0-9\-_.]+/gi, "$1[REDACTED_TOKEN]");
  
  return cleaned;
}

/**
 * Recursively redacts passwords, tokens, and credit cards from JSON payloads.
 */
function scrubJsonNode(obj: any): any {
  if (obj === null || obj === undefined) return obj;
  
  if (Array.isArray(obj)) {
    return obj.map(scrubJsonNode);
  }
  
  if (typeof obj === "object") {
    const next: Record<string, any> = {};
    for (const key of Object.keys(obj)) {
      const lowerKey = key.toLowerCase();
      if (
        (typeof obj[key] !== "object" || obj[key] === null) &&
        (lowerKey.includes("password") ||
         lowerKey.includes("cvc") ||
         lowerKey.includes("cvv") ||
         lowerKey.includes("card") ||
         lowerKey.includes("number") ||
         lowerKey.includes("secret") ||
         lowerKey.includes("api_key") ||
         lowerKey.includes("token"))
      ) {
        next[key] = "[REDACTED_SENSITIVE]";
      } else {
        next[key] = scrubJsonNode(obj[key]);
      }
    }
    return next;
  }
  
  if (typeof obj === "string") {
    return scrubRawText(obj);
  }
  
  return obj;
}

/**
 * Main scrubbing API for request/response payloads before database logs.
 */
export function redactSensitiveData(body: string | null): string | null {
  if (!body) return null;
  
  // 1. Check if JSON
  try {
    const parsed = JSON.parse(body);
    const scrubbed = scrubJsonNode(parsed);
    return JSON.stringify(scrubbed);
  } catch {
    // Treat as raw text
  }
  
  // 2. Check form url encoded
  if (body.includes("=") && !body.startsWith("{")) {
    try {
      const params = new URLSearchParams(body);
      const keys = Array.from(params.keys());
      for (const key of keys) {
        const lowerKey = key.toLowerCase();
        const val = params.get(key) || "";
        if (
          lowerKey.includes("password") ||
          lowerKey.includes("cvc") ||
          lowerKey.includes("cvv") ||
          lowerKey.includes("card") ||
          lowerKey.includes("token") ||
          lowerKey.includes("key")
        ) {
          params.set(key, "[REDACTED_SENSITIVE]");
        } else {
          params.set(key, scrubRawText(val));
        }
      }
      return params.toString();
    } catch {
      // Ignore
    }
  }
  
  return scrubRawText(body);
}
