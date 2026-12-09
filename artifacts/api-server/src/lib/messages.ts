// Localized WhatsApp message templates (EN / ID).

export type Lang = "en" | "id";

export function normLang(v: unknown): Lang {
  return v === "id" ? "id" : "en";
}

const PROGRAM_LABELS: Record<Lang, Record<string, string>> = {
  en: {
    subuh: "Dawn Meal (Subuh)",
    jumat: "Friday Meals (Jumat)",
    takjil: "Ramadan Iftar (Takjil)",
    event: "Special Event",
  },
  id: {
    subuh: "Sedekah Subuh",
    jumat: "Sedekah Jumat",
    takjil: "Takjil Ramadan",
    event: "Acara Khusus",
  },
};

export function programLabel(lang: Lang, type: string): string {
  return PROGRAM_LABELS[lang][type] ?? type;
}

function portionsText(lang: Lang, n: number): string {
  if (lang === "id") return `${n} porsi`;
  return `${n} ${n === 1 ? "portion" : "portions"}`;
}

interface PledgeMsgCtx {
  donorName: string;
  portions: number;
  menuItem: string;
  programType: string;
  sessionTitle: string;
  mosqueName: string;
  date: string;
  dropoffStartTime: string;
  dropoffCutoffTime: string;
  announcement: string;
  tzAbbr: string;
}

export function pledgeConfirmationMessage(lang: Lang, c: PledgeMsgCtx): string {
  if (lang === "id") {
    return [
      `Assalamu'alaikum ${c.donorName},`,
      `Jazakallahu khairan atas ikrar sedekah Anda: ${portionsText(lang, c.portions)} ${c.menuItem} untuk ${programLabel(lang, c.programType)} (${c.sessionTitle}) di ${c.mosqueName}, tanggal ${c.date}.`,
      `Waktu antar: ${c.dropoffStartTime}–${c.dropoffCutoffTime} ${c.tzAbbr}.`,
      `Instruksi: ${c.announcement}`,
      `— SodaqohMasjid`,
    ].join("\n");
  }
  return [
    `Assalamu'alaikum ${c.donorName},`,
    `JazakAllahu khairan for your sadaqah pledge: ${portionsText(lang, c.portions)} of ${c.menuItem} for ${programLabel(lang, c.programType)} (${c.sessionTitle}) at ${c.mosqueName} on ${c.date}.`,
    `Drop-off window: ${c.dropoffStartTime}–${c.dropoffCutoffTime} ${c.tzAbbr}.`,
    `Instructions: ${c.announcement}`,
    `— SodaqohMasjid`,
  ].join("\n");
}

export function reminderMessage(lang: Lang, c: PledgeMsgCtx, overdue: boolean): string {
  if (lang === "id") {
    return [
      `Assalamu'alaikum ${c.donorName},`,
      overdue
        ? `Batas waktu antar (${c.dropoffCutoffTime} ${c.tzAbbr}) untuk ${portionsText(lang, c.portions)} ${c.menuItem} di ${c.mosqueName} sudah lewat. Mohon kabari panitia jika Anda masih dalam perjalanan.`
        : `Pengingat lembut: ${portionsText(lang, c.portions)} ${c.menuItem} untuk ${programLabel(lang, c.programType)} di ${c.mosqueName} mohon diantar sebelum ${c.dropoffCutoffTime} ${c.tzAbbr} (${c.date}).`,
      `Instruksi: ${c.announcement}`,
      `Jazakallahu khairan.`,
    ].join("\n");
  }
  return [
    `Assalamu'alaikum ${c.donorName},`,
    overdue
      ? `The drop-off cutoff (${c.dropoffCutoffTime} ${c.tzAbbr}) for your ${portionsText(lang, c.portions)} of ${c.menuItem} at ${c.mosqueName} has passed. Please let the Takmir know if you are still on the way.`
      : `A gentle reminder: please deliver your ${portionsText(lang, c.portions)} of ${c.menuItem} for ${programLabel(lang, c.programType)} at ${c.mosqueName} before ${c.dropoffCutoffTime} ${c.tzAbbr} (${c.date}).`,
    `Instructions: ${c.announcement}`,
    `JazakAllahu khairan.`,
  ].join("\n");
}

interface SurplusMsgCtx {
  mosqueName: string;
  mosqueAddress: string;
  itemName: string;
  portionsRemaining: number;
  pickupGate: string;
  deadline: string;
  tzAbbr: string;
  notes: string | null;
  link: string | null;
}

export function surplusBroadcastMessage(lang: Lang, c: SurplusMsgCtx): string {
  if (lang === "id") {
    return [
      `*MAKANAN GRATIS — Surplus Rescue*`,
      `${c.mosqueName}`,
      ``,
      `${c.itemName}: tersisa ${portionsText(lang, c.portionsRemaining)}`,
      `Ambil di: ${c.pickupGate}`,
      `Alamat: ${c.mosqueAddress}`,
      `Batas waktu: ${c.deadline} ${c.tzAbbr}`,
      ...(c.notes ? [`Catatan: ${c.notes}`] : []),
      ``,
      `Untuk pelajar, pekerja, keluarga, dan siapa saja yang membutuhkan. Klaim porsi Anda & tunjukkan kode ambil:`,
      ...(c.link ? [c.link] : []),
    ].join("\n");
  }
  return [
    `*FREE FOOD — Surplus Rescue*`,
    `${c.mosqueName}`,
    ``,
    `${c.itemName}: ${portionsText(lang, c.portionsRemaining)} left`,
    `Pickup at: ${c.pickupGate}`,
    `Address: ${c.mosqueAddress}`,
    `Available until: ${c.deadline} ${c.tzAbbr}`,
    ...(c.notes ? [`Note: ${c.notes}`] : []),
    ``,
    `Open to students, workers, families and anyone in need. Claim your portions and show your pickup code:`,
    ...(c.link ? [c.link] : []),
  ].join("\n");
}
