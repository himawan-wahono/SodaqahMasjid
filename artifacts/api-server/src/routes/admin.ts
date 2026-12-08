import { Router, type IRouter, type Request, type Response } from "express";
import {
  db,
  pledgesTable,
  foodSessionsTable,
  programsTable,
  mosquesTable,
  usersTable,
  surplusAlertsTable,
  surplusClaimsTable,
  notificationLogsTable,
  type Mosque,
  type Pledge,
} from "@workspace/db";
import { and, asc, desc, eq, gte, inArray, ne, notExists, sql } from "drizzle-orm";
import {
  ListAdminPledgesQueryParams,
  UpdatePledgeStatusBody,
  RemindPledgeBody,
  RemindAllPendingBody,
  CreateProgramBody,
  UpdateProgramBody,
  UpdateSessionBody,
  UpdateMosqueSettingsBody,
  CreateSurplusAlertBody,
  VerifyPickupBody,
  SendWhatsappNotificationBody,
} from "@workspace/api-zod";
import { assertMosqueAccess, generateInviteCode, requireAuth } from "../lib/auth";
import {
  ensureSessions,
  expireSurplusAlerts,
  getMosque,
  getSessionRow,
  getSessionView,
  invalidateEnsure,
  isPledgeOverdue,
  listSessionsFor,
  serializeAdminPledge,
  serializeAlerts,
  serializeMosqueSettings,
  serializeProgram,
  type SessionRow,
} from "../lib/domain";
import { intParam, requestOrigin } from "../lib/http";
import { HHMM, addDays, formatLocalTime, isValidTimezone, localNow, tzAbbrev } from "../lib/time";
import { dispatchWhatsapp, serializeLog, whatsappMode } from "../lib/whatsapp";
import { normLang, reminderMessage, surplusBroadcastMessage, type Lang } from "../lib/messages";

const router: IRouter = Router();
router.use("/admin", requireAuth);
router.use("/notifications", requireAuth);

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function bad(res: Response, error: string, code?: string) {
  res.status(400).json({ error, code });
}

async function mosqueOr404(req: Request, res: Response, id: number, ownerOnly = false): Promise<Mosque | null> {
  if (!assertMosqueAccess(req, res, id, { ownerOnly })) return null;
  const m = await getMosque(id);
  if (!m) {
    res.status(404).json({ error: "Mosque not found" });
    return null;
  }
  return m;
}

async function pledgeWithRow(pledgeId: number): Promise<{ pledge: Pledge; row: SessionRow } | null> {
  const [p] = await db.select().from(pledgesTable).where(eq(pledgesTable.id, pledgeId));
  if (!p) return null;
  const row = await getSessionRow(p.sessionId);
  return row ? { pledge: p, row } : null;
}

async function sendReminder(pledge: Pledge, row: SessionRow, lang: Lang, type: "reminder" | "auto_reminder") {
  const log = await dispatchWhatsapp({
    mosque: row.mosque,
    pledgeId: pledge.id,
    type,
    recipientName: pledge.donorName,
    phone: pledge.donorWhatsapp,
    message: reminderMessage(
      lang,
      {
        donorName: pledge.donorName,
        portions: pledge.portions,
        menuItem: pledge.menuItem,
        programType: row.program.programType,
        sessionTitle: row.program.title,
        mosqueName: row.mosque.name,
        date: row.session.date,
        dropoffStartTime: row.session.dropoffStartTime,
        dropoffCutoffTime: row.session.dropoffCutoffTime,
        announcement: row.session.dropoffAnnouncement,
        tzAbbr: tzAbbrev(row.mosque.timezone),
      },
      isPledgeOverdue(pledge, row.session, row.mosque),
    ),
  });
  await db
    .update(pledgesTable)
    .set(type === "reminder" ? { lastRemindedAt: new Date() } : { autoRemindedAt: new Date(), lastRemindedAt: new Date() })
    .where(eq(pledgesTable.id, pledge.id));
  return log;
}

