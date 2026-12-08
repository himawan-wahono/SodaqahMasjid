import { Router, type IRouter } from "express";
import {
  db,
  pledgesTable,
  foodSessionsTable,
  programsTable,
  surplusClaimsTable,
  surplusAlertsTable,
  mosquesTable,
} from "@workspace/db";
import { desc, eq, sql } from "drizzle-orm";
import { GetImpactSummaryQueryParams } from "@workspace/api-zod";

const router: IRouter = Router();

function mosqueIdFrom(query: unknown): number | undefined {
  const q = GetImpactSummaryQueryParams.safeParse(query);
  return q.success ? q.data.mosqueId : undefined;
}

const round1 = (n: number) => Math.round(n * 10) / 10;

router.get("/impact/summary", async (req, res): Promise<void> => {
  const mosqueId = mosqueIdFrom(req.query);
  const pf = mosqueId !== undefined ? eq(pledgesTable.mosqueId, mosqueId) : undefined;
  const [p] = await db
    .select({
      totalPortions: sql<number>`coalesce(sum(${pledgesTable.portions}), 0)::int`,
      plasticsSaved: sql<number>`coalesce(sum(case when ${pledgesTable.packagingType} <> 'plastic' then ${pledgesTable.portions} else 0 end), 0)::int`,
      ecoPoints: sql<number>`coalesce(sum(${pledgesTable.ecoPoints}), 0)::int`,
      pledges: sql<number>`count(*)::int`,
    })
    .from(pledgesTable)
    .where(pf);
  const cf = mosqueId !== undefined ? eq(surplusClaimsTable.mosqueId, mosqueId) : undefined;
  const [c] = await db
    .select({ rescued: sql<number>`coalesce(sum(${surplusClaimsTable.portions}), 0)::int` })
    .from(surplusClaimsTable)
    .where(cf);
  const [mc] = await db.select({ n: sql<number>`count(*)::int` }).from(mosquesTable);

  const totalPortions = p!.totalPortions;
  const plasticsSaved = p!.plasticsSaved;
  const rescued = c!.rescued;
  // ~0.4 kg per rescued surplus portion + ~0.05 kg over-cooking avoided per coordinated portion
  const foodWaste = rescued * 0.4 + totalPortions * 0.05;
  // ~0.083 kg CO2e per single-use plastic box avoided, ~2.5 kg CO2e per kg food waste avoided
  const co2 = plasticsSaved * 0.083 + foodWaste * 2.5;
  res.json({
    scope: mosqueId !== undefined ? "mosque" : "global",
    totalPortions,
    plasticsSaved,
    foodWastePreventedKg: round1(foodWaste),
    co2ReducedKg: round1(co2),
    zeroWasteRate: totalPortions ? round1((plasticsSaved / totalPortions) * 100) : 0,
    totalEcoPoints: p!.ecoPoints,
    surplusPortionsRescued: rescued,
    totalPledges: p!.pledges,
    mosqueCount: mosqueId !== undefined ? 1 : mc!.n,
  });
});

router.get("/impact/breakdown", async (req, res): Promise<void> => {
  const mosqueId = mosqueIdFrom(req.query);
  const pf = mosqueId !== undefined ? eq(pledgesTable.mosqueId, mosqueId) : undefined;
  const byProgram = await db
    .select({
      programType: programsTable.programType,
      portions: sql<number>`coalesce(sum(${pledgesTable.portions}), 0)::int`,
      pledges: sql<number>`count(*)::int`,
    })
    .from(pledgesTable)
    .innerJoin(foodSessionsTable, eq(foodSessionsTable.id, pledgesTable.sessionId))
    .innerJoin(programsTable, eq(programsTable.id, foodSessionsTable.programId))
    .where(pf)
    .groupBy(programsTable.programType);
  const byPack = await db
    .select({
      packagingType: pledgesTable.packagingType,
      portions: sql<number>`coalesce(sum(${pledgesTable.portions}), 0)::int`,
      pledges: sql<number>`count(*)::int`,
    })
    .from(pledgesTable)
    .where(pf)
    .groupBy(pledgesTable.packagingType);
  const pt = ["subuh", "jumat", "takjil", "event"].map(
    (t) => byProgram.find((r) => r.programType === t) ?? { programType: t, portions: 0, pledges: 0 },
  );
  const pk = ["reusable", "biodegradable", "plastic"].map(
    (t) => byPack.find((r) => r.packagingType === t) ?? { packagingType: t, portions: 0, pledges: 0 },
  );
  res.json({ byProgramType: pt, byPackaging: pk });
});

