import { Router, type IRouter } from "express";
import { db, pledgesTable, foodSessionsTable, programsTable } from "@workspace/db";
import { and, asc, desc, eq, gt } from "drizzle-orm";
import { CreatePledgeBody } from "@workspace/api-zod";
import {
  ECO_POINTS,
  getSessionRow,
  serializePublicPledge,
  serializeSessions,
  isCutoffPassed,
} from "../lib/domain";
import { intParam } from "../lib/http";
import { localNow, tzAbbrev } from "../lib/time";
import { dispatchWhatsapp, normalizePhone } from "../lib/whatsapp";
import { normLang, pledgeConfirmationMessage } from "../lib/messages";

const router: IRouter = Router();

async function findNextOpenSessionId(mosqueId: number, programId: number, afterDate: string) {
  const rows = await db
    .select({ id: foodSessionsTable.id })
    .from(foodSessionsTable)
    .innerJoin(programsTable, eq(programsTable.id, foodSessionsTable.programId))
    .where(
      and(
        eq(foodSessionsTable.mosqueId, mosqueId),
        eq(foodSessionsTable.programId, programId),
        gt(foodSessionsTable.date, afterDate),
        eq(programsTable.isActive, true),
      ),
    )
    .orderBy(asc(foodSessionsTable.date))
    .limit(1);
  if (rows[0]) return rows[0].id;
  const any = await db
    .select({ id: foodSessionsTable.id })
    .from(foodSessionsTable)
    .innerJoin(programsTable, eq(programsTable.id, foodSessionsTable.programId))
    .where(
      and(
        eq(foodSessionsTable.mosqueId, mosqueId),
        gt(foodSessionsTable.date, afterDate),
        eq(programsTable.isActive, true),
      ),
    )
    .orderBy(asc(foodSessionsTable.date))
    .limit(1);
  return any[0]?.id ?? null;
}

router.get("/sessions/:sessionId", async (req, res): Promise<void> => {
  const row = await getSessionRow(intParam(req, "sessionId"));
  if (!row) {
    res.status(404).json({ error: "Session not found" });
    return;
  }
  const [view] = await serializeSessions([row]);
  const pledges = await db
    .select()
    .from(pledgesTable)
    .where(eq(pledgesTable.sessionId, row.session.id))
    .orderBy(desc(pledgesTable.createdAt));
  const today = localNow(row.mosque.timezone).date;
  const nextOpenSessionId = view!.canPledge
    ? null
    : await findNextOpenSessionId(row.mosque.id, row.program.id, today > row.session.date ? today : row.session.date).then(
        (id) => id,
      );
  res.json({
    ...view,
    mosqueAddress: row.mosque.address,
    nextOpenSessionId,
    donors: pledges.map(serializePublicPledge),
  });
});

router.post("/sessions/:sessionId/pledges", async (req, res): Promise<void> => {
  const parsed = CreatePledgeBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }
  const row = await getSessionRow(intParam(req, "sessionId"));
  if (!row) {
    res.status(404).json({ error: "Session not found" });
    return;
  }
  const [view] = await serializeSessions([row]);
  if (!view!.canPledge) {
    const reason =
      view!.status === "completed"
        ? "This session is in the past and is locked."
        : isCutoffPassed(row.mosque, row.session.date, row.session.dropoffCutoffTime)
          ? "The drop-off cutoff for this session has passed. Please pledge for the next upcoming slot."
          : view!.status === "full"
            ? "This session is already fully pledged. JazakAllahu khairan!"
            : "Pledges are not open for this session.";
    res.status(400).json({ error: reason, code: `pledge_${view!.status}` });
    return;
  }
  const b = parsed.data;
  const phone = normalizePhone(b.donorWhatsapp);
  if (phone.length < 8) {
    res.status(400).json({ error: "Please enter a valid WhatsApp number with country code." });
    return;
  }
  const ecoPoints = ECO_POINTS[b.packagingType] ?? 0;
  const lang = normLang(b.lang);
  const [pledge] = await db
    .insert(pledgesTable)
    .values({
      mosqueId: row.mosque.id,
      sessionId: row.session.id,
      donorName: b.donorName.trim(),
      isAnonymous: b.isAnonymous,
      donorWhatsapp: phone,
      whatsappOptIn: b.whatsappOptIn,
      menuItem: b.menuItem.trim(),
      portions: b.portions,
      packagingType: b.packagingType,
      ecoPoints,
      notes: b.notes?.trim() || null,
      lang,
    })
    .returning();

  let notificationStatus: string | null = null;
  if (b.whatsappOptIn) {
    const log = await dispatchWhatsapp({
      mosque: row.mosque,
      pledgeId: pledge!.id,
      type: "pledge_confirmation",
      recipientName: pledge!.donorName,
      phone,
      message: pledgeConfirmationMessage(lang, {
        donorName: pledge!.donorName,
        portions: pledge!.portions,
        menuItem: pledge!.menuItem,
        programType: row.program.programType,
        sessionTitle: row.program.title,
        mosqueName: row.mosque.name,
        date: row.session.date,
        dropoffStartTime: row.session.dropoffStartTime,
        dropoffCutoffTime: row.session.dropoffCutoffTime,
        announcement: row.session.dropoffAnnouncement,
        tzAbbr: tzAbbrev(row.mosque.timezone),
      }),
    });
    notificationStatus = log.status;
  }

  res.status(201).json({
    pledge: serializePublicPledge(pledge!),
    ecoPoints,
    badge:
      b.packagingType === "reusable"
        ? "zero_waste_champion"
        : b.packagingType === "biodegradable"
          ? "eco_friend"
          : null,
    dropoff: {
      mosqueName: row.mosque.name,
      mosqueAddress: row.mosque.address,
      date: row.session.date,
      dropoffStartTime: row.session.dropoffStartTime,
      dropoffCutoffTime: row.session.dropoffCutoffTime,
      announcement: row.session.dropoffAnnouncement,
      timezone: row.mosque.timezone,
    },
    notificationStatus,
  });
});

export default router;