async function pledgesForMosque(m: Mosque, sessionId?: number) {
  const rows = await db
    .select({ pledge: pledgesTable, session: foodSessionsTable, program: programsTable })
    .from(pledgesTable)
    .innerJoin(foodSessionsTable, eq(foodSessionsTable.id, pledgesTable.sessionId))
    .innerJoin(programsTable, eq(programsTable.id, foodSessionsTable.programId))
    .where(
      and(
        eq(pledgesTable.mosqueId, m.id),
        sessionId !== undefined ? eq(pledgesTable.sessionId, sessionId) : undefined,
      ),
    )
    .orderBy(asc(foodSessionsTable.date), asc(pledgesTable.createdAt));
  return rows.map((r) => ({ pledge: r.pledge, row: { session: r.session, program: r.program, mosque: m } }));
}

// ---------------- Dashboard ----------------

router.get("/admin/mosques/:mosqueId/dashboard", async (req, res): Promise<void> => {
  const m = await mosqueOr404(req, res, intParam(req, "mosqueId"));
  if (!m) return;
  await expireSurplusAlerts();
  const now = localNow(m.timezone);
  const upcoming = await listSessionsFor([m], { view: "upcoming" });
  const todaySessions = upcoming.filter((s) => s.date === now.date);
  const all = await pledgesForMosque(m);
  const relevant = all.filter((x) => x.row.session.date >= addDays(now.date, -7));
  const todayP = all.filter((x) => x.row.session.date === now.date);
  const alerts = await db
    .select()
    .from(surplusAlertsTable)
    .where(and(eq(surplusAlertsTable.mosqueId, m.id), eq(surplusAlertsTable.status, "active")))
    .orderBy(asc(surplusAlertsTable.expiresAt));
  const [pc] = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(surplusClaimsTable)
    .where(and(eq(surplusClaimsTable.mosqueId, m.id), eq(surplusClaimsTable.status, "pending")));
  const [nc] = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(notificationLogsTable)
    .where(
      and(
        eq(notificationLogsTable.mosqueId, m.id),
        gte(notificationLogsTable.createdAt, new Date(Date.now() - 24 * 3600 * 1000)),
      ),
    );
  const role = req.user!.role as "owner" | "staff";
  res.json({
    mosque: serializeMosqueSettings(m, role),
    localDate: now.date,
    localTime: now.time,
    todaySessions,
    upcomingSessionCount: upcoming.filter((s) => s.date > now.date).length,
    pendingPledges: relevant.filter((x) => x.pledge.deliveryStatus === "pledged" && x.row.session.date >= now.date).length,
    onTheWayPledges: relevant.filter((x) => x.pledge.deliveryStatus === "on_the_way").length,
    arrivedToday: todayP.filter((x) => x.pledge.deliveryStatus === "arrived").length,
    overduePledges: relevant.filter((x) => isPledgeOverdue(x.pledge, x.row.session, m)).length,
    portionsTargetToday: todaySessions.reduce((a, s) => a + s.portionsTarget, 0),
    portionsPledgedToday: todaySessions.reduce((a, s) => a + s.portionsPledged, 0),
    activeAlerts: await serializeAlerts(alerts),
    pendingClaims: pc!.n,
    notificationsToday: nc!.n,
    whatsappMode: whatsappMode(m),
  });
});

// ---------------- Pledges ----------------

router.get("/admin/pledges", async (req, res): Promise<void> => {
  const q = ListAdminPledgesQueryParams.safeParse(req.query);
  if (!q.success) {
    bad(res, q.error.message);
    return;
  }
  const m = await mosqueOr404(req, res, q.data.mosqueId);
  if (!m) return;
  const today = localNow(m.timezone).date;
  const scope = q.data.scope ?? "today";
  let list = await pledgesForMosque(m, q.data.sessionId);
  if (q.data.sessionId === undefined) {
    list = list.filter((x) => {
      const d = x.row.session.date;
      switch (scope) {
        case "today":
          return d === today;
        case "upcoming":
          return d >= today;
        case "past":
          return d < today;
        case "overdue":
          return isPledgeOverdue(x.pledge, x.row.session, m) && d >= addDays(today, -7);
        default:
          return true;
      }
    });
    if (scope === "past") list.reverse();
  }
  res.json(list.map((x) => serializeAdminPledge(x.pledge, x.row)));
});

