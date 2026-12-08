import { db, notificationLogsTable, type Mosque, type NotificationLog } from "@workspace/db";
import { logger } from "./logger";

export type NotificationType =
  | "pledge_confirmation"
  | "reminder"
  | "auto_reminder"
  | "surplus_broadcast"
  | "custom";

export function normalizePhone(raw: string): string {
  return raw.replace(/[^\d]/g, "");
}

export function maskPhone(phone: string): string {
  const p = normalizePhone(phone);
  if (!p) return "group";
  if (p.length <= 6) return `${p.slice(0, 2)}****`;
  return `+${p.slice(0, 2)} ${"*".repeat(Math.max(4, p.length - 6))}${p.slice(-4)}`;
}

export function waLink(phone: string, text: string): string {
  const p = normalizePhone(phone);
  return p
    ? `https://wa.me/${p}?text=${encodeURIComponent(text)}`
    : `https://wa.me/?text=${encodeURIComponent(text)}`;
}

export function whatsappMode(mosque: Pick<Mosque, "whatsappWebhookUrl">): "live" | "demo" {
  return mosque.whatsappWebhookUrl || process.env["WHATSAPP_WEBHOOK_URL"] ? "live" : "demo";
}

interface DispatchInput {
  mosque: Mosque;
  pledgeId: number | null;
  type: NotificationType;
  recipientName: string;
  phone: string;
  message: string;
}

/**
 * Sends via configured webhook (mosque config or WHATSAPP_WEBHOOK_URL secret),
 * otherwise records the message as `queued_demo` so the Takmir can dispatch it
 * with a one-click wa.me link.
 */
export async function dispatchWhatsapp(input: DispatchInput): Promise<NotificationLog> {
  const url = input.mosque.whatsappWebhookUrl || process.env["WHATSAPP_WEBHOOK_URL"];
  const phone = normalizePhone(input.phone);
  let status: "sent" | "queued_demo" | "failed" = "queued_demo";

  if (url) {
    try {
      const headers: Record<string, string> = { "Content-Type": "application/json" };
      const token = process.env["WHATSAPP_API_TOKEN"];
      if (token) headers["Authorization"] = `Bearer ${token}`;
      const res = await fetch(url, {
        method: "POST",
        headers,
        body: JSON.stringify({
          to: phone || null,
          group: phone ? null : input.mosque.whatsappGroupName,
          message: input.message,
          type: input.type,
          mosque: { id: input.mosque.id, name: input.mosque.name },
        }),
        signal: AbortSignal.timeout(6000),
      });
      status = res.ok ? "sent" : "failed";
      if (!res.ok) logger.warn({ status: res.status }, "WhatsApp webhook returned non-OK");
    } catch (err) {
      logger.warn({ err }, "WhatsApp webhook dispatch failed");
      status = "failed";
    }
  }

  const [row] = await db
    .insert(notificationLogsTable)
    .values({
      mosqueId: input.mosque.id,
      pledgeId: input.pledgeId,
      type: input.type,
      recipientName: input.recipientName,
      recipientPhone: phone,
      recipientPhoneMasked: maskPhone(phone),
      messageBody: input.message,
      status,
    })
    .returning();
  return row!;
}

export function serializeLog(l: NotificationLog) {
  return {
    id: l.id,
    mosqueId: l.mosqueId,
    pledgeId: l.pledgeId,
    type: l.type,
    recipientName: l.recipientName,
    recipientPhoneMasked: l.recipientPhoneMasked,
    messageBody: l.messageBody,
    status: l.status,
    waLink: waLink(l.recipientPhone, l.messageBody),
    createdAt: l.createdAt.toISOString(),
  };
}
