/**
 * dashboard/app/api/policies/route.ts
 *
 * REST API to view and update Enterprise Caching and Security Policies in V2.0.
 */

import { getPolicy, setPolicy } from "@interceptor/store";
import { NextRequest } from "next/server";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(): Promise<Response> {
  try {
    const ttl = getPolicy("ttl_seconds", "86400");
    const replayMode = getPolicy("replay_mode", "deterministic");
    const encryption = getPolicy("encryption_enabled", "true");

    return Response.json({
      ttlSeconds: parseInt(ttl, 10),
      replayMode,
      encryptionEnabled: encryption === "true"
    });
  } catch (err) {
    return Response.json({ error: String(err) }, { status: 500 });
  }
}

export async function POST(request: NextRequest): Promise<Response> {
  try {
    const body = (await request.json()) as { ttlSeconds?: number; replayMode?: string; encryptionEnabled?: boolean };
    
    if (body.ttlSeconds !== undefined) {
      setPolicy("ttl_seconds", String(body.ttlSeconds));
    }
    if (body.replayMode !== undefined) {
      setPolicy("replay_mode", body.replayMode);
    }
    if (body.encryptionEnabled !== undefined) {
      setPolicy("encryption_enabled", String(body.encryptionEnabled));
    }

    return Response.json({ ok: true, message: "Policies successfully updated." });
  } catch (err) {
    return Response.json({ error: String(err) }, { status: 500 });
  }
}
