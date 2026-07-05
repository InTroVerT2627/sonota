/**
 * dashboard/app/api/events/route.ts
 *
 * Cross-process event bridge receiver.
 *
 * When the interceptor runs as a separate CLI process (the common case),
 * it cannot share in-memory state with the Next.js server. Instead, it
 * POSTs each event here via the HTTP bridge enabled with enableHttpBridge().
 *
 * This route validates the event payload and re-broadcasts it through the
 * local events module, which pushes it to all connected SSE clients.
 *
 * The X-MockGrid-Bridge header on incoming requests prevents the local
 * events module from trying to forward them back (it only forwards when
 * enableHttpBridge() was called, which the dashboard never does).
 */

import { broadcastEvent } from "@interceptor/events";
import type { MockGridEvent } from "@shared/types";
import type { NextRequest } from "next/server";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function POST(request: NextRequest): Promise<Response> {
  // Only accept requests that identify themselves as bridge traffic
  const bridgeHeader = request.headers.get("X-MockGrid-Bridge");
  if (bridgeHeader !== "1") {
    return Response.json(
      { error: "Forbidden — internal endpoint" },
      { status: 403 }
    );
  }

  let event: MockGridEvent;
  try {
    event = (await request.json()) as MockGridEvent;
  } catch {
    return Response.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  if (!event.type || !event.timestamp) {
    return Response.json(
      { error: "Missing required fields: type, timestamp" },
      { status: 400 }
    );
  }

  // Re-broadcast to local SSE subscribers (dashboard clients)
  // The timestamp is already set by the CLI process — broadcast it as-is
  broadcastEvent(event);

  return Response.json({ ok: true });
}
