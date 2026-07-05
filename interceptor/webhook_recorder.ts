/**
 * interceptor/webhook_recorder.ts
 *
 * Inbound Webhook Recorder & Replay Engine for Mock-Grid V2.0.
 * Captures incoming webhook events (Stripe, Twilio, Slack, GitHub, Discord)
 * and allows re-triggering (simulating) them for testing.
 */

import { recordInboundWebhook, db } from "./store";
import { createLogger } from "../shared/logger";

const logger = createLogger("webhook-recorder");

/**
 * Captures and records an incoming webhook event.
 */
export function captureWebhook(
  provider: string,
  headers: Record<string, string>,
  payload: string
): string {
  const id = recordInboundWebhook(provider, headers, payload);
  logger.info(`Recorded inbound webhook from ${provider} with ID: ${id}`);
  return id;
}

/**
 * Replays (simulates) a previously recorded webhook by POSTing it to the target application.
 */
export async function simulateWebhook(
  webhookId: string,
  targetAppUrl: string
): Promise<{ success: boolean; statusCode?: number; error?: string }> {
  try {
    const row = db.prepare("SELECT * FROM recorded_webhooks WHERE id = ?").get(webhookId) as any;
    if (!row) {
      return { success: false, error: `Webhook ID ${webhookId} not found in database.` };
    }

    const headers = JSON.parse(row.headers) as Record<string, string>;
    const payload = row.payload;

    logger.info(`Simulating webhook replay for ID ${webhookId} to ${targetAppUrl}`);

    // Forward the captured headers and body to the local app
    const res = await fetch(targetAppUrl, {
      method: "POST",
      headers: {
        ...headers,
        "x-mockgrid-simulated": "true",
        "content-type": headers["content-type"] || "application/json"
      },
      body: payload
    });

    const responseText = await res.text();
    logger.info(`Webhook target app responded with status ${res.status}: ${responseText.slice(0, 100)}`);

    return {
      success: res.status >= 200 && res.status < 300,
      statusCode: res.status
    };
  } catch (err) {
    logger.error("Failed to simulate webhook", err);
    return {
      success: false,
      error: err instanceof Error ? err.message : String(err)
    };
  }
}