router.get("/impact/leaderboard", async (req, res): Promise<void> => {
  const mosqueId = mosqueIdFrom(req.query);
  const pf = mosqueId !== undefined ? eq(pledgesTable.mosqueId, mosqueId) : undefined;
  const pledges = await db.select().from(pledgesTable).where(pf);
  const groups = new Map<
    string,
    { name: string; anonAll: boolean; count: number; portions: number; eco: number; reusable: boolean; nonPlastic: boolean }
  >();
  for (const p of pledges) {
    const key = p.donorWhatsapp || p.donorName.toLowerCase();
    const g = groups.get(key) ?? {
      name: p.donorName,
      anonAll: true,
      count: 0,
      portions: 0,
      eco: 0,
      reusable: false,
      nonPlastic: false,
    };
    g.count += 1;
    g.portions += p.portions;
    g.eco += p.ecoPoints;
    if (!p.isAnonymous) {
      g.anonAll = false;
      g.name = p.donorName;
    }
    if (p.packagingType === "reusable") g.reusable = true;
    if (p.packagingType !== "plastic") g.nonPlastic = true;
    groups.set(key, g);
  }
  const list = [...groups.values()]
    .sort((a, b) => b.eco - a.eco || b.portions - a.portions)
    .slice(0, 10)
    .map((g, i) => {
      const badges: string[] = [];
      if (g.reusable) badges.push("zero_waste_champion");
      else if (g.nonPlastic) badges.push("eco_friend");
      if (g.portions >= 50) badges.push("generous_giver");
      if (g.count >= 3) badges.push("regular_donor");
      return {
        rank: i + 1,
        donorDisplayName: g.anonAll ? null : g.name,
        isAnonymous: g.anonAll,
        pledgeCount: g.count,
        portions: g.portions,
        ecoPoints: g.eco,
        badges,
      };
    });
  res.json(list);
});

router.get("/activity", async (req, res): Promise<void> => {
  const mosqueId = mosqueIdFrom(req.query);
  const pledges = await db
    .select({
      p: pledgesTable,
      mosqueName: mosquesTable.name,
      programType: programsTable.programType,
    })
    .from(pledgesTable)
    .innerJoin(mosquesTable, eq(mosquesTable.id, pledgesTable.mosqueId))
    .innerJoin(foodSessionsTable, eq(foodSessionsTable.id, pledgesTable.sessionId))
    .innerJoin(programsTable, eq(programsTable.id, foodSessionsTable.programId))
    .where(mosqueId !== undefined ? eq(pledgesTable.mosqueId, mosqueId) : undefined)
    .orderBy(desc(pledgesTable.createdAt))
    .limit(15);
  const claims = await db
    .select({ c: surplusClaimsTable, a: surplusAlertsTable, mosqueName: mosquesTable.name })
    .from(surplusClaimsTable)
    .innerJoin(surplusAlertsTable, eq(surplusAlertsTable.id, surplusClaimsTable.alertId))
    .innerJoin(mosquesTable, eq(mosquesTable.id, surplusClaimsTable.mosqueId))
    .where(mosqueId !== undefined ? eq(surplusClaimsTable.mosqueId, mosqueId) : undefined)
    .orderBy(desc(surplusClaimsTable.createdAt))
    .limit(10);
  const alerts = await db
    .select({ a: surplusAlertsTable, mosqueName: mosquesTable.name })
    .from(surplusAlertsTable)
    .innerJoin(mosquesTable, eq(mosquesTable.id, surplusAlertsTable.mosqueId))
    .where(mosqueId !== undefined ? eq(surplusAlertsTable.mosqueId, mosqueId) : undefined)
    .orderBy(desc(surplusAlertsTable.createdAt))
    .limit(5);

  const items = [
    ...pledges.map(({ p, mosqueName, programType }) => ({
      id: `pledge-${p.id}`,
      kind: "pledge" as const,
      mosqueName,
      actorDisplayName: p.isAnonymous ? null : p.donorName,
      isAnonymous: p.isAnonymous,
      itemName: p.menuItem,
      portions: p.portions,
      packagingType: p.packagingType,
      programType,
      createdAt: p.createdAt.toISOString(),
    })),
    ...claims.map(({ c, a, mosqueName }) => ({
      id: `claim-${c.id}`,
      kind: "claim" as const,
      mosqueName,
      // recipients stay private in the public feed
      actorDisplayName: null,
      isAnonymous: true,
      itemName: a.itemName,
      portions: c.portions,
      packagingType: null,
      programType: a.programType,
      createdAt: c.createdAt.toISOString(),
    })),
    ...alerts.map(({ a, mosqueName }) => ({
      id: `surplus-${a.id}`,
      kind: "surplus" as const,
      mosqueName,
      actorDisplayName: null,
      isAnonymous: false,
      itemName: a.itemName,
      portions: a.portionsTotal,
      packagingType: null,
      programType: a.programType,
      createdAt: a.createdAt.toISOString(),
    })),
  ]
    .sort((x, y) => (x.createdAt < y.createdAt ? 1 : -1))
    .slice(0, 20);
  res.json(items);
});

export default router;
