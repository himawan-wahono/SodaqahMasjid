import {
  db,
  mosquesTable,
  programsTable,
  foodSessionsTable,
  pledgesTable,
  surplusAlertsTable,
  surplusClaimsTable,
  type Mosque,
  type Program,
  type FoodSession,
  type Pledge,
  type SurplusAlert,
} from "@workspace/db";
import { and, eq, gte, lt, lte, inArray, sql, asc, desc } from "drizzle-orm";
import { addDays, dayOfWeek, diffDays, localNow, timeToMinutes } from "./time";
import { computePrayerTimes } from "./prayer";
import { waLink } from "./whatsapp";

export const ECO_POINTS: Record<string, number> = {
  reusable: 50,
  biodegradable: 25,
  plastic: 0,
};

// ---------------- Ramadan ----------------

export function ramadanDayFor(m: Mosque, dateStr: string): number | null {
  if (!m.ramadanStartDate) return null;
  const d = diffDays(dateStr, m.ramadanStartDate) + 1;
  if (d < 1 || d > m.totalRamadanDays) return null;
  return d;
}

export function isRamadanOn(m: Mosque, dateStr: string): boolean {
  return ramadanDayFor(m, dateStr) !== null;
}

export function isProgramArchived(p: Program, m: Mosque, today: string): boolean {
  if (!p.isActive) return true;
  if (p.programType === "takjil") {
    if (!m.ramadanStartDate) return true;
    const end = addDays(m.ramadanStartDate, m.totalRamadanDays - 1);
    return today > end || diffDays(m.ramadanStartDate, today) > 30;
  }
  if (p.programType === "event") {
    return !!p.eventDate && p.eventDate < today;
  }
  return false;
}

export function serializeProgram(p: Program, m: Mosque, today: string) {
  return {
    id: p.id,
    mosqueId: p.mosqueId,
    programType: p.programType,
    title: p.title,
    description: p.description,
    isActive: p.isActive,
    isArchived: isProgramArchived(p, m, today),
    portionsTarget: p.portionsTarget,
    dropoffStartTime: p.dropoffStartTime,
    dropoffCutoffTime: p.dropoffCutoffTime,
    dropoffAnnouncement: p.dropoffAnnouncement,
    daysOfWeek: p.daysOfWeek,
    eventDate: p.eventDate,
    eventTime: p.eventTime,
  };
}

// ---------------- Session materialization (auto-rolling) ----------------

const ensuredAt = new Map<number, number>();

export function invalidateEnsure(mosqueId: number) {
  ensuredAt.delete(mosqueId);
}

function datesForProgram(p: Program, m: Mosque, today: string): { date: string; ramadanDay: number | null }[] {
  const out: { date: string; ramadanDay: number | null }[] = [];
  if (p.programType === "subuh") {
    for (let i = 0; i < 7; i++) {
      const d = addDays(today, i);
      if (p.daysOfWeek.length === 0 || p.daysOfWeek.includes(dayOfWeek(d))) {
        out.push({ date: d, ramadanDay: ramadanDayFor(m, d) });
      }
    }
  } else if (p.programType === "jumat") {
    const offset = (5 - dayOfWeek(today) + 7) % 7;
    for (let i = 0; i < 4; i++) {
      const d = addDays(today, offset + i * 7);
      out.push({ date: d, ramadanDay: ramadanDayFor(m, d) });
    }
  } else if (p.programType === "takjil") {
    for (let i = 0; i < 7; i++) {
      const d = addDays(today, i);
      const rd = ramadanDayFor(m, d);
      if (rd !== null && rd >= m.takjilStartRamadanDay) out.push({ date: d, ramadanDay: rd });
    }
  } else if (p.programType === "event") {
    if (p.eventDate && p.eventDate >= today && diffDays(p.eventDate, today) <= 90) {
      out.push({ date: p.eventDate, ramadanDay: ramadanDayFor(m, p.eventDate) });
    }
  }
  return out;
}

export async function ensureSessions(m: Mosque, force = false): Promise<void> {
  const last = ensuredAt.get(m.id);
  if (!force && last && Date.now() - last < 60_000) return;
  const today = localNow(m.timezone).date;
  const programs = await db
    .select()
    .from(programsTable)
    .where(and(eq(programsTable.mosqueId, m.id), eq(programsTable.isActive, true)));
  const rows: (typeof foodSessionsTable.$inferInsert)[] = [];
  for (const p of programs) {
    for (const { date, ramadanDay } of datesForProgram(p, m, today)) {
      rows.push({
        mosqueId: m.id,
        programId: p.id,
        date,
        ramadanDay,
        portionsTarget: p.portionsTarget,
        dropoffStartTime: p.dropoffStartTime,
        dropoffCutoffTime: p.dropoffCutoffTime,
        dropoffAnnouncement: p.dropoffAnnouncement,
      });
    }
  }
  if (rows.length) {
    await db.insert(foodSessionsTable).values(rows).onConflictDoNothing();
  }
  ensuredAt.set(m.id, Date.now());
}

