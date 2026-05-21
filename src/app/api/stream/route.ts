import { bus } from "@/lib/events";
import type { StreamEvent } from "@/lib/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// Server-Sent Events stream of readings + alerts.
// Front-end connects with `new EventSource('/api/stream')`.
export async function GET(req: Request) {
  const encoder = new TextEncoder();
  const emitter = bus();

  const stream = new ReadableStream({
    start(controller) {
      const send = (evt: StreamEvent) => {
        const line = `event: ${evt.type}\ndata: ${JSON.stringify(evt.data)}\n\n`;
        controller.enqueue(encoder.encode(line));
      };
      const hello = `: connected ${new Date().toISOString()}\n\n`;
      controller.enqueue(encoder.encode(hello));

      const onEvent = (evt: StreamEvent) => send(evt);
      emitter.on("event", onEvent);

      // Heartbeat every 25s to keep proxies from closing the connection.
      const heartbeat = setInterval(() => {
        controller.enqueue(encoder.encode(`: hb\n\n`));
      }, 25_000);

      req.signal.addEventListener("abort", () => {
        clearInterval(heartbeat);
        emitter.off("event", onEvent);
        try {
          controller.close();
        } catch {
          /* already closed */
        }
      });
    }
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no"
    }
  });
}