router.patch("/admin/pledges/:pledgeId", async (req, res): Promise<void> => {
  const parsed = UpdatePledgeStatusBody.safeParse(req.body);
  if (!parsed.success) {
    bad(res, parsed.error.message);
    return;
  }
  const found = await pledgeWithRow(intParam(req, "pledgeId"));
  if (!found) {
    res.status(404).json({ error: "Pledge not found" });
    return;
  }
  if (!assertMosqueAccess(req, res, found.pledge.mosqueId)) return;
  const [p] = await db
    .update(pledgesTable)
    .set({ deliveryStatus: parsed.data.deliveryStatus })
    .where(eq(pledgesTable.id, found.pledge.id))
    .returning();
  res.json(serializeAdminPledge(p!, found.row));
});

router.delete("/admin/pledges/:pledgeId", async (req, res): Promise<void> => {
  const found = await pledgeWithRow(intParam(req, "pledgeId"));
  if (!found) {
    res.status(404).json({ error: "Pledge not found" });
    return;
  }
  if (!assertMosqueAccess(req, res, found.pledge.mosqueId)) return;
  await db.delete(pledgesTable).where(eq(pledgesTable.id, found.pledge.id));
  req.log.info({ pledgeId: found.pledge.id, by: req.user!.id }, "Pledge removed by Takmir");
  res.json({ ok: true });
});

router.post("/admin/pledges/:pledgeId/remind", async (req, res): Promise<void> => {
  const body = RemindPledgeBody.safeParse(req.body ?? {});
  const found = await pledgeWithRow(intParam(req, "pledgeId"));
  if (!found) {
    res.status(404).json({ error: "Pledge not found" });
    return;
  }
  if (!assertMosqueAccess(req, res, found.pledge.mosqueId)) return;
  const lang = body.success && body.data.lang ? body.data.lang : normLang(found.pledge.lang);
  const log = await sendReminder(found.pledge, found.row, lang, "reminder");
  res.json(serializeLog(log));
});

router.post("/admin/mosques/:mosqueId/remind-all", async (req, res): Promise<void> => {
  const body = RemindAllPendingBody.safeParse(req.body ?? {});
  const m = await mosqueOr404(req, res, intParam(req, "mosqueId"));
  if (!m) return;
  const today = localNow(m.timezone).date;
  const tomorrow = addDays(today, 1);
  const list = (await pledgesForMosque(m)).filter(
    (x) =>
      x.pledge.deliveryStatus !== "arrived" &&
      x.row.session.date >= today &&
      x.row.session.date <= tomorrow &&
      x.pledge.donorWhatsapp,
  );
  const logs = [];
  for (const x of list) {
    const lang = body.success && body.data.lang ? body.data.lang : normLang(x.pledge.lang);
    logs.push(serializeLog(await sendReminder(x.pledge, x.row, lang, "reminder")));
  }
  res.json({ count: logs.length, logs });
});

// ---------------- Programs & sessions (owner) ----------------

function validateTimes(t: Record<string, unknown>): string | null {
  for (const k of ["dropoffStartTime", "dropoffCutoffTime", "eventTime"]) {
    const v = t[k];
    if (v !== undefined && v !== null && v !== "" && !HHMM.test(String(v))) return `${k} must be HH:MM`;
  }
  if (t["eventDate"] && !DATE_RE.test(String(t["eventDate"]))) return "eventDate must be YYYY-MM-DD";
  if (Array.isArray(t["daysOfWeek"]) && t["daysOfWeek"].some((d) => typeof d !== "number" || d < 0 || d > 6))
    return "daysOfWeek must contain values 0-6";
  return null;
}

async function resyncFutureSessions(m: Mosque, programIds?: number[]) {
  const today = localNow(m.timezone).date;
  // Drop future sessions that have no pledges yet so schedule changes re-materialize cleanly.
  await db
    .delete(foodSessionsTable)
    .where(
      and(
        eq(foodSessionsTable.mosqueId, m.id),
        gte(foodSessionsTable.date, today),
        programIds ? inArray(foodSessionsTable.programId, programIds) : undefined,
        notExists(db.select({ x: sql`1` }).from(pledgesTable).where(eq(pledgesTable.sessionId, foodSessionsTable.id))),
      ),
    );
  invalidateEnsure(m.id);
  await ensureSessions(m, true);
}

