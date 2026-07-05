/**
 * dashboard/app/api/mode/route.ts
 *
 * Mode toggle API — called by the dashboard's toggle button.
 *
 * GET  /api/mode  → returns current mode
 * POST /api/mode  → changes mode and broadcasts mode_change event
 *
 * In two-process mode, this only changes the dashboard's own event state.
 * The CLI process manages the interceptor's mode independently.
 * A future enhancement could POST back to the CLI's control socket.
 */

import { broadcastEvent, getBufferedEvents } from "@interceptor/events";
import type { InterceptorMode, MockGridEvent } from "@shared/types";
import type { NextRequest } from "next/server";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

// Track the currently active mode (in this server process)
let currentMode: InterceptorMode = "record";

export function GET(): Response {
  // Derive current mode from the most recent mode_change event in the buffer
  const buffered = getBufferedEvents();
  const lastModeChange = [...buffered]
    .reverse()
    .find((e): e is MockGridEvent & { type: "mode_change" } => e.type === "mode_change");

  if (lastModeChange) {
    currentMode = lastModeChange.mode;
  }

  return Response.json({ mode: currentMode });
}

export async function POST(request: NextRequest): Promise<Response> {
  let body: { mode?: unknown };
  try {
    body = (await request.json()) as { mode?: unknown };
  } catch {
    return Response.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const mode = body.mode;
  if (mode !== "record" && mode !== "replay") {
    return Response.json(
      { error: 'mode must be "record" or "replay"' },
      { status: 400 }
    );
  }

  currentMode = mode;
  broadcastEvent({ type: "mode_change", mode });

  return Response.json({ mode: currentMode });
}