// ---------------- Session views ----------------

export interface SessionRow {
  session: FoodSession;
  program: Program;
  mosque: Mosque;
}

export function serviceTimeFor(row: SessionRow): string {
  const pt = computePrayerTimes(row.mosque, row.session.date);
  switch (row.program.programType) {
    case "subuh":
      return pt.subuh;
    case "jumat":
      return pt.dzuhur;
    case "takjil":
      return pt.maghrib;
    default:
      return row.program.eventTime || pt.dzuhur;
  }
}

export function isCutoffPassed(m: Mosque, date: string, cutoff: string): boolean {
  const now = localNow(m.timezone);
  if (date < now.date) return true;
  if (date > now.date) return false;
  return timeToMinutes(now.time) >= timeToMinutes(cutoff);
}

export function isPledgeOverdue(p: Pick<Pledge, "deliveryStatus">, s: FoodSession, m: Mosque): boolean {
  return p.deliveryStatus !== "arrived" && isCutoffPassed(m, s.date, s.dropoffCutoffTime);
}

async function pledgeAggregates(sessionIds: number[]) {
  const map = new Map<number, { portions: number; count: number }>();
  if (sessionIds.length === 0) return map;
  const rows = await db
    .select({
      sessionId: pledgesTable.sessionId,
      portions: sql<number>`coalesce(sum(${pledgesTable.portions}), 0)::int`,
      count: sql<number>`count(*)::int`,
    })
    .from(pledgesTable)
    .where(inArray(pledgesTable.sessionId, sessionIds))
    .groupBy(pledgesTable.sessionId);
  for (const r of rows) map.set(r.sessionId, { portions: r.portions, count: r.count });
  return map;
}

export async function serializeSessions(rows: SessionRow[]) {
  const agg = await pledgeAggregates(rows.map((r) => r.session.id));
  return rows.map((r) => serializeSessionWith(r, agg.get(r.session.id) ?? { portions: 0, count: 0 }));
}

function serializeSessionWith(r: SessionRow, a: { portions: number; count: number }) {
  const { session: s, program: p, mosque: m } = r;
  const now = localNow(m.timezone);
  const isPast = s.date < now.date;
  const isToday = s.date === now.date;
  const cutoffPassed = isCutoffPassed(m, s.date, s.dropoffCutoffTime);
  const remaining = Math.max(0, s.portionsTarget - a.portions);
  const donationsOpen =
    p.programType !== "takjil" || !m.donationStartDate || now.date >= m.donationStartDate;
  let status: "open" | "full" | "cutoff_passed" | "completed" = "open";
  if (isPast) status = "completed";
  else if (cutoffPassed) status = "cutoff_passed";
  else if (remaining <= 0) status = "full";
  return {
    id: s.id,
    mosqueId: m.id,
    mosqueName: m.name,
    mosqueCity: m.city,
    timezone: m.timezone,
    programId: p.id,
    programType: p.programType,
    title: p.title,
    date: s.date,
    serviceTime: serviceTimeFor(r),
    dropoffStartTime: s.dropoffStartTime,
    dropoffCutoffTime: s.dropoffCutoffTime,
    dropoffAnnouncement: s.dropoffAnnouncement,
    portionsTarget: s.portionsTarget,
    portionsPledged: a.portions,
    portionsRemaining: remaining,
    pledgeCount: a.count,
    status,
    isToday,
    isPast,
    canPledge: status === "open" && p.isActive && donationsOpen,
    ramadanDay: s.ramadanDay,
  };
}

export type SessionView = ReturnType<typeof serializeSessionWith>;

function sortSessions(a: SessionView, b: SessionView) {
  if (a.date !== b.date) return a.date < b.date ? -1 : 1;
  return a.serviceTime < b.serviceTime ? -1 : 1;
}

