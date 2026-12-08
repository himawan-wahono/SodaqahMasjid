import { Router, type IRouter } from "express";
import { db, surplusAlertsTable, surplusClaimsTable } from "@workspace/db";
import { and, desc, eq, gt, gte, inArray, sql } from "drizzle-orm";
import { ClaimSurplusBody, ListSurplusAlertsQueryParams } from "@workspace/api-zod";
import { expireSurplusAlerts, getMosque, serializeAlerts } from "../lib/domain";
import { intParam, requestOrigin } from "../lib/http";
import { formatLocalTime, tzAbbrev } from "../lib/time";
import { normLang, surplusBroadcastMessage } from "../lib/messages";
import { waLink } from "../lib/whatsapp";

const router: IRouter = Router();

router.get("/surplus", async (req, res): Promise<void> => {
  const q = ListSurplusAlertsQueryParams.safeParse(req.query);
  if (!q.success) {
    res.status(400).json({ error: q.error.message });
    return;
  }
  await expireSurplusAlerts();
  const status = q.data.status ?? "active";
  const conds = [];
  if (q.data.mosqueId !== undefined) conds.push(eq(surplusAlertsTable.mosqueId, q.data.mosqueId));
  if (status === "active") conds.push(eq(surplusAlertsTable.status, "active"));
  if (status === "history") conds.push(inArray(surplusAlertsTable.status, ["expired", "resolved"]));
  const alerts = await db
    .select()
    .from(surplusAlertsTable)
    .where(conds.length ? and(...conds) : undefined)
    .orderBy(
      status === "active" ? surplusAlertsTable.expiresAt : desc(surplusAlertsTable.createdAt),
    )
    .limit(50);
  res.json(await serializeAlerts(alerts));
});

router.get("/surplus/:alertId", async (req, res): Promise<void> => {
  await expireSurplusAlerts();
  const [a] = await db
    .select()
    .from(surplusAlertsTable)
    .where(eq(surplusAlertsTable.id, intParam(req, "alertId")));
  if (!a) {
    res.status(404).json({ error: "Alert not found" });
    return;
  }
  const [out] = await serializeAlerts([a]);
  res.json(out);
});

router.post("/surplus/:alertId/claims", async (req, res): Promise<void> => {
  const parsed = ClaimSurplusBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }
  const alertId = intParam(req, "alertId");
  await expireSurplusAlerts();
  const { claimantName, role, portions } = parsed.data;

  const result = await db.transaction(async (tx) => {
    const [updated] = await tx
      .update(surplusAlertsTable)
      .set({ portionsRemaining: sql`${surplusAlertsTable.portionsRemaining} - ${portions}` })
      .where(
        and(
          eq(surplusAlertsTable.id, alertId),
          eq(surplusAlertsTable.status, "active"),
          gt(surplusAlertsTable.expiresAt, new Date()),
          gte(surplusAlertsTable.portionsRemaining, portions),
        ),
      )
      .returning();
    if (!updated) return null;
    const [claim] = await tx
      .insert(surplusClaimsTable)
      .values({
        alertId,
        mosqueId: updated.mosqueId,
        pickupCode: `tmp-${Date.now()}-${Math.random()}`,
        claimantName: claimantName.trim(),
        role,
        portions,
      })
      .returning();
    const [final] = await tx
      .update(surplusClaimsTable)
      .set({ pickupCode: `SM-${200 + claim!.id}` })
      .where(eq(surplusClaimsTable.id, claim!.id))
      .returning();
    return { alert: updated, claim: final! };
  });

  if (!result) {
    const [a] = await db.select().from(surplusAlertsTable).where(eq(surplusAlertsTable.id, alertId));
    if (!a) {
      res.status(404).json({ error: "Alert not found" });
      return;
    }
    const msg =
      a.status !== "active" || a.expiresAt.getTime() <= Date.now()
        ? "This surplus alert has expired or been closed."
        : `Only ${a.portionsRemaining} portion(s) remain.`;
    res.status(400).json({ error: msg, code: "claim_unavailable" });
    return;
  }

  const [alertOut] = await serializeAlerts([result.alert]);
  res.status(201).json({
    id: result.claim.id,
    pickupCode: result.claim.pickupCode,
    claimantName: result.claim.claimantName,
    role: result.claim.role,
    portions: result.claim.portions,
    alert: alertOut,
  });
});

router.get("/surplus/:alertId/broadcast/:lang", async (req, res): Promise<void> => {
  const [a] = await db
    .select()
    .from(surplusAlertsTable)
    .where(eq(surplusAlertsTable.id, intParam(req, "alertId")));
  if (!a) {
    res.status(404).json({ error: "Alert not found" });
    return;
  }
  const m = (await getMosque(a.mosqueId))!;
  const origin = requestOrigin(req);
  const message = surplusBroadcastMessage(normLang(req.params["lang"]), {
    mosqueName: m.name,
    mosqueAddress: m.address,
    itemName: a.itemName,
    portionsRemaining: a.portionsRemaining,
    pickupGate: a.pickupGate,
    deadline: formatLocalTime(m.timezone, a.expiresAt),
    tzAbbr: tzAbbrev(m.timezone),
    notes: a.notes,
    link: origin ? `${origin}/surplus` : null,
  });
  res.json({ message, waShareLink: waLink("", message) });
});

export default router;
