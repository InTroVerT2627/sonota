/**
 * dashboard/app/api/webhooks/route.ts
 *
 * REST API to view recorded inbound webhooks and trigger simulated replays.
 */

import { getRecordedWebhooks } from "@interceptor/store";
import { simulateWebhook } from "@interceptor/webhook_recorder";
import { NextRequest } from "next/server";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(): Promise<Response> {
  try {
    const webhooks = getRecordedWebhooks();
    return Response.json({ webhooks });
  } catch (err) {
    return Response.json({ error: String(err) }, { status: 500 });
  }
}

export async function POST(request: NextRequest): Promise<Response> {
  try {
    const body = (await request.json()) as { webhookId: string; targetAppUrl: string };
    if (!body.webhookId || !body.targetAppUrl) {
      return Response.json({ error: "Missing webhookId or targetAppUrl parameter" }, { status: 400 });
    }

    const result = await simulateWebhook(body.webhookId, body.targetAppUrl);
    return Response.json(result);
  } catch (err) {
    return Response.json({ error: String(err) }, { status: 500 });
  }
}
