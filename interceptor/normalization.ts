/**
 * interceptor/normalization.ts
 *
 * Intelligent Request Normalizer Engine.
 * Normalizes request URLs and bodies by identifying and replacing dynamic values
 * (UUIDs, ISO dates, timestamps, session keys, order IDs, Bearer tokens, JWT structures)
 * with a standardized placeholder ("__DYNAMIC__"), allowing stable hashes for matches.
 */



// Regex constants
const UUID_REGEX = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi;
const ISO_DATE_REGEX = /\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:?\d{2})/g;
const JWT_REGEX = /eyJ[a-zA-Z0-9\-_]+\.eyJ[a-zA-Z0-9\-_]+\.[a-zA-Z0-9\-_]+/g; // standard JWT
const TIMESTAMP_MS_REGEX = /\b1[678]\d{11}\b/g; // Unix epoch ms (approx 2020-2030)
const TIMESTAMP_SEC_REGEX = /\b1[678]\d{8}\b/g; // Unix epoch sec

/**
 * Normalizes a raw string by replacing dynamic tokens.
 */
export function normalizeString(val: string): string {
  let cleaned = val;
  cleaned = cleaned.replace(UUID_REGEX, "__UUID__");
  cleaned = cleaned.replace(ISO_DATE_REGEX, "__DATE__");
  cleaned = cleaned.replace(JWT_REGEX, "__JWT__");
  cleaned = cleaned.replace(TIMESTAMP_MS_REGEX, "__TIMESTAMP__");
  cleaned = cleaned.replace(TIMESTAMP_SEC_REGEX, "__TIMESTAMP__");
  return cleaned;
}

/**
 * Normalizes a URL query string by cleaning dynamic value parameters.
 */
export function normalizeUrl(rawUrl: string): string {
  try {
    const parsed = new URL(rawUrl);
    const keys = Array.from(parsed.searchParams.keys());
    
    for (const key of keys) {
      const val = parsed.searchParams.get(key) || "";
      
      // Mask dynamic parameter values
      if (
        /^[0-9]+$/.test(val) || // numeric values
        UUID_REGEX.test(val) ||
        ISO_DATE_REGEX.test(val) ||
        key.toLowerCase().includes("session") ||
        key.toLowerCase().includes("token") ||
        key.toLowerCase().includes("nonce") ||
        key.toLowerCase().includes("sig")
      ) {
        parsed.searchParams.set(key, "__DYNAMIC__");
      } else {
        parsed.searchParams.set(key, normalizeString(val));
      }
    }
    
    return parsed.toString();
  } catch {
    return normalizeString(rawUrl);
  }
}

/**
 * Recursively normalizes object properties (JSON nodes).
 */
export function normalizeJson(obj: any): any {
  if (obj === null || obj === undefined) return obj;

  if (Array.isArray(obj)) {
    return obj.map(normalizeJson);
  }

  if (typeof obj === "object") {
    const next: Record<string, any> = {};
    for (const key of Object.keys(obj)) {
      const lowercaseKey = key.toLowerCase();
      
      // Mask common dynamic keys
      if (
        lowercaseKey.includes("id") ||
        lowercaseKey.includes("session") ||
        lowercaseKey.includes("nonce") ||
        lowercaseKey.includes("token") ||
        lowercaseKey.includes("sig") ||
        lowercaseKey.includes("timestamp") ||
        lowercaseKey.includes("created") ||
        lowercaseKey.includes("amount") ||
        lowercaseKey.includes("payment") ||
        lowercaseKey.includes("order") ||
        lowercaseKey.includes("csrf") ||
        lowercaseKey.includes("bearer") ||
        lowercaseKey.includes("auth")
      ) {
        next[key] = "__DYNAMIC__";
      } else {
        next[key] = normalizeJson(obj[key]);
      }
    }
    return next;
  }

  if (typeof obj === "string") {
    return normalizeString(obj);
  }

  if (typeof obj === "number") {
    // Standardize all numbers to prevent mismatching on slight amount variances
    return 0; 
  }

  return obj;
}

/**
 * Normalizes any request body type (JSON, URLSearchParams, Raw Text).
 */
export function normalizeBody(body: string | null): string | null {
  if (!body) return null;

  // 1. Try JSON
  try {
    const parsed = JSON.parse(body);
    const normalized = normalizeJson(parsed);
    return JSON.stringify(normalized);
  } catch {
    // Not JSON
  }

  // 2. Try URL Form parameters
  if (body.includes("=") && !body.startsWith("{")) {
    try {
      const params = new URLSearchParams(body);
      const keys = Array.from(params.keys());
      for (const key of keys) {
        const val = params.get(key) || "";
        if (/^[0-9]+$/.test(val) || UUID_REGEX.test(val) || key.toLowerCase().includes("id") || key.toLowerCase().includes("token")) {
          params.set(key, "__DYNAMIC__");
        } else {
          params.set(key, normalizeString(val));
        }
      }
      return params.toString();
    } catch {
      // Ignore
    }
  }

  // 3. Fallback to raw string normalization
  return normalizeString(body);
}
