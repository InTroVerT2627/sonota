/**
 * dashboard/app/api/simulation/route.ts
 *
 * API endpoint to get and update failure simulation settings.
 *
 * GET  /api/simulation  -> Returns active simulation status.
 * POST /api/simulation  -> Updates offline mode, 429/500 errors, or artificial delay,
 *                          and broadcasts a simulation_update event to dashboard clients.
 */

import { getSimulationSettings, updateSimulationSettings } from "@interceptor/store";
import { broadcastEvent } from "@interceptor/events";
import type { SimulationSettings } from "@shared/types";
import { NextRequest } from "next/server";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(): Promise<Response> {
  try {
    const settings = await getSimulationSettings();
    return Response.json(settings);
  } catch (err) {
    return Response.json({ error: String(err) }, { status: 500 });
  }
}

export async function POST(request: NextRequest): Promise<Response> {
  try {
    const body = (await request.json()) as Partial<SimulationSettings>;
    const updated = await updateSimulationSettings(body);
    
    // Broadcast the simulation update to all connected dashboard SSE clients
    broadcastEvent({
      type: "simulation_update",
      settings: updated,
    });

    return Response.json(updated);
  } catch (err) {
    return Response.json({ error: String(err) }, { status: 500 });
  }
}
