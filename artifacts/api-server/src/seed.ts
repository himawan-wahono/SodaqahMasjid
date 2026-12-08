// Dynamic, relative seed data: every date is computed from "today" in each
// mosque's local timezone, so the demo never goes stale.
import {
  db,
  mosquesTable,
  usersTable,
  programsTable,
  foodSessionsTable,
  pledgesTable,
  surplusAlertsTable,
  surplusClaimsTable,
  notificationLogsTable,
  type Mosque,
} from "@workspace/db";
import { and, eq, gte, lte, sql } from "drizzle-orm";
import { hashPassword, generateInviteCode } from "./lib/auth";
import { addDays, dayOfWeek, localNow, shiftTime } from "./lib/time";
import { computePrayerTimes } from "./lib/prayer";
import { ECO_POINTS, ensureSessions, ramadanDayFor } from "./lib/domain";
import { logger } from "./lib/logger";
import { maskPhone } from "./lib/whatsapp";

export const DEMO_OWNER_EMAIL = "demo@sodaqohmasjid.app";

function rng(seed: number) {
  let a = seed;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const rand = rng(20260308);
const pick = <T>(arr: T[]): T => arr[Math.floor(rand() * arr.length)]!;
const between = (lo: number, hi: number) => lo + Math.floor(rand() * (hi - lo + 1));

interface ProgramSeed {
  programType: "subuh" | "jumat" | "takjil" | "event";
  title: string;
  description: string;
  portionsTarget: number;
  daysOfWeek?: number[];
  eventOffset?: number;
  eventTime?: string;
  menus: string[];
  announcement: (cutoff: string, tz: string) => string;
  window: (pt: { subuh: string; dzuhur: string; maghrib: string }, eventTime?: string) => { start: string; cutoff: string };
}

interface MosqueSeed {
  slug: string;
  name: string;
  country: string;
  city: string;
  address: string;
  latitude: number;
  longitude: number;
  timezone: string;
  prayerMethod: string;
  tzLabel: string;
  ramadanOffset: number; // ramadanStartDate = today + offset
  inviteCode: string;
  whatsappGroupName: string;
  phonePrefix: string;
  donors: string[];
  programs: ProgramSeed[];
}

const subuhWindow = (pt: { subuh: string }) => ({ start: shiftTime(pt.subuh, -80), cutoff: shiftTime(pt.subuh, -20) });
const jumatWindow = (pt: { dzuhur: string }) => ({ start: shiftTime(pt.dzuhur, -180), cutoff: shiftTime(pt.dzuhur, -45) });
const takjilWindow = (pt: { maghrib: string }) => ({ start: shiftTime(pt.maghrib, -150), cutoff: shiftTime(pt.maghrib, -45) });
const eventWindow = (_pt: unknown, t?: string) => ({ start: shiftTime(t ?? "19:00", -240), cutoff: shiftTime(t ?? "19:00", -90) });

const MOSQUES: MosqueSeed[] = [
  {
    slug: "masjid-al-ikhlas-jakarta",
    name: "Masjid Al-Ikhlas",
    country: "Indonesia",
    city: "Jakarta",
    address: "Jl. Tebet Raya No. 12, Tebet, Jakarta Selatan 12820",
    latitude: -6.2297,
    longitude: 106.8537,
    timezone: "Asia/Jakarta",
    prayerMethod: "Kemenag",
    tzLabel: "WIB",
    ramadanOffset: -5,
    inviteCode: "SM-IKHLAS",
    whatsappGroupName: "Dapur Umat Al-Ikhlas",
    phonePrefix: "628",
    donors: ["Ibu Siti Rahmah", "Pak Ahmad Fauzi", "Keluarga Hidayat", "Dewi Lestari", "Rizky Pratama", "Bu Nurhayati", "Hj. Aminah", "Fajar Nugroho", "Warung Bu Tini", "Andi Saputra"],
    programs: [
      {
        programType: "subuh",
        title: "Bubur Ayam Subuh",
        description: "Warm breakfast for jamaah, street sweepers and ojek drivers after Subuh.",
        portionsTarget: 40,
        daysOfWeek: [],
        menus: ["Bubur Ayam Subuh", "Nasi Uduk", "Roti & Teh Manis", "Lontong Sayur"],
        announcement: (c, tz) => `Deliver to the North Gate kitchen counter before ${c} ${tz}. Reusable trays are washed and returned.`,
        window: subuhWindow,
      },
      {
        programType: "jumat",
        title: "Nasi Kotak Jumat",
        description: "Friday lunch boxes shared after Jumat prayer.",
        portionsTarget: 120,
        menus: ["Nasi Kotak Jumat", "Nasi Kebuli", "Nasi Padang", "Ayam Bakar & Lalapan"],
        announcement: (c, tz) => `Deliver to the North Gate kitchen counter before ${c} ${tz}. Please label any dishes containing nuts.`,
        window: jumatWindow,
      },
      {
        programType: "takjil",
        title: "Takjil Buka Bersama",
        description: "Daily iftar takjil for jamaah, students and travellers.",
        portionsTarget: 150,
        menus: ["Kolak Pisang", "Kurma Ajwa", "Es Buah", "Gorengan & Teh Manis", "Bubur Sumsum"],
        announcement: (c, tz) => `Deliver to the North Gate kitchen counter before ${c} ${tz}. Panitia will plate takjil on mosque plates.`,
        window: takjilWindow,
      },
      {
        programType: "event",
        title: "Kajian Akbar & Makan Bersama",
        description: "Monthly grand study circle followed by a communal dinner.",
        portionsTarget: 200,
        eventOffset: 3,
        eventTime: "19:30",
        menus: ["Nasi Kebuli", "Nasi Briyani Kambing", "Snack Box", "Sate Ayam"],
        announcement: (c, tz) => `Deliver to the main hall side entrance before ${c} ${tz}.`,
        window: eventWindow,
      },
    ],
  },
  {
    slug: "masjid-salman-itb-bandung",
    name: "Masjid Salman ITB",
    country: "Indonesia",
    city: "Bandung",
    address: "Jl. Ganesa No. 7, Lb. Siliwangi, Coblong, Bandung 40132",
    latitude: -6.8937,
    longitude: 107.6113,
    timezone: "Asia/Jakarta",
    prayerMethod: "Kemenag",
    tzLabel: "WIB",
    ramadanOffset: -5,
    inviteCode: "SM-SALMAN",
    whatsappGroupName: "Salman Berbagi",
    phonePrefix: "628",
    donors: ["Alumni ITB '98", "Galih Permana", "Teh Rina", "Kang Asep", "Keluarga Wiradinata", "Nadia Putri", "Ust. Ridwan"],
    programs: [
      {
        programType: "subuh",
        title: "Sarapan Mahasiswa",
        description: "Free breakfast for students after Subuh.",
        portionsTarget: 60,
        daysOfWeek: [1, 2, 3, 4, 5],
        menus: ["Nasi Kuning", "Bubur Ayam Subuh", "Lontong Kari", "Roti Bakar"],
        announcement: (c, tz) => `Deliver to the Salman kitchen (behind the library) before ${c} ${tz}.`,
        window: subuhWindow,
      },
      {
        programType: "jumat",
        title: "Jumat Berkah Salman",
        description: "Friday lunch for students and campus workers.",
        portionsTarget: 150,
        menus: ["Nasi Kotak Jumat", "Nasi Timbel", "Nasi Liwet"],
        announcement: (c, tz) => `Deliver to the Salman kitchen (behind the library) before ${c} ${tz}.`,
        window: jumatWindow,
      },
      {
        programType: "takjil",
        title: "Takjil Salman",
        description: "Iftar for students far from home.",
        portionsTarget: 300,
        menus: ["Kolak Pisang", "Kurma", "Es Buah", "Cendol"],
        announcement: (c, tz) => `Deliver to the Salman courtyard tent before ${c} ${tz}.`,
        window: takjilWindow,
      },
    ],
  },
  {
    slug: "masjid-negara-kuala-lumpur",
    name: "Masjid Negara",
    country: "Malaysia",
    city: "Kuala Lumpur",
    address: "Jalan Perdana, Tasik Perdana, 50480 Kuala Lumpur",
    latitude: 3.1419,
    longitude: 101.6918,
    timezone: "Asia/Kuala_Lumpur",
    prayerMethod: "JAKIM",
    tzLabel: "MYT",
    ramadanOffset: -5,
    inviteCode: "SM-NEGARA",
    whatsappGroupName: "Sukarelawan Masjid Negara",
    phonePrefix: "601",
    donors: ["Ahmad Zulkifli", "Nurul Huda", "Keluarga Rahman", "Siti Aisyah", "Haziq Iskandar", "Restoran Pelita"],
    programs: [
      {
        programType: "jumat",
        title: "Jamuan Jumaat",
        description: "Friday meals for congregants and visitors.",
        portionsTarget: 200,
        menus: ["Nasi Lemak", "Nasi Briyani", "Nasi Kotak Jumat"],
        announcement: (c, tz) => `Deliver to the south wing kitchen before ${c} ${tz}.`,
        window: jumatWindow,
      },
      {
        programType: "takjil",
        title: "Bubur Lambuk Ramadan",
        description: "Traditional bubur lambuk for iftar.",
        portionsTarget: 250,
        menus: ["Bubur Lambuk", "Kurma", "Air Sirap", "Kuih Muih"],
        announcement: (c, tz) => `Deliver to the south wing kitchen before ${c} ${tz}.`,
        window: takjilWindow,
      },
      {
        programType: "event",
        title: "Community Iftar for Migrant Workers",
        description: "Shared iftar with migrant worker communities.",
        portionsTarget: 300,
        eventOffset: 5,
        eventTime: "19:15",
        menus: ["Nasi Briyani", "Kurma", "Snack Box"],
        announcement: (c, tz) => `Deliver to the main courtyard before ${c} ${tz}.`,
        window: eventWindow,
      },
    ],
  },
  {
    slug: "east-london-mosque",
    name: "East London Mosque",
    country: "United Kingdom",
    city: "London",
    address: "82-92 Whitechapel Road, London E1 1JQ",
    latitude: 51.5175,
    longitude: -0.0653,
    timezone: "Europe/London",
    prayerMethod: "MWL",
    tzLabel: "GMT",
    ramadanOffset: 62,
    inviteCode: "SM-ELMLDN",
    whatsappGroupName: "ELM Food Volunteers",
    phonePrefix: "447",
    donors: ["Yusuf Rahman", "Aisha Begum", "The Miah Family", "Ibrahim Ali", "Brick Lane Bakery", "Maryam Chowdhury"],
    programs: [
      {
        programType: "subuh",
        title: "Weekend Fajr Breakfast",
        description: "Hot breakfast after Fajr on weekends.",
        portionsTarget: 50,
        daysOfWeek: [0, 6],
        menus: ["Porridge & Dates", "Egg Rolls", "Pastries & Chai"],
        announcement: (c, tz) => `Deliver to the Fieldgate Street entrance before ${c} ${tz}.`,
        window: subuhWindow,
      },
      {
        programType: "jumat",
        title: "Friday Community Lunch",
        description: "Lunch for the homeless and community after Jumu'ah.",
        portionsTarget: 180,
        menus: ["Chicken Biryani", "Lentil Soup & Bread", "Nasi Kotak Jumat"],
        announcement: (c, tz) => `Deliver to the Fieldgate Street entrance before ${c} ${tz}.`,
        window: jumatWindow,
      },
      {
        programType: "takjil",
        title: "Ramadan Iftar Takjil",
        description: "Seasonal iftar programme (archived outside Ramadan).",
        portionsTarget: 400,
        menus: ["Dates & Water", "Samosas"],
        announcement: (c, tz) => `Deliver to the Fieldgate Street entrance before ${c} ${tz}.`,
        window: takjilWindow,
      },
      {
        programType: "event",
        title: "Winter Soup Kitchen",
        description: "Warm soup and bread for rough sleepers.",
        portionsTarget: 120,
        eventOffset: 4,
        eventTime: "18:30",
        menus: ["Lentil Soup & Bread", "Chicken Soup", "Hot Chai"],
        announcement: (c, tz) => `Deliver to the Maryam Centre hall before ${c} ${tz}.`,
        window: eventWindow,
      },
    ],
  },
  {
    slug: "islamic-center-of-southern-california",
    name: "Islamic Center of Southern California",
    country: "United States",
    city: "Los Angeles",
    address: "434 S Vermont Ave, Los Angeles, CA 90020",
    latitude: 34.0672,
    longitude: -118.2917,
    timezone: "America/Los_Angeles",
    prayerMethod: "ISNA",
    tzLabel: "PT",
    ramadanOffset: -4,
    inviteCode: "SM-ICSCLA",
    whatsappGroupName: "ICSC Community Kitchen",
    phonePrefix: "1213",
    donors: ["Omar Siddiqui", "Fatima Khan", "The Hassan Family", "Zaid Abdullah", "Layla Ahmed", "Koreatown Halal Grill"],
    programs: [
      {
        programType: "subuh",
        title: "Fajr Breakfast Circle",
        description: "Weekend breakfast after Fajr.",
        portionsTarget: 40,
        daysOfWeek: [0, 6],
        menus: ["Bagels & Coffee", "Breakfast Burritos", "Oatmeal & Dates"],
        announcement: (c, tz) => `Deliver to the Vermont Ave side door before ${c} ${tz}.`,
        window: subuhWindow,
      },
      {
        programType: "jumat",
        title: "Jumu'ah Lunch",
        description: "Friday lunch for students and neighbours.",
        portionsTarget: 150,
        menus: ["Chicken Shawarma Plates", "Nasi Kotak Jumat", "Falafel Wraps"],
        announcement: (c, tz) => `Deliver to the Vermont Ave side door before ${c} ${tz}.`,
        window: jumatWindow,
      },
      {
        programType: "takjil",
        title: "Iftar Takjil",
        description: "Daily iftar boxes (Ramadan starts one day later here).",
        portionsTarget: 200,
        menus: ["Dates & Water", "Lentil Soup", "Es Buah", "Samosas"],
        announcement: (c, tz) => `Deliver to the Vermont Ave side door before ${c} ${tz}.`,
        window: takjilWindow,
      },
      {
        programType: "event",
        title: "Youth Halaqa Dinner",
        description: "Dinner after the Thursday youth halaqa.",
        portionsTarget: 80,
        eventOffset: 2,
        eventTime: "19:00",
        menus: ["Pizza (halal)", "Chicken Shawarma Plates", "Snack Box"],
        announcement: (c, tz) => `Deliver to the youth hall before ${c} ${tz}.`,
        window: eventWindow,
      },
    ],
  },
];

const PACKAGING_WEIGHTS: string[] = ["reusable", "reusable", "reusable", "biodegradable", "biodegradable", "plastic"];

async function seedPledges(m: Mosque, seed: MosqueSeed, today: string) {
  const sessions = await db
    .select({ s: foodSessionsTable, p: programsTable })
    .from(foodSessionsTable)
    .innerJoin(programsTable, eq(programsTable.id, foodSessionsTable.programId))
    .where(
      and(
        eq(foodSessionsTable.mosqueId, m.id),
        gte(foodSessionsTable.date, addDays(today, -2)),
        lte(foodSessionsTable.date, addDays(today, 7)),
      ),
    );
  const nowLocal = localNow(m.timezone);
  const rows: (typeof pledgesTable.$inferInsert)[] = [];
  for (const { s, p } of sessions) {
    const menus = MOSQUES.find((x) => x.slug === m.slug)!.programs.find((x) => x.programType === p.programType)?.menus ?? ["Nasi Kotak"];
    const isPast = s.date < today;
    const isToday = s.date === today;
    const fill = isPast ? 0.75 + rand() * 0.25 : isToday ? 0.45 + rand() * 0.35 : 0.1 + rand() * 0.4;
    let goal = Math.floor(s.portionsTarget * fill);
    const cutoffPassedToday = isToday && nowLocal.time >= s.dropoffCutoffTime;
    let i = 0;
    while (goal > 0 && i < 14) {
      const portions = Math.min(goal, between(5, Math.max(6, Math.floor(s.portionsTarget / 5))));
      goal -= portions;
      const packaging = pick(PACKAGING_WEIGHTS);
      let status = "pledged";
      if (isPast) status = rand() < 0.92 ? "arrived" : "on_the_way";
      else if (isToday) {
        const r = rand();
        status = cutoffPassedToday ? (r < 0.7 ? "arrived" : r < 0.85 ? "on_the_way" : "pledged") : r < 0.35 ? "arrived" : r < 0.6 ? "on_the_way" : "pledged";
      }
      const daysAgo = diffDaysSafe(today, s.date) + between(1, 3);
      const donor = pick(seed.donors);
      rows.push({
        mosqueId: m.id,
        sessionId: s.id,
        donorName: donor,
        isAnonymous: rand() < 0.2,
        // stable number per donor so repeat donors group on the leaderboard
        donorWhatsapp: `${seed.phonePrefix}${phoneSuffix(donor)}`,
        whatsappOptIn: rand() < 0.8,
        menuItem: pick(menus),
        portions,
        packagingType: packaging,
        ecoPoints: ECO_POINTS[packaging] ?? 0,
        deliveryStatus: status,
        notes: rand() < 0.15 ? "Contains nuts" : null,
        lang: m.country === "Indonesia" ? "id" : "en",
        createdAt: new Date(Date.now() - Math.max(0.1, daysAgo) * 86400000 + between(0, 3600) * 1000),
      });
      i++;
    }
  }
  if (rows.length) await db.insert(pledgesTable).values(rows);
}

function phoneSuffix(name: string): string {
  let h = 7;
  for (const ch of name) h = (h * 31 + ch.charCodeAt(0)) % 89999999;
  return String(10000000 + h);
}

function diffDaysSafe(a: string, b: string) {
  return Math.round((Date.parse(`${a}T00:00:00Z`) - Date.parse(`${b}T00:00:00Z`)) / 86400000);
}

async function seedSurplus(mosques: Map<string, Mosque>) {
  const ikhlas = mosques.get("masjid-al-ikhlas-jakarta")!;
  const negara = mosques.get("masjid-negara-kuala-lumpur")!;
  const elm = mosques.get("east-london-mosque")!;
  const now = Date.now();
  const min = 60_000;

  const mkClaims = async (alertId: number, mosqueId: number, total: number, pickedUp: boolean, baseTime: number) => {
    const names = ["Rafi (student)", "Pak Darto", "Bu Sari", "Ilham", "Yanti", "Joko", "Mbak Wulan", "Arif", "Dimas", "Lina"];
    const roles = ["student", "worker", "family", "other"];
    let left = total;
    let k = 0;
    while (left > 0) {
      const p = Math.min(left, between(1, 3));
      left -= p;
      const [c] = await db
        .insert(surplusClaimsTable)
        .values({
          alertId,
          mosqueId,
          pickupCode: `tmp-${alertId}-${k}`,
          claimantName: names[k % names.length]!,
          role: pick(roles),
          portions: p,
          status: pickedUp || rand() < 0.4 ? "picked_up" : "pending",
          pickedUpAt: pickedUp ? new Date(baseTime + (k + 2) * 3 * min) : null,
          createdAt: new Date(baseTime + k * 2 * min),
        })
        .returning();
      await db.update(surplusClaimsTable).set({ pickupCode: `SM-${200 + c!.id}` }).where(eq(surplusClaimsTable.id, c!.id));
      k++;
    }
  };

  // Active alert ticking on first load
  const [a1] = await db
    .insert(surplusAlertsTable)
    .values({
      mosqueId: ikhlas.id,
      programType: "takjil",
      itemName: "Kolak Pisang & Kurma",
      pickupGate: "North Gate kitchen counter",
      portionsTotal: 30,
      portionsRemaining: 18,
      notes: "Bring your own container if you can.",
      status: "active",
      expiresAt: new Date(now + 25 * min),
      createdAt: new Date(now - 20 * min),
    })
    .returning();
  await mkClaims(a1!.id, ikhlas.id, 12, false, now - 18 * min);

  const [a2] = await db
    .insert(surplusAlertsTable)
    .values({
      mosqueId: negara.id,
      programType: "takjil",
      itemName: "Bubur Lambuk",
      pickupGate: "South wing kitchen door",
      portionsTotal: 40,
      portionsRemaining: 31,
      notes: null,
      status: "active",
      expiresAt: new Date(now + 70 * min),
      createdAt: new Date(now - 10 * min),
    })
    .returning();
  await mkClaims(a2!.id, negara.id, 9, false, now - 8 * min);

  // Past resolved alert
  const [a3] = await db
    .insert(surplusAlertsTable)
    .values({
      mosqueId: ikhlas.id,
      programType: "jumat",
      itemName: "Nasi Kotak Jumat (leftover)",
      pickupGate: "North Gate kitchen counter",
      portionsTotal: 25,
      portionsRemaining: 0,
      notes: null,
      status: "resolved",
      expiresAt: new Date(now - 26 * 3600_000),
      resolvedAt: new Date(now - 26.5 * 3600_000),
      createdAt: new Date(now - 27.5 * 3600_000),
    })
    .returning();
  await mkClaims(a3!.id, ikhlas.id, 25, true, now - 27.4 * 3600_000);

  // Past expired alert
  const [a4] = await db
    .insert(surplusAlertsTable)
    .values({
      mosqueId: elm.id,
      programType: "subuh",
      itemName: "Pastries & Chai after Fajr",
      pickupGate: "Fieldgate Street entrance",
      portionsTotal: 20,
      portionsRemaining: 3,
      notes: null,
      status: "expired",
      expiresAt: new Date(now - 47 * 3600_000),
      createdAt: new Date(now - 48 * 3600_000),
    })
    .returning();
  await mkClaims(a4!.id, elm.id, 17, true, now - 47.9 * 3600_000);
}

export async function seedIfEmpty(): Promise<void> {
  const [{ n }] = (await db.select({ n: sql<number>`count(*)::int` }).from(mosquesTable)) as [{ n: number }];
  if (n > 0) {
    await topUpDemo();
    await ensureMalangMosque();
    return;
  }
  logger.info("Seeding SodaqohMasjid demo data (relative dates)");
  const created = new Map<string, Mosque>();

  for (const s of MOSQUES) {
    const today = localNow(s.timezone).date;
    const [m] = await db
      .insert(mosquesTable)
      .values({
        slug: s.slug,
        name: s.name,
        country: s.country,
        city: s.city,
        address: s.address,
        latitude: s.latitude,
        longitude: s.longitude,
        timezone: s.timezone,
        prayerMethod: s.prayerMethod,
        ramadanStartDate: addDays(today, s.ramadanOffset),
        donationStartDate: addDays(today, s.ramadanOffset - 14),
        takjilStartRamadanDay: 1,
        totalRamadanDays: 30,
        inviteCode: s.inviteCode || generateInviteCode(),
        isVerified: true,
        whatsappGroupName: s.whatsappGroupName,
      })
      .returning();
    created.set(s.slug, m!);
    const pt = computePrayerTimes(m!, today);

    for (const ps of s.programs) {
      const w = ps.window(pt, ps.eventTime);
      const [p] = await db
        .insert(programsTable)
        .values({
          mosqueId: m!.id,
          programType: ps.programType,
          title: ps.title,
          description: ps.description,
          portionsTarget: ps.portionsTarget,
          dropoffStartTime: w.start,
          dropoffCutoffTime: w.cutoff,
          dropoffAnnouncement: ps.announcement(w.cutoff, s.tzLabel),
          daysOfWeek: ps.daysOfWeek ?? [],
          eventDate: ps.eventOffset !== undefined ? addDays(today, ps.eventOffset) : null,
          eventTime: ps.eventTime ?? null,
        })
        .returning();

      // Past sessions for history
      const pastDates: string[] = [];
      if (ps.programType === "subuh") {
        for (const d of [addDays(today, -2), addDays(today, -1)]) {
          if (!ps.daysOfWeek?.length || ps.daysOfWeek.includes(dayOfWeek(d))) pastDates.push(d);
        }
      } else if (ps.programType === "takjil") {
        for (const d of [addDays(today, -2), addDays(today, -1)]) {
          if (ramadanDayFor(m!, d) !== null) pastDates.push(d);
        }
      } else if (ps.programType === "jumat") {
        const back = (dayOfWeek(today) - 5 + 7) % 7 || 7;
        pastDates.push(addDays(today, -back));
      }
      for (const d of pastDates) {
        await db
          .insert(foodSessionsTable)
          .values({
            mosqueId: m!.id,
            programId: p!.id,
            date: d,
            ramadanDay: ramadanDayFor(m!, d),
            portionsTarget: p!.portionsTarget,
            dropoffStartTime: p!.dropoffStartTime,
            dropoffCutoffTime: p!.dropoffCutoffTime,
            dropoffAnnouncement: p!.dropoffAnnouncement,
          })
          .onConflictDoNothing();
      }
    }

    // A completed one-off event yesterday for richer history (Al-Ikhlas)
    if (s.slug === "masjid-al-ikhlas-jakarta") {
      const yesterday = addDays(today, -1);
      const [ev] = await db
        .insert(programsTable)
        .values({
          mosqueId: m!.id,
          programType: "event",
          title: "Maulid Community Dinner",
          description: "Community dinner celebrating the Prophet's birth.",
          portionsTarget: 180,
          dropoffStartTime: "15:00",
          dropoffCutoffTime: "17:30",
          dropoffAnnouncement: "Deliver to the main hall side entrance before 17:30 WIB.",
          daysOfWeek: [],
          eventDate: yesterday,
          eventTime: "19:00",
        })
        .returning();
      await db.insert(foodSessionsTable).values({
        mosqueId: m!.id,
        programId: ev!.id,
        date: yesterday,
        ramadanDay: ramadanDayFor(m!, yesterday),
        portionsTarget: 180,
        dropoffStartTime: "15:00",
        dropoffCutoffTime: "17:30",
        dropoffAnnouncement: ev!.dropoffAnnouncement,
      });
    }

    await ensureSessions(m!, true);
    await seedPledges(m!, s, today);
  }

  // Takmir accounts for Masjid Al-Ikhlas
  const ikhlas = created.get("masjid-al-ikhlas-jakarta")!;
  await db.insert(usersTable).values([
    {
      name: "Ust. Hasan Basri",
      email: DEMO_OWNER_EMAIL,
      passwordHash: hashPassword("demo1234"),
      whatsapp: "6281211110000",
      mosqueId: ikhlas.id,
      role: "owner",
    },
    {
      name: "Fikri Ramadhan",
      email: "panitia@sodaqohmasjid.app",
      passwordHash: hashPassword("demo1234"),
      whatsapp: "6281322220000",
      mosqueId: ikhlas.id,
      role: "staff",
    },
  ]);

  await seedSurplus(created);

  // A few WhatsApp automation log entries (demo mode)
  const recent = await db
    .select()
    .from(pledgesTable)
    .where(and(eq(pledgesTable.mosqueId, ikhlas.id), eq(pledgesTable.whatsappOptIn, true)))
    .limit(4);
  for (const p of recent) {
    await db.insert(notificationLogsTable).values({
      mosqueId: ikhlas.id,
      pledgeId: p.id,
      type: "pledge_confirmation",
      recipientName: p.donorName,
      recipientPhone: p.donorWhatsapp,
      recipientPhoneMasked: maskPhone(p.donorWhatsapp),
      messageBody: `Assalamu'alaikum ${p.donorName},\nJazakallahu khairan atas ikrar sedekah Anda: ${p.portions} porsi ${p.menuItem} di Masjid Al-Ikhlas.\n— SodaqohMasjid`,
      status: "queued_demo",
      createdAt: p.createdAt,
    });
  }
  await ensureMalangMosque();
  logger.info("Seed complete");
}

/**
 * Keep the Malang mosque's coordinates and timezone correct even when the
 * database was seeded before this record existed or was imported incorrectly.
 */
async function ensureMalangMosque(): Promise<void> {
  const all = await db.select().from(mosquesTable);
  let mosque = all.find(
    (m) => m.city.toLowerCase().includes("malang") && m.name.toLowerCase().includes("al mukmin"),
  );
  if (!mosque) {
    const [created] = await db
      .insert(mosquesTable)
      .values({
        slug: "masjid-al-mukmin-malang",
        name: "Masjid Al Mukmin Malang",
        country: "Indonesia",
        city: "Malang",
        address: "Malang, Jawa Timur, Indonesia",
        latitude: -7.9666,
        longitude: 112.6326,
        timezone: "Asia/Jakarta",
        prayerMethod: "Kemenag",
        inviteCode: generateInviteCode(),
        isVerified: true,
        whatsappGroupName: "Takmir Masjid Al Mukmin Malang",
      })
      .returning();
    mosque = created!;
  } else {
    const [corrected] = await db
      .update(mosquesTable)
      .set({
        latitude: -7.9666,
        longitude: 112.6326,
        timezone: "Asia/Jakarta",
      })
      .where(eq(mosquesTable.id, mosque.id))
      .returning();
    mosque = corrected!;
  }

  const activePrograms = await db
    .select()
    .from(programsTable)
    .where(and(eq(programsTable.mosqueId, mosque.id), eq(programsTable.isActive, true)));
  if (activePrograms.length === 0) {
    const today = localNow("Asia/Jakarta").date;
    const prayer = computePrayerTimes(mosque, today);
    const subuhStart = shiftTime(prayer.subuh, -80);
    const subuhCutoff = shiftTime(prayer.subuh, -20);
    const jumatStart = shiftTime(prayer.dzuhur, -180);
    const jumatCutoff = shiftTime(prayer.dzuhur, -45);
    await db.insert(programsTable).values([
      {
        mosqueId: mosque.id,
        programType: "subuh",
        title: "Sarapan Subuh Al Mukmin",
        description: "Sarapan untuk jamaah dan warga sekitar setelah salat Subuh.",
        portionsTarget: 40,
        dropoffStartTime: subuhStart,
        dropoffCutoffTime: subuhCutoff,
        dropoffAnnouncement: `Antar ke dapur masjid sebelum ${subuhCutoff} WIB.`,
        daysOfWeek: [],
      },
      {
        mosqueId: mosque.id,
        programType: "jumat",
        title: "Jumat Berkah Al Mukmin",
        description: "Makan siang Jumat untuk jamaah dan warga sekitar.",
        portionsTarget: 100,
        dropoffStartTime: jumatStart,
        dropoffCutoffTime: jumatCutoff,
        dropoffAnnouncement: `Antar ke dapur masjid sebelum ${jumatCutoff} WIB.`,
        daysOfWeek: [],
      },
    ]);
  }
  await ensureSessions(mosque, true);
  logger.info({ mosqueId: mosque.id }, "Malang mosque timezone and upcoming sessions ensured");
}

/** Keeps the demo lively across restarts: ensures one ticking surplus alert exists. */
async function topUpDemo(): Promise<void> {
  const [{ n }] = (await db
    .select({ n: sql<number>`count(*)::int` })
    .from(surplusAlertsTable)
    .where(and(eq(surplusAlertsTable.status, "active"), sql`${surplusAlertsTable.expiresAt} > now()`))) as [{ n: number }];
  if (n > 0) return;
  const [ikhlas] = await db.select().from(mosquesTable).where(eq(mosquesTable.slug, "masjid-al-ikhlas-jakarta"));
  if (!ikhlas) return;
  await db.insert(surplusAlertsTable).values({
    mosqueId: ikhlas.id,
    programType: "takjil",
    itemName: "Kolak Pisang & Kurma",
    pickupGate: "North Gate kitchen counter",
    portionsTotal: 30,
    portionsRemaining: 30,
    notes: "Bring your own container if you can.",
    status: "active",
    expiresAt: new Date(Date.now() + 25 * 60_000),
  });
  logger.info("Demo top-up: created a fresh active surplus alert");
}
