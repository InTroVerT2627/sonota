/**
 * dashboard/app/api/calls/route.ts
 *
 * REST API to manage individual recorded calls (cache entries).
 * Integrates feedback callbacks to the Self-Learning Threshold Engine.
 */

import { db } from "@interceptor/store";
import { registerFeedback } from "@interceptor/learning_engine";
import { NextRequest } from "next/server";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function DELETE(request: NextRequest): Promise<Response> {
  try {
    const id = request.nextUrl.searchParams.get("id");
    if (!id) {
      return Response.json({ error: "Missing call ID parameter" }, { status: 400 });
    }

    // Retrieve URL for the learning engine before deletion
    const current = db.prepare("SELECT url FROM calls WHERE id = ?").get(id) as any;
    if (current) {
      await registerFeedback(current.url, "reject");
    }

    const result = db.prepare("DELETE FROM calls WHERE id = ?").run(id);
    if (result.changes === 0) {
      return Response.json({ error: "Call ID not found in cache" }, { status: 404 });
    }

    return Response.json({ ok: true, message: "Call successfully rejected (deleted) from cache." });
  } catch (err) {
    return Response.json({ error: String(err) }, { status: 500 });
  }
}

export async function PATCH(request: NextRequest): Promise<Response> {
  try {
    const id = request.nextUrl.searchParams.get("id");
    if (!id) {
      return Response.json({ error: "Missing call ID parameter" }, { status: 400 });
    }

    const body = (await request.json()) as { responseBody?: string; statusCode?: number };
    if (body.responseBody === undefined && body.statusCode === undefined) {
      return Response.json({ error: "Missing responseBody or statusCode to patch" }, { status: 400 });
    }

    // Retrieve the current call first
    const current = db.prepare("SELECT * FROM calls WHERE id = ?").get(id) as any;
    if (!current) {
      return Response.json({ error: "Call ID not found" }, { status: 404 });
    }

    // Register positive feedback to the self-learning engine
    await registerFeedback(current.url, "approve");

    const responseBody = body.responseBody !== undefined ? body.responseBody : current.response_body;
    const statusCode = body.statusCode !== undefined ? body.statusCode : current.status_code;

    db.prepare(`
      UPDATE calls
      SET response_body = ?, status_code = ?
      WHERE id = ?
    `).run(responseBody, statusCode, id);

    return Response.json({ ok: true, message: "Cached call successfully edited and approved." });
  } catch (err) {
    return Response.json({ error: String(err) }, { status: 500 });
  }
}