router.post("/admin/mosques/:mosqueId/programs", async (req, res): Promise<void> => {
  const parsed = CreateProgramBody.safeParse(req.body);
  if (!parsed.success) {
    bad(res, parsed.error.message);
    return;
  }
  const m = await mosqueOr404(req, res, intParam(req, "mosqueId"), true);
  if (!m) return;
  const b = parsed.data;
  const err = validateTimes(b);
  if (err) {
    bad(res, err);
    return;
  }
  if (b.programType === "event" && !b.eventDate) {
    bad(res, "Special events need an event date");
    return;
  }
  const [p] = await db
    .insert(programsTable)
    .values({
      mosqueId: m.id,
      programType: b.programType,
      title: b.title.trim(),
      description: b.description?.trim() || null,
      portionsTarget: b.portionsTarget,
      dropoffStartTime: b.dropoffStartTime,
      dropoffCutoffTime: b.dropoffCutoffTime,
      dropoffAnnouncement: b.dropoffAnnouncement.trim(),
      daysOfWeek: b.programType === "subuh" ? (b.daysOfWeek ?? []) : [],
      eventDate: b.programType === "event" ? (b.eventDate ?? null) : null,
      eventTime: b.programType === "event" ? b.eventTime || null : null,
    })
    .returning();
  invalidateEnsure(m.id);
  await ensureSessions(m, true);
  res.status(201).json(serializeProgram(p!, m, localNow(m.timezone).date));
});

router.patch("/admin/programs/:programId", async (req, res): Promise<void> => {
  const parsed = UpdateProgramBody.safeParse(req.body);
  if (!parsed.success) {
    bad(res, parsed.error.message);
    return;
  }
  const [existing] = await db.select().from(programsTable).where(eq(programsTable.id, intParam(req, "programId")));
  if (!existing) {
    res.status(404).json({ error: "Program not found" });
    return;
  }
  const m = await mosqueOr404(req, res, existing.mosqueId, true);
  if (!m) return;
  const b = parsed.data;
  const err = validateTimes(b);
  if (err) {
    bad(res, err);
    return;
  }
  const [p] = await db
    .update(programsTable)
    .set({
      ...(b.title !== undefined && { title: b.title.trim() }),
      ...(b.description !== undefined && { description: b.description.trim() || null }),
      ...(b.isActive !== undefined && { isActive: b.isActive }),
      ...(b.portionsTarget !== undefined && { portionsTarget: b.portionsTarget }),
      ...(b.dropoffStartTime !== undefined && { dropoffStartTime: b.dropoffStartTime }),
      ...(b.dropoffCutoffTime !== undefined && { dropoffCutoffTime: b.dropoffCutoffTime }),
      ...(b.dropoffAnnouncement !== undefined && { dropoffAnnouncement: b.dropoffAnnouncement.trim() }),
      ...(b.daysOfWeek !== undefined && { daysOfWeek: b.daysOfWeek }),
      ...(b.eventDate !== undefined && { eventDate: b.eventDate || null }),
      ...(b.eventTime !== undefined && { eventTime: b.eventTime || null }),
    })
    .where(eq(programsTable.id, existing.id))
    .returning();
  // Propagate default changes to upcoming sessions of this program.
  const today = localNow(m.timezone).date;
  const sessionPatch = {
    ...(b.portionsTarget !== undefined && { portionsTarget: b.portionsTarget }),
    ...(b.dropoffStartTime !== undefined && { dropoffStartTime: b.dropoffStartTime }),
    ...(b.dropoffCutoffTime !== undefined && { dropoffCutoffTime: b.dropoffCutoffTime }),
    ...(b.dropoffAnnouncement !== undefined && { dropoffAnnouncement: b.dropoffAnnouncement.trim() }),
  };
  if (Object.keys(sessionPatch).length) {
    await db
      .update(foodSessionsTable)
      .set(sessionPatch)
      .where(and(eq(foodSessionsTable.programId, p!.id), gte(foodSessionsTable.date, today)));
  }
  if (b.daysOfWeek !== undefined || b.eventDate !== undefined || b.isActive !== undefined) {
    await resyncFutureSessions(m, [p!.id]);
  }
  res.json(serializeProgram(p!, m, today));
});

