/**
 * dashboard/app/api/sessions/route.ts
 *
 * REST endpoint for session list and call data.
 *
 * GET /api/sessions                 → list all sessions with aggregates
 * GET /api/sessions?id=<id>         → paginated calls for a specific session
 * GET /api/sessions?id=<id>&export=true → exports the session as a JSON Mock Pack file
 */

import { getCalls, getSessions, exportMockPack } from "@interceptor/store";
import type { NextRequest } from "next/server";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(request: NextRequest): Promise<Response> {
  const { searchParams } = request.nextUrl;
  const sessionId = searchParams.get("id");
  const limitParam = searchParams.get("limit");
  const offsetParam = searchParams.get("offset");
  const exportParam = searchParams.get("export");

  if (sessionId) {
    if (exportParam === "true") {
      try {
        const pack = await exportMockPack(sessionId);
        return new Response(pack, {
          headers: {
            "Content-Type": "application/json",
            "Content-Disposition": `attachment; filename="mockgrid-session-${sessionId}.json"`,
          },
        });
      } catch (err) {
        return Response.json({ error: String(err) }, { status: 500 });
      }
    }

    const limit = limitParam ? Math.min(parseInt(limitParam, 10), 200) : 50;
    const offset = offsetParam ? parseInt(offsetParam, 10) : 0;
    const calls = await getCalls(sessionId, limit, offset);
    return Response.json({ calls });
  }

  const sessions = await getSessions();
  return Response.json({ sessions });
}
