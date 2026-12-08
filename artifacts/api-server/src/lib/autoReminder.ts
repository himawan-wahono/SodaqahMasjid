import {
  db,
  mosquesTable,
  pledgesTable,
  foodSessionsTable,
  programsTable,
} from "@workspace/db";
import { and, eq, isNull, ne } from "drizzle-orm";
import { localNow, timeToMinutes } from "./time";
import { logger } from "./logger";
import { sendReminder } from "../routes/admin";
import { normLang } from "./messages";

/** Minutes before the drop-off cutoff when an automatic WhatsApp reminder is sent. */
const LEAD_MINUTES = 60;

let running = false;

export async function runAutoReminders(): Promise<number> {
  if (running) return 0;
  running = true;
  let sent = 0;
  try {
    const mosques = await db.select().from(mosquesTable);
    for (const m of mosques) {
      const now = localNow(m.timezone);
      const rows = await db
        .select({ pledge: pledgesTable, session: foodSessionsTable, program: programsTable })
        .from(pledgesTable)
        .innerJoin(foodSessionsTable, eq(foodSessionsTable.id, pledgesTable.sessionId))
        .innerJoin(programsTable, eq(programsTable.id, foodSessionsTable.programId))
        .where(
          and(
            eq(pledgesTable.mosqueId, m.id),
            eq(foodSessionsTable.date, now.date),
            ne(pledgesTable.deliveryStatus, "arrived"),
            eq(pledgesTable.whatsappOptIn, true),
            isNull(pledgesTable.autoRemindedAt),
          ),
        );
      const nowMin = timeToMinutes(now.time);
      for (const r of rows) {
        const until = timeToMinutes(r.session.dropoffCutoffTime) - nowMin;
        if (until <= 0 || until > LEAD_MINUTES) continue;
        await sendReminder(
          r.pledge,
          { session: r.session, program: r.program, mosque: m },
          normLang(r.pledge.lang),
          "auto_reminder",
        );
        sent++;
      }
    }
    if (sent) logger.info({ sent }, "Auto-reminders dispatched");
  } catch (err) {
    logger.error({ err }, "Auto-reminder run failed");
  } finally {
    running = false;
  }
  return sent;
}

export function startAutoReminderLoop(): void {
  setInterval(() => void runAutoReminders(), 60_000).unref();
  setTimeout(() => void runAutoReminders(), 15_000).unref();
}