router.patch("/admin/sessions/:sessionId", async (req, res): Promise<void> => {
  const parsed = UpdateSessionBody.safeParse(req.body);
  if (!parsed.success) {
    bad(res, parsed.error.message);
    return;
  }
  const row = await getSessionRow(intParam(req, "sessionId"));
  if (!row) {
    res.status(404).json({ error: "Session not found" });
    return;
  }
  if (!assertMosqueAccess(req, res, row.mosque.id, { ownerOnly: true })) return;
  const b = parsed.data;
  const err = validateTimes(b);
  if (err) {
    bad(res, err);
    return;
  }
  await db
    .update(foodSessionsTable)
    .set({
      ...(b.portionsTarget !== undefined && { portionsTarget: b.portionsTarget }),
      ...(b.dropoffStartTime !== undefined && { dropoffStartTime: b.dropoffStartTime }),
      ...(b.dropoffCutoffTime !== undefined && { dropoffCutoffTime: b.dropoffCutoffTime }),
      ...(b.dropoffAnnouncement !== undefined && { dropoffAnnouncement: b.dropoffAnnouncement.trim() }),
    })
    .where(eq(foodSessionsTable.id, row.session.id));
  res.json(await getSessionView(row.session.id));
});

// ---------------- Mosque settings (owner) ----------------

router.get("/admin/mosques/:mosqueId/settings", async (req, res): Promise<void> => {
  const m = await mosqueOr404(req, res, intParam(req, "mosqueId"));
  if (!m) return;
  res.json(serializeMosqueSettings(m, req.user!.role as "owner" | "staff"));
});

router.patch("/admin/mosques/:mosqueId/settings", async (req, res): Promise<void> => {
  const parsed = UpdateMosqueSettingsBody.safeParse(req.body);
  if (!parsed.success) {
    bad(res, parsed.error.message);
    return;
  }
  const m = await mosqueOr404(req, res, intParam(req, "mosqueId"), true);
  if (!m) return;
  const b = parsed.data;
  const blankToNull = (v: string | null | undefined) => (v === undefined ? undefined : v ? v.trim() || null : null);
  for (const k of ["subuhOverride", "dzuhurOverride", "maghribOverride"] as const) {
    const v = blankToNull(b[k]);
    if (v && !HHMM.test(v)) {
      bad(res, `${k} must be HH:MM`);
      return;
    }
  }
  for (const k of ["ramadanStartDate", "donationStartDate"] as const) {
    const v = blankToNull(b[k]);
    if (v && !DATE_RE.test(v)) {
      bad(res, `${k} must be YYYY-MM-DD`);
      return;
    }
  }
  if (b.timezone !== undefined && !isValidTimezone(b.timezone)) {
    bad(res, "Invalid timezone");
    return;
  }
  const patch: Partial<typeof mosquesTable.$inferInsert> = {};
  if (b.name !== undefined) patch.name = b.name.trim();
  if (b.country !== undefined) patch.country = b.country.trim();
  if (b.city !== undefined) patch.city = b.city.trim();
  if (b.address !== undefined) patch.address = b.address.trim();
  if (b.latitude !== undefined) patch.latitude = b.latitude;
  if (b.longitude !== undefined) patch.longitude = b.longitude;
  if (b.timezone !== undefined) patch.timezone = b.timezone;
  if (b.prayerMethod !== undefined) patch.prayerMethod = b.prayerMethod;
  if (b.subuhOverride !== undefined) patch.subuhOverride = blankToNull(b.subuhOverride);
  if (b.dzuhurOverride !== undefined) patch.dzuhurOverride = blankToNull(b.dzuhurOverride);
  if (b.maghribOverride !== undefined) patch.maghribOverride = blankToNull(b.maghribOverride);
  if (b.ramadanStartDate !== undefined) patch.ramadanStartDate = blankToNull(b.ramadanStartDate);
  if (b.donationStartDate !== undefined) patch.donationStartDate = blankToNull(b.donationStartDate);
  if (b.takjilStartRamadanDay !== undefined) patch.takjilStartRamadanDay = b.takjilStartRamadanDay;
  if (b.totalRamadanDays !== undefined) patch.totalRamadanDays = b.totalRamadanDays;
  if (b.whatsappWebhookUrl !== undefined) patch.whatsappWebhookUrl = blankToNull(b.whatsappWebhookUrl);
  if (b.whatsappGroupName !== undefined) patch.whatsappGroupName = blankToNull(b.whatsappGroupName);
  if (patch.whatsappWebhookUrl && !/^https?:\/\//.test(patch.whatsappWebhookUrl)) {
    bad(res, "Webhook URL must start with http(s)://");
    return;
  }
  const [updated] = await db.update(mosquesTable).set(patch).where(eq(mosquesTable.id, m.id)).returning();
  const ramadanChanged =
    b.ramadanStartDate !== undefined || b.takjilStartRamadanDay !== undefined || b.totalRamadanDays !== undefined || b.timezone !== undefined;
  if (ramadanChanged) {
    const takjil = await db
      .select({ id: programsTable.id })
      .from(programsTable)
      .where(and(eq(programsTable.mosqueId, m.id), eq(programsTable.programType, "takjil")));
    if (takjil.length) await resyncFutureSessions(updated!, takjil.map((t) => t.id));
  }
  invalidateEnsure(m.id);
  res.json(serializeMosqueSettings(updated!, "owner"));
});

