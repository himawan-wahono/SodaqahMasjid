import {
  pgTable,
  serial,
  text,
  integer,
  boolean,
  doublePrecision,
  timestamp,
  date,
  uniqueIndex,
  index,
} from "drizzle-orm/pg-core";

export const mosquesTable = pgTable("mosques", {
  id: serial("id").primaryKey(),
  slug: text("slug").notNull().unique(),
  name: text("name").notNull(),
  country: text("country").notNull(),
  city: text("city").notNull(),
  address: text("address").notNull(),
  latitude: doublePrecision("latitude").notNull(),
  longitude: doublePrecision("longitude").notNull(),
  timezone: text("timezone").notNull(),
  prayerMethod: text("prayer_method").notNull(),
  subuhOverride: text("subuh_override"),
  dzuhurOverride: text("dzuhur_override"),
  maghribOverride: text("maghrib_override"),
  ramadanStartDate: date("ramadan_start_date", { mode: "string" }),
  donationStartDate: date("donation_start_date", { mode: "string" }),
  takjilStartRamadanDay: integer("takjil_start_ramadan_day").notNull().default(1),
  totalRamadanDays: integer("total_ramadan_days").notNull().default(30),
  inviteCode: text("invite_code").notNull(),
  isVerified: boolean("is_verified").notNull().default(false),
  whatsappWebhookUrl: text("whatsapp_webhook_url"),
  whatsappGroupName: text("whatsapp_group_name"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});
export type Mosque = typeof mosquesTable.$inferSelect;

export const usersTable = pgTable("users", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  email: text("email").notNull().unique(),
  passwordHash: text("password_hash").notNull(),
  whatsapp: text("whatsapp"),
  mosqueId: integer("mosque_id")
    .notNull()
    .references(() => mosquesTable.id, { onDelete: "cascade" }),
  role: text("role").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});
export type User = typeof usersTable.$inferSelect;

export const authSessionsTable = pgTable("auth_sessions", {
  token: text("token").primaryKey(),
  userId: integer("user_id")
    .notNull()
    .references(() => usersTable.id, { onDelete: "cascade" }),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
});

export const programsTable = pgTable("programs", {
  id: serial("id").primaryKey(),
  mosqueId: integer("mosque_id")
    .notNull()
    .references(() => mosquesTable.id, { onDelete: "cascade" }),
  programType: text("program_type").notNull(),
  title: text("title").notNull(),
  description: text("description"),
  isActive: boolean("is_active").notNull().default(true),
  portionsTarget: integer("portions_target").notNull(),
  dropoffStartTime: text("dropoff_start_time").notNull(),
  dropoffCutoffTime: text("dropoff_cutoff_time").notNull(),
  dropoffAnnouncement: text("dropoff_announcement").notNull(),
  daysOfWeek: integer("days_of_week").array().notNull().default([]),
  eventDate: date("event_date", { mode: "string" }),
  eventTime: text("event_time"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});
export type Program = typeof programsTable.$inferSelect;

export const foodSessionsTable = pgTable(
  "food_sessions",
  {
    id: serial("id").primaryKey(),
    mosqueId: integer("mosque_id")
      .notNull()
      .references(() => mosquesTable.id, { onDelete: "cascade" }),
    programId: integer("program_id")
      .notNull()
      .references(() => programsTable.id, { onDelete: "cascade" }),
    date: date("date", { mode: "string" }).notNull(),
    portionsTarget: integer("portions_target").notNull(),
    dropoffStartTime: text("dropoff_start_time").notNull(),
    dropoffCutoffTime: text("dropoff_cutoff_time").notNull(),
    dropoffAnnouncement: text("dropoff_announcement").notNull(),
    ramadanDay: integer("ramadan_day"),
  },
  (t) => [
    uniqueIndex("food_sessions_program_date_idx").on(t.programId, t.date),
    index("food_sessions_mosque_date_idx").on(t.mosqueId, t.date),
  ],
);
export type FoodSession = typeof foodSessionsTable.$inferSelect;

export const pledgesTable = pgTable(
  "pledges",
  {
    id: serial("id").primaryKey(),
    mosqueId: integer("mosque_id")
      .notNull()
      .references(() => mosquesTable.id, { onDelete: "cascade" }),
    sessionId: integer("session_id")
      .notNull()
      .references(() => foodSessionsTable.id, { onDelete: "cascade" }),
    donorName: text("donor_name").notNull(),
    isAnonymous: boolean("is_anonymous").notNull().default(false),
    donorWhatsapp: text("donor_whatsapp").notNull(),
    whatsappOptIn: boolean("whatsapp_opt_in").notNull().default(false),
    menuItem: text("menu_item").notNull(),
    portions: integer("portions").notNull(),
    packagingType: text("packaging_type").notNull(),
    ecoPoints: integer("eco_points").notNull().default(0),
    deliveryStatus: text("delivery_status").notNull().default("pledged"),
    notes: text("notes"),
    lang: text("lang").notNull().default("en"),
    lastRemindedAt: timestamp("last_reminded_at", { withTimezone: true }),
    autoRemindedAt: timestamp("auto_reminded_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("pledges_session_idx").on(t.sessionId)],
);
export type Pledge = typeof pledgesTable.$inferSelect;

export const surplusAlertsTable = pgTable("surplus_alerts", {
  id: serial("id").primaryKey(),
  mosqueId: integer("mosque_id")
    .notNull()
    .references(() => mosquesTable.id, { onDelete: "cascade" }),
  programType: text("program_type").notNull(),
  itemName: text("item_name").notNull(),
  pickupGate: text("pickup_gate").notNull(),
  portionsTotal: integer("portions_total").notNull(),
  portionsRemaining: integer("portions_remaining").notNull(),
  notes: text("notes"),
  status: text("status").notNull().default("active"),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  resolvedAt: timestamp("resolved_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});
export type SurplusAlert = typeof surplusAlertsTable.$inferSelect;

export const surplusClaimsTable = pgTable("surplus_claims", {
  id: serial("id").primaryKey(),
  alertId: integer("alert_id")
    .notNull()
    .references(() => surplusAlertsTable.id, { onDelete: "cascade" }),
  mosqueId: integer("mosque_id")
    .notNull()
    .references(() => mosquesTable.id, { onDelete: "cascade" }),
  pickupCode: text("pickup_code").notNull().unique(),
  claimantName: text("claimant_name").notNull(),
  role: text("role").notNull(),
  portions: integer("portions").notNull(),
  status: text("status").notNull().default("pending"),
  pickedUpAt: timestamp("picked_up_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});
export type SurplusClaim = typeof surplusClaimsTable.$inferSelect;

export const notificationLogsTable = pgTable("notification_logs", {
  id: serial("id").primaryKey(),
  mosqueId: integer("mosque_id")
    .notNull()
    .references(() => mosquesTable.id, { onDelete: "cascade" }),
  pledgeId: integer("pledge_id"),
  type: text("type").notNull(),
  recipientName: text("recipient_name").notNull(),
  recipientPhone: text("recipient_phone").notNull(),
  recipientPhoneMasked: text("recipient_phone_masked").notNull(),
  messageBody: text("message_body").notNull(),
  status: text("status").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});
export type NotificationLog = typeof notificationLogsTable.$inferSelect;
