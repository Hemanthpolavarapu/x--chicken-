import { NextResponse } from "next/server";
import { ObjectId } from "mongodb";
import { USER_ROLES } from "@x-chicken/shared";
import { getCollection } from "@/database/client";
import { NotificationDocument, PHASE3_COLLECTIONS } from "@/database/phase3Collections";
import { handleApiError } from "@/lib/apiResponse";
import { requireRole } from "@/middleware/auth";
import { applyCorsHeaders, handleCorsPreflight } from "@/middleware/cors";
import { dispatchDueScheduledOrders, expireStaleOffers } from "@/modules/dispatch/engine";
import {
  subscribeVendorNotifications,
  toNotificationDTO,
} from "@/modules/notifications/service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function OPTIONS(request: Request) {
  return handleCorsPreflight(request);
}

export async function GET(request: Request) {
  try {
    const auth = await requireRole(request, "VENDOR", [USER_ROLES.VENDOR]);
    const url = new URL(request.url);
    const lastEventId =
      request.headers.get("last-event-id") || url.searchParams.get("lastEventId");
    const sinceParam = url.searchParams.get("since");

    let lastSeenId =
      lastEventId && ObjectId.isValid(lastEventId) ? new ObjectId(lastEventId) : null;
    const sinceDate = sinceParam ? new Date(sinceParam) : new Date(Date.now() - 5000);

    const encoder = new TextEncoder();
    const col = await getCollection<NotificationDocument>(PHASE3_COLLECTIONS.NOTIFICATIONS);

    let closed = false;
    let pollTimer: ReturnType<typeof setInterval> | null = null;
    let pingTimer: ReturnType<typeof setInterval> | null = null;
    let unsubscribeBus: (() => void) | null = null;
    const sentIds = new Set<string>();

    const cleanup = (controller?: ReadableStreamDefaultController<Uint8Array>) => {
      if (closed) return;
      closed = true;
      if (unsubscribeBus) {
        unsubscribeBus();
        unsubscribeBus = null;
      }
      if (pollTimer) {
        clearInterval(pollTimer);
        pollTimer = null;
      }
      if (pingTimer) {
        clearInterval(pingTimer);
        pingTimer = null;
      }
      if (controller) {
        try {
          controller.close();
        } catch {
          // already closed
        }
      }
    };

    const stream = new ReadableStream<Uint8Array>({
      async start(controller) {
        const sendEvent = (event: string, data: unknown, id?: string) => {
          if (closed) return;
          if (id) {
            if (sentIds.has(id)) return;
            sentIds.add(id);
            if (sentIds.size > 500) {
              const first = sentIds.values().next().value;
              if (first) sentIds.delete(first);
            }
          }
          const lines = [];
          if (id) lines.push(`id: ${id}`);
          lines.push(`event: ${event}`);
          lines.push(`data: ${JSON.stringify(data)}`);
          try {
            controller.enqueue(encoder.encode(lines.join("\n") + "\n\n"));
          } catch {
            cleanup(controller);
          }
        };

        sendEvent("connected", { ok: true, timestamp: new Date().toISOString() });

        unsubscribeBus = subscribeVendorNotifications(
          auth.user._id!.toHexString(),
          (notif) => {
            if (ObjectId.isValid(notif.id)) {
              lastSeenId = new ObjectId(notif.id);
            }
            sendEvent("notification", notif, notif.id);
          }
        );

        const poll = async () => {
          if (closed) return;
          try {
            await Promise.all([expireStaleOffers(), dispatchDueScheduledOrders()]);
            if (closed) return;
            const query: Record<string, unknown> = {
              recipientId: auth.user._id!,
              recipientRole: USER_ROLES.VENDOR,
            };
            if (lastSeenId) {
              query._id = { $gt: lastSeenId };
            } else {
              query.createdAt = { $gte: sinceDate };
            }
            const docs = await col.find(query).sort({ _id: 1 }).limit(20).toArray();
            for (const doc of docs) {
              if (closed) break;
              lastSeenId = doc._id!;
              sendEvent("notification", toNotificationDTO(doc), doc._id!.toHexString());
            }
          } catch {
            // Keep SSE alive across transient DB hiccups
          }
        };

        await poll();
        if (!closed) {
          pollTimer = setInterval(poll, 1500);
          pingTimer = setInterval(() => {
            sendEvent("ping", { timestamp: new Date().toISOString() });
          }, 15000);
        }

        request.signal.addEventListener("abort", () => {
          cleanup(controller);
        });
      },
      cancel() {
        cleanup();
      },
    });

    const response = new NextResponse(stream, {
      status: 200,
      headers: {
        "Content-Type": "text/event-stream; charset=utf-8",
        "Cache-Control": "no-cache, no-transform",
        Connection: "keep-alive",
      },
    });
    return applyCorsHeaders(request, response);
  } catch (error) {
    return applyCorsHeaders(request, handleApiError(error));
  }
}