router.post("/admin/mosques/:mosqueId/invite-code", async (req, res): Promise<void> => {
  const m = await mosqueOr404(req, res, intParam(req, "mosqueId"), true);
  if (!m) return;
  const [updated] = await db
    .update(mosquesTable)
    .set({ inviteCode: generateInviteCode() })
    .where(eq(mosquesTable.id, m.id))
    .returning();
  res.json(serializeMosqueSettings(updated!, "owner"));
});

router.get("/admin/mosques/:mosqueId/staff", async (req, res): Promise<void> => {
  const m = await mosqueOr404(req, res, intParam(req, "mosqueId"));
  if (!m) return;
  const users = await db.select().from(usersTable).where(eq(usersTable.mosqueId, m.id)).orderBy(asc(usersTable.id));
  res.json(users.map((u) => ({ id: u.id, name: u.name, email: u.email, role: u.role, whatsapp: u.whatsapp })));
});

// ---------------- Surplus (staff) ----------------

router.post("/admin/mosques/:mosqueId/surplus", async (req, res): Promise<void> => {
  const parsed = CreateSurplusAlertBody.safeParse(req.body);
  if (!parsed.success) {
    bad(res, parsed.error.message);
    return;
  }
  const m = await mosqueOr404(req, res, intParam(req, "mosqueId"));
  if (!m) return;
  const b = parsed.data;
  const [a] = await db
    .insert(surplusAlertsTable)
    .values({
      mosqueId: m.id,
      programType: b.programType,
      itemName: b.itemName.trim(),
      pickupGate: b.pickupGate.trim(),
      portionsTotal: b.portionsTotal,
      portionsRemaining: b.portionsTotal,
      notes: b.notes?.trim() || null,
      status: "active",
      expiresAt: new Date(Date.now() + b.durationMinutes * 60_000),
    })
    .returning();
  const origin = requestOrigin(req);
  await dispatchWhatsapp({
    mosque: m,
    pledgeId: null,
    type: "surplus_broadcast",
    recipientName: m.whatsappGroupName || "Community group",
    phone: "",
    message: surplusBroadcastMessage(normLang(b.lang), {
      mosqueName: m.name,
      mosqueAddress: m.address,
      itemName: a!.itemName,
      portionsRemaining: a!.portionsRemaining,
      pickupGate: a!.pickupGate,
      deadline: formatLocalTime(m.timezone, a!.expiresAt),
      tzAbbr: tzAbbrev(m.timezone),
      notes: a!.notes,
      link: origin ? `${origin}/surplus` : null,
    }),
  });
  const [out] = await serializeAlerts([a!]);
  res.status(201).json(out);
});

router.post("/admin/surplus/:alertId/resolve", async (req, res): Promise<void> => {
  const [a] = await db.select().from(surplusAlertsTable).where(eq(surplusAlertsTable.id, intParam(req, "alertId")));
  if (!a) {
    res.status(404).json({ error: "Alert not found" });
    return;
  }
  if (!assertMosqueAccess(req, res, a.mosqueId)) return;
  const [u] = await db
    .update(surplusAlertsTable)
    .set({ status: "resolved", resolvedAt: new Date() })
    .where(and(eq(surplusAlertsTable.id, a.id), ne(surplusAlertsTable.status, "resolved")))
    .returning();
  const [out] = await serializeAlerts([u ?? a]);
  res.json(out);
});