export async function listSessionsFor(
  mosques: Mosque[],
  opts: { view: "upcoming" | "past"; programType?: string },
): Promise<SessionView[]> {
  const rows: SessionRow[] = [];
  for (const m of mosques) {
    await ensureSessions(m);
    const today = localNow(m.timezone).date;
    const conds = [eq(foodSessionsTable.mosqueId, m.id)];
    if (opts.view === "upcoming") {
      conds.push(gte(foodSessionsTable.date, today));
      conds.push(lte(foodSessionsTable.date, addDays(today, 30)));
      conds.push(eq(programsTable.isActive, true));
    } else {
      conds.push(lt(foodSessionsTable.date, today));
    }
    if (opts.programType) conds.push(eq(programsTable.programType, opts.programType));
    const res = await db
      .select({ session: foodSessionsTable, program: programsTable })
      .from(foodSessionsTable)
      .innerJoin(programsTable, eq(programsTable.id, foodSessionsTable.programId))
      .where(and(...conds))
      .orderBy(opts.view === "upcoming" ? asc(foodSessionsTable.date) : desc(foodSessionsTable.date))
      .limit(opts.view === "upcoming" ? 80 : 60);
    for (const r of res) rows.push({ ...r, mosque: m });
  }
  const views = await serializeSessions(rows);
  views.sort(sortSessions);
  if (opts.view === "past") views.reverse();
  return views;
}

export async function getSessionRow(sessionId: number): Promise<SessionRow | null> {
  const [r] = await db
    .select({ session: foodSessionsTable, program: programsTable, mosque: mosquesTable })
    .from(foodSessionsTable)
    .innerJoin(programsTable, eq(programsTable.id, foodSessionsTable.programId))
    .innerJoin(mosquesTable, eq(mosquesTable.id, foodSessionsTable.mosqueId))
    .where(eq(foodSessionsTable.id, sessionId));
  return r ?? null;
}

export async function getSessionView(sessionId: number): Promise<SessionView | null> {
  const r = await getSessionRow(sessionId);
  if (!r) return null;
  const [v] = await serializeSessions([r]);
  return v ?? null;
}

// ---------------- Pledges ----------------

export function serializePublicPledge(p: Pledge) {
  return {
    id: p.id,
    sessionId: p.sessionId,
    donorDisplayName: p.isAnonymous ? null : p.donorName,
    isAnonymous: p.isAnonymous,
    menuItem: p.menuItem,
    portions: p.portions,
    packagingType: p.packagingType,
    ecoPoints: p.ecoPoints,
    deliveryStatus: p.deliveryStatus,
    createdAt: p.createdAt.toISOString(),
  };
}

export function serializeAdminPledge(p: Pledge, row: SessionRow) {
  return {
    id: p.id,
    sessionId: p.sessionId,
    sessionTitle: row.program.title,
    sessionDate: row.session.date,
    programType: row.program.programType,
    dropoffCutoffTime: row.session.dropoffCutoffTime,
    donorName: p.donorName,
    isAnonymous: p.isAnonymous,
    donorWhatsapp: p.donorWhatsapp,
    whatsappOptIn: p.whatsappOptIn,
    menuItem: p.menuItem,
    portions: p.portions,
    packagingType: p.packagingType,
    ecoPoints: p.ecoPoints,
    deliveryStatus: p.deliveryStatus,
    notes: p.notes,
    isOverdue: isPledgeOverdue(p, row.session, row.mosque),
    waLink: waLink(p.donorWhatsapp, ""),
    createdAt: p.createdAt.toISOString(),
    lastRemindedAt: p.lastRemindedAt ? p.lastRemindedAt.toISOString() : null,
  };
}

// ---------------- Surplus ----------------

export async function expireSurplusAlerts(): Promise<void> {
  await db
    .update(surplusAlertsTable)
    .set({ status: "expired" })
    .where(and(eq(surplusAlertsTable.status, "active"), lte(surplusAlertsTable.expiresAt, new Date())));
}

export async function serializeAlerts(alerts: SurplusAlert[]) {
  if (alerts.length === 0) return [];
  const mosqueIds = [...new Set(alerts.map((a) => a.mosqueId))];
  const mosques = await db.select().from(mosquesTable).where(inArray(mosquesTable.id, mosqueIds));
  const mMap = new Map(mosques.map((m) => [m.id, m]));
  const counts = await db
    .select({ alertId: surplusClaimsTable.alertId, c: sql<number>`count(*)::int` })
    .from(surplusClaimsTable)
    .where(inArray(surplusClaimsTable.alertId, alerts.map((a) => a.id)))
    .groupBy(surplusClaimsTable.alertId);
  const cMap = new Map(counts.map((c) => [c.alertId, c.c]));
  return alerts.map((a) => {
    const m = mMap.get(a.mosqueId)!;
    const expired = a.status === "active" && a.expiresAt.getTime() <= Date.now();
    return {
      id: a.id,
      mosqueId: a.mosqueId,
      mosqueName: m.name,
      mosqueCity: m.city,
      mosqueAddress: m.address,
      timezone: m.timezone,
      programType: a.programType,
      itemName: a.itemName,
      pickupGate: a.pickupGate,
      portionsTotal: a.portionsTotal,
      portionsRemaining: a.portionsRemaining,
      notes: a.notes,
      status: expired ? "expired" : a.status,
      expiresAt: a.expiresAt.toISOString(),
      createdAt: a.createdAt.toISOString(),
      resolvedAt: a.resolvedAt ? a.resolvedAt.toISOString() : null,
      claimCount: cMap.get(a.id) ?? 0,
    };
  });
}

