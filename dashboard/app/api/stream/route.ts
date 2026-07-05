/**
 * dashboard/app/api/stream/route.ts
 *
 * Server-Sent Events endpoint consumed by the dashboard client.
 *
 * Each GET request opens a long-lived SSE connection. The subscribe()
 * function from events.ts attaches a listener to the in-process event bus.
 * When a new event arrives (either from the interceptor in the same process,
 * or forwarded via the /api/events bridge), it is pushed to the client.
 *
 * Buffered events from the ring buffer are replayed immediately on connect
 * so the client has context even if it loaded mid-session.
 *
 * The abort signal from the request is used to clean up the subscription
 * when the client disconnects (browser closed, tab refreshed, etc.).
 */

import { subscribe } from "@interceptor/events";
import type { NextRequest } from "next/server";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export function GET(request: NextRequest): Response {
  const encoder = new TextEncoder();
  const { signal } = request;

  const stream = new ReadableStream({
    start(controller) {
      // Send a comment on connect to flush any proxy buffers
      controller.enqueue(encoder.encode(": connected\n\n"));

      const unsubscribe = subscribe((event) => {
        try {
          const data = `data: ${JSON.stringify(event)}\n\n`;
          controller.enqueue(encoder.encode(data));
        } catch {
          // Client disconnected while we were writing — clean up
          unsubscribe();
        }
      }, true /* replay buffer */);

      // Clean up when client disconnects
      signal.addEventListener("abort", () => {
        unsubscribe();
        try {
          controller.close();
        } catch {
          // Already closed — ignore
        }
      });
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      // Prevents Nginx / Vercel from buffering the stream
      "X-Accel-Buffering": "no",
    },
  });
}