function serializeClaim(c: typeof surplusClaimsTable.$inferSelect, itemName: string) {
  return {
    id: c.id,
    alertId: c.alertId,
    itemName,
    pickupCode: c.pickupCode,
    claimantName: c.claimantName,
    role: c.role,
    portions: c.portions,
    status: c.status,
    createdAt: c.createdAt.toISOString(),
    pickedUpAt: c.pickedUpAt ? c.pickedUpAt.toISOString() : null,
  };
}

router.get("/admin/mosques/:mosqueId/claims", async (req, res): Promise<void> => {
  const m = await mosqueOr404(req, res, intParam(req, "mosqueId"));
  if (!m) return;
  const rows = await db
    .select({ c: surplusClaimsTable, itemName: surplusAlertsTable.itemName })
    .from(surplusClaimsTable)
    .innerJoin(surplusAlertsTable, eq(surplusAlertsTable.id, surplusClaimsTable.alertId))
    .where(eq(surplusClaimsTable.mosqueId, m.id))
    .orderBy(desc(surplusClaimsTable.createdAt))
    .limit(100);
  res.json(rows.map((r) => serializeClaim(r.c, r.itemName)));
});

router.post("/admin/mosques/:mosqueId/verify-pickup", async (req, res): Promise<void> => {
  const parsed = VerifyPickupBody.safeParse(req.body);
  if (!parsed.success) {
    bad(res, parsed.error.message);
    return;
  }
  const m = await mosqueOr404(req, res, intParam(req, "mosqueId"));
  if (!m) return;
  let code = parsed.data.code.trim().toUpperCase().replace(/^#/, "");
  if (/^\d+$/.test(code)) code = `SM-${code}`;
  const [row] = await db
    .select({ c: surplusClaimsTable, itemName: surplusAlertsTable.itemName })
    .from(surplusClaimsTable)
    .innerJoin(surplusAlertsTable, eq(surplusAlertsTable.id, surplusClaimsTable.alertId))
    .where(and(eq(surplusClaimsTable.mosqueId, m.id), eq(surplusClaimsTable.pickupCode, code)));
  if (!row) {
    res.status(404).json({ error: `Pickup code #${code} not found for this mosque`, code: "code_not_found" });
    return;
  }
  if (row.c.status === "picked_up") {
    res.status(400).json({ error: `#${code} was already picked up`, code: "already_picked_up" });
    return;
  }
  const [u] = await db
    .update(surplusClaimsTable)
    .set({ status: "picked_up", pickedUpAt: new Date() })
    .where(eq(surplusClaimsTable.id, row.c.id))
    .returning();
  res.json(serializeClaim(u!, row.itemName));
});

// ---------------- WhatsApp log ----------------

router.get("/admin/mosques/:mosqueId/notifications", async (req, res): Promise<void> => {
  const m = await mosqueOr404(req, res, intParam(req, "mosqueId"));
  if (!m) return;
  const logs = await db
    .select()
    .from(notificationLogsTable)
    .where(eq(notificationLogsTable.mosqueId, m.id))
    .orderBy(desc(notificationLogsTable.createdAt))
    .limit(100);
  res.json(logs.map(serializeLog));
});

router.post("/notifications/whatsapp", async (req, res): Promise<void> => {
  const parsed = SendWhatsappNotificationBody.safeParse(req.body);
  if (!parsed.success) {
    bad(res, parsed.error.message);
    return;
  }
  const b = parsed.data;
  const m = await mosqueOr404(req, res, b.mosqueId);
  if (!m) return;
  if (b.pledgeId !== undefined) {
    const [p] = await db.select({ mosqueId: pledgesTable.mosqueId }).from(pledgesTable).where(eq(pledgesTable.id, b.pledgeId));
    if (!p || p.mosqueId !== m.id) {
      res.status(403).json({ error: "Pledge does not belong to this mosque" });
      return;
    }
  }
  const log = await dispatchWhatsapp({
    mosque: m,
    pledgeId: b.pledgeId ?? null,
    type: "custom",
    recipientName: b.recipientName.trim(),
    phone: b.phone,
    message: b.message,
  });
  res.json(serializeLog(log));
});

export { sendReminder };
export default router;
