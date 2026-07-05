/**
 * dashboard/app/api/traces/route.ts
 *
 * REST API to retrieve observability traces and request waterfall performance data.
 */

import { getTraceWaterfallLogs } from "@interceptor/observability";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(): Promise<Response> {
  try {
    const list = getTraceWaterfallLogs();
    return Response.json({ traces: list });
  } catch (err) {
    return Response.json({ error: String(err) }, { status: 500 });
  }
}
