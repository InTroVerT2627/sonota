/**
 * dashboard/app/api/drift/route.ts
 *
 * REST API to retrieve Drift Detection audit reports for the dashboard dashboard.
 */

import { getDriftReports } from "@interceptor/drift";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(): Promise<Response> {
  try {
    const list = getDriftReports();
    return Response.json({ reports: list });
  } catch (err) {
    return Response.json({ error: String(err) }, { status: 500 });
  }
}
