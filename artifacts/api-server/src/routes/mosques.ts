import { Router, type IRouter } from "express";
import { db, mosquesTable, programsTable } from "@workspace/db";
import { asc, eq } from "drizzle-orm";
import {
  ListMosquesQueryParams,
  ListSessionsQueryParams,
} from "@workspace/api-zod";
import {
  getMosque,
  listSessionsFor,
  serializeMosqueSummaries,
  serializeProgram,
} from "../lib/domain";
import { intParam } from "../lib/http";
import { localNow } from "../lib/time";

const router: IRouter = Router();

router.get("/mosques", async (req, res): Promise<void> => {
  const q = ListMosquesQueryParams.safeParse(req.query);
  if (!q.success) {
    res.status(400).json({ error: q.error.message });
    return;
  }
  const { country, city, q: search, lat, lng } = q.data;
  let mosques = await db.select().from(mosquesTable).orderBy(asc(mosquesTable.id));
  if (country) mosques = mosques.filter((m) => m.country === country);
  if (city) mosques = mosques.filter((m) => m.city === city);
  if (search) {
    const s = search.toLowerCase();
    mosques = mosques.filter(
      (m) => m.name.toLowerCase().includes(s) || m.city.toLowerCase().includes(s),
    );
  }
  const origin = lat !== undefined && lng !== undefined ? { lat, lng } : null;
  const out = await serializeMosqueSummaries(mosques, origin);
  if (origin) out.sort((a, b) => (a.distanceKm ?? 0) - (b.distanceKm ?? 0));
  res.json(out);
});

router.get("/mosques/filters", async (_req, res): Promise<void> => {
  const mosques = await db.select().from(mosquesTable);
  const countries = [...new Set(mosques.map((m) => m.country))].sort();
  const seen = new Set<string>();
  const cities = mosques
    .filter((m) => {
      const k = `${m.country}|${m.city}`;
      if (seen.has(k)) return false;
      seen.add(k);
      return true;
    })
    .map((m) => ({ city: m.city, country: m.country }))
    .sort((a, b) => a.city.localeCompare(b.city));
  res.json({ countries, cities });
});

router.get("/mosques/:mosqueId", async (req, res): Promise<void> => {
  const m = await getMosque(intParam(req, "mosqueId"));
  if (!m) {
    res.status(404).json({ error: "Mosque not found" });
    return;
  }
  const [out] = await serializeMosqueSummaries([m], null);
  res.json(out);
});

router.get("/mosques/:mosqueId/programs", async (req, res): Promise<void> => {
  const m = await getMosque(intParam(req, "mosqueId"));
  if (!m) {
    res.status(404).json({ error: "Mosque not found" });
    return;
  }
  const today = localNow(m.timezone).date;
  const programs = await db
    .select()
    .from(programsTable)
    .where(eq(programsTable.mosqueId, m.id))
    .orderBy(asc(programsTable.id));
  res.json(programs.map((p) => serializeProgram(p, m, today)));
});

router.get("/sessions", async (req, res): Promise<void> => {
  const q = ListSessionsQueryParams.safeParse(req.query);
  if (!q.success) {
    res.status(400).json({ error: q.error.message });
    return;
  }
  let mosques;
  if (q.data.mosqueId !== undefined) {
    const m = await getMosque(q.data.mosqueId);
    if (!m) {
      res.status(404).json({ error: "Mosque not found" });
      return;
    }
    mosques = [m];
  } else {
    mosques = await db.select().from(mosquesTable);
  }
  const out = await listSessionsFor(mosques, {
    view: q.data.view ?? "upcoming",
    programType: q.data.programType,
  });
  res.json(out);
});

export default router;
