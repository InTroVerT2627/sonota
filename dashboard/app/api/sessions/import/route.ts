/**
 * dashboard/app/api/sessions/import/route.ts
 *
 * REST API to import JSON Mock Packs uploaded through the dashboard UI.
 */

import { importMockPack } from "@interceptor/store";
import { NextRequest } from "next/server";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function POST(request: NextRequest): Promise<Response> {
  try {
    const body = await request.text();
    if (!body) {
      return Response.json({ error: "Empty JSON body" }, { status: 400 });
    }
    
    await importMockPack(body);
    return Response.json({ ok: true, message: "Mock pack successfully imported!" });
  } catch (err) {
    return Response.json({ error: `Failed to import mock pack: ${String(err)}` }, { status: 500 });
  }
}