// ---------------- Mosques ----------------

export function haversineKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371;
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(a));
}

export async function serializeMosqueSummaries(
  mosques: Mosque[],
  origin: { lat: number; lng: number } | null,
) {
  await expireSurplusAlerts();
  const upcoming = await listSessionsFor(mosques, { view: "upcoming" });
  const byMosque = new Map<number, SessionView[]>();
  for (const s of upcoming) {
    const arr = byMosque.get(s.mosqueId) ?? [];
    arr.push(s);
    byMosque.set(s.mosqueId, arr);
  }
  const active = mosques.length
    ? await db
        .select({ mosqueId: surplusAlertsTable.mosqueId, c: sql<number>`count(*)::int` })
        .from(surplusAlertsTable)
        .where(
          and(
            eq(surplusAlertsTable.status, "active"),
            inArray(surplusAlertsTable.mosqueId, mosques.map((m) => m.id)),
            sql`${surplusAlertsTable.portionsRemaining} > 0`,
          ),
        )
        .groupBy(surplusAlertsTable.mosqueId)
    : [];
  const aMap = new Map(active.map((a) => [a.mosqueId, a.c]));

  return mosques.map((m) => {
    const now = localNow(m.timezone);
    const sessions = byMosque.get(m.id) ?? [];
    const open = sessions.filter((s) => s.status === "open" || s.status === "full");
    const next = sessions.find((s) => s.canPledge) ?? null;
    const activeSurplus = aMap.get(m.id) ?? 0;
    return {
      id: m.id,
      slug: m.slug,
      name: m.name,
      country: m.country,
      city: m.city,
      address: m.address,
      latitude: m.latitude,
      longitude: m.longitude,
      timezone: m.timezone,
      prayerMethod: m.prayerMethod,
      isVerified: m.isVerified,
      whatsappGroupName: m.whatsappGroupName,
      distanceKm: origin
        ? Math.round(haversineKm(origin.lat, origin.lng, m.latitude, m.longitude) * 10) / 10
        : null,
      localDate: now.date,
      localTime: now.time,
      prayerTimes: computePrayerTimes(m, now.date),
      isRamadan: isRamadanOn(m, now.date),
      ramadanDay: ramadanDayFor(m, now.date),
      ramadanStartDate: m.ramadanStartDate,
      totalRamadanDays: m.totalRamadanDays,
      upcomingSessionCount: open.length,
      portionsNeeded: open.reduce((acc, s) => acc + s.portionsRemaining, 0),
      activeSurplusCount: activeSurplus,
      hasFreeFoodNow: activeSurplus > 0,
      nextSession: next,
    };
  });
}

export function serializeMosqueSettings(m: Mosque, role: "owner" | "staff") {
  const now = localNow(m.timezone);
  return {
    id: m.id,
    slug: m.slug,
    name: m.name,
    country: m.country,
    city: m.city,
    address: m.address,
    latitude: m.latitude,
    longitude: m.longitude,
    timezone: m.timezone,
    prayerMethod: m.prayerMethod,
    subuhOverride: m.subuhOverride,
    dzuhurOverride: m.dzuhurOverride,
    maghribOverride: m.maghribOverride,
    ramadanStartDate: m.ramadanStartDate,
    donationStartDate: m.donationStartDate,
    takjilStartRamadanDay: m.takjilStartRamadanDay,
    totalRamadanDays: m.totalRamadanDays,
    inviteCode: role === "owner" ? m.inviteCode : null,
    isVerified: m.isVerified,
    whatsappWebhookUrl: role === "owner" ? m.whatsappWebhookUrl : null,
    whatsappGroupName: m.whatsappGroupName,
    whatsappMode: m.whatsappWebhookUrl || process.env["WHATSAPP_WEBHOOK_URL"] ? "live" : "demo",
    prayerTimes: computePrayerTimes(m, now.date),
  };
}

export async function getMosque(id: number): Promise<Mosque | null> {
  const [m] = await db.select().from(mosquesTable).where(eq(mosquesTable.id, id));
  return m ?? null;
}
