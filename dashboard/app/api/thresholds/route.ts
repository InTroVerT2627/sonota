/**
 * dashboard/app/api/thresholds/route.ts
 *
 * REST API to retrieve self-learned matching threshold analytics for the dashboard dashboard.
 */

import { getLearnedThresholds } from "@interceptor/learning_engine";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(): Promise<Response> {
  try {
    const list = getLearnedThresholds();
    return Response.json({ thresholds: list });
  } catch (err) {
    return Response.json({ error: String(err) }, { status: 500 });
  }
}
