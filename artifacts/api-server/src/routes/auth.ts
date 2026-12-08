import { Router, type IRouter } from "express";
import { db, usersTable, mosquesTable } from "@workspace/db";
import { eq, sql } from "drizzle-orm";
import { LoginBody, RegisterMosqueBody, JoinMosqueBody } from "@workspace/api-zod";
import {
  createLoginSession,
  destroyLoginSession,
  generateInviteCode,
  hashPassword,
  serializeUser,
  verifyPassword,
} from "../lib/auth";
import { isValidTimezone } from "../lib/time";
import { normalizePhone } from "../lib/whatsapp";
import { DEMO_OWNER_EMAIL } from "../seed";

const router: IRouter = Router();

async function userWithMosque(userId: number) {
  const [row] = await db
    .select({ user: usersTable, mosqueName: mosquesTable.name })
    .from(usersTable)
    .innerJoin(mosquesTable, eq(mosquesTable.id, usersTable.mosqueId))
    .where(eq(usersTable.id, userId));
  return row ? { ...row.user, mosqueName: row.mosqueName } : null;
}

async function emailTaken(email: string) {
  const [u] = await db
    .select({ id: usersTable.id })
    .from(usersTable)
    .where(sql`lower(${usersTable.email}) = ${email.toLowerCase()}`);
  return !!u;
}

function slugify(s: string) {
  return (
    s
      .toLowerCase()
      .normalize("NFKD")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "")
      .slice(0, 50) || "masjid"
  );
}

router.get("/auth/me", (req, res): void => {
  res.json({ user: req.user ? serializeUser(req.user) : null });
});

router.post("/auth/login", async (req, res): Promise<void> => {
  const parsed = LoginBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }
  const [u] = await db
    .select()
    .from(usersTable)
    .where(sql`lower(${usersTable.email}) = ${parsed.data.email.trim().toLowerCase()}`);
  if (!u || !verifyPassword(parsed.data.password, u.passwordHash)) {
    res.status(401).json({ error: "Invalid email or password", code: "invalid_credentials" });
    return;
  }
  await createLoginSession(res, u.id);
  res.json(serializeUser((await userWithMosque(u.id))!));
});

router.post("/auth/demo-login", async (_req, res): Promise<void> => {
  const [u] = await db.select().from(usersTable).where(eq(usersTable.email, DEMO_OWNER_EMAIL));
  if (!u) {
    res.status(500).json({ error: "Demo account is not available" });
    return;
  }
  await createLoginSession(res, u.id);
  res.json(serializeUser((await userWithMosque(u.id))!));
});

router.post("/auth/logout", async (req, res): Promise<void> => {
  await destroyLoginSession(req, res);
  res.json({ ok: true });
});

router.post("/auth/register-mosque", async (req, res): Promise<void> => {
  const parsed = RegisterMosqueBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }
  const b = parsed.data;
  if (await emailTaken(b.email)) {
    res.status(400).json({ error: "This email is already registered", code: "email_taken" });
    return;
  }
  if (!isValidTimezone(b.mosque.timezone)) {
    res.status(400).json({ error: "Invalid timezone", code: "invalid_timezone" });
    return;
  }
  const base = slugify(`${b.mosque.name}-${b.mosque.city}`);
  const [existing] = await db.select({ id: mosquesTable.id }).from(mosquesTable).where(eq(mosquesTable.slug, base));
  const slug = existing ? `${base}-${Date.now().toString(36)}` : base;

  const user = await db.transaction(async (tx) => {
    const [m] = await tx
      .insert(mosquesTable)
      .values({
        slug,
        name: b.mosque.name.trim(),
        country: b.mosque.country.trim(),
        city: b.mosque.city.trim(),
        address: b.mosque.address.trim(),
        latitude: b.mosque.latitude,
        longitude: b.mosque.longitude,
        timezone: b.mosque.timezone,
        prayerMethod: b.mosque.prayerMethod,
        inviteCode: generateInviteCode(),
        isVerified: false,
      })
      .returning();
    const [u] = await tx
      .insert(usersTable)
      .values({
        name: b.name.trim(),
        email: b.email.trim().toLowerCase(),
        passwordHash: hashPassword(b.password),
        whatsapp: b.whatsapp ? normalizePhone(b.whatsapp) : null,
        mosqueId: m!.id,
        role: "owner",
      })
      .returning();
    return u!;
  });
  await createLoginSession(res, user.id);
  res.status(201).json(serializeUser((await userWithMosque(user.id))!));
});

router.post("/auth/join-mosque", async (req, res): Promise<void> => {
  const parsed = JoinMosqueBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }
  const b = parsed.data;
  const [m] = await db
    .select()
    .from(mosquesTable)
    .where(sql`upper(${mosquesTable.inviteCode}) = ${b.inviteCode.trim().toUpperCase()}`);
  if (!m) {
    res.status(400).json({ error: "Invite code not found", code: "invalid_invite" });
    return;
  }
  if (await emailTaken(b.email)) {
    res.status(400).json({ error: "This email is already registered", code: "email_taken" });
    return;
  }
  const [u] = await db
    .insert(usersTable)
    .values({
      name: b.name.trim(),
      email: b.email.trim().toLowerCase(),
      passwordHash: hashPassword(b.password),
      whatsapp: b.whatsapp ? normalizePhone(b.whatsapp) : null,
      mosqueId: m.id,
      role: "staff",
    })
    .returning();
  await createLoginSession(res, u!.id);
  res.status(201).json(serializeUser((await userWithMosque(u!.id))!));
});

export default router;
