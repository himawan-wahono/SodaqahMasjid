import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";

export type LangCode = "en" | "id";

const ENUMS: Record<string, [string, string]> = {
  // program types
  subuh: ["Dawn Meal (Subuh)", "Sedekah Subuh"],
  jumat: ["Friday Meals (Jumat)", "Sedekah Jumat"],
  takjil: ["Ramadan Iftar (Takjil)", "Takjil Ramadan"],
  event: ["Special Event", "Acara Khusus"],
  // packaging
  reusable: ["Reusable / Mosque Plates", "Wadah Pakai Ulang / Piring Masjid"],
  biodegradable: ["Biodegradable / Paper Box", "Ramah Lingkungan / Kotak Kertas"],
  plastic: ["Single-Use Plastic", "Plastik Sekali Pakai"],
  // delivery
  pledged: ["Pledged", "Dijanjikan"],
  on_the_way: ["On the way", "Dalam perjalanan"],
  arrived: ["Arrived", "Sudah tiba"],
  // session status
  open: ["Open", "Dibuka"],
  full: ["Fully pledged", "Sudah penuh"],
  cutoff_passed: ["Cutoff passed", "Batas waktu lewat"],
  completed: ["Completed", "Selesai"],
  // roles
  student: ["Student", "Pelajar / Mahasiswa"],
  worker: ["Worker", "Pekerja"],
  family: ["Family", "Keluarga"],
  other: ["Other", "Lainnya"],
  owner: ["Committee Chair", "Ketua Takmir"],
  staff: ["Committee Member", "Panitia / Relawan"],
  // badges
  zero_waste_champion: ["Zero-Waste Champion", "Juara Nol Sampah"],
  eco_friend: ["Eco Friend", "Sahabat Lingkungan"],
  generous_giver: ["Generous Giver", "Dermawan"],
  regular_donor: ["Regular Donor", "Donatur Rutin"],
  // alert status
  active: ["Live", "Aktif"],
  expired: ["Expired", "Kedaluwarsa"],
  resolved: ["Resolved", "Selesai"],
  // claim status
  pending: ["Awaiting pickup", "Menunggu diambil"],
  picked_up: ["Picked up", "Sudah diambil"],
  // notif
  sent: ["Sent", "Terkirim"],
  queued_demo: ["Demo queue", "Antrian demo"],
  failed: ["Failed", "Gagal"],
  pledge_confirmation: ["Pledge confirmation", "Konfirmasi donasi"],
  reminder: ["Reminder", "Pengingat"],
  auto_reminder: ["Auto reminder", "Pengingat otomatis"],
  surplus_broadcast: ["Surplus broadcast", "Siaran surplus"],
  custom: ["Custom message", "Pesan khusus"],
  live: ["WhatsApp live", "WhatsApp aktif"],
  demo: ["WhatsApp demo mode", "WhatsApp mode demo"],
  // activity
  pledge: ["pledged", "berdonasi"],
  claim: ["claimed", "mengambil"],
  surplus: ["posted surplus", "membagikan surplus"],
};

type Ctx = {
  lang: LangCode;
  setLang: (l: LangCode) => void;
  L: (en: string, id: string) => string;
  e: (key: string | null | undefined) => string;
  pl: (n: number, en: [string, string], id: string) => string;
  donor: (name: string | null | undefined, anon: boolean) => string;
  fmtDate: (ymd: string, opts?: Intl.DateTimeFormatOptions) => string;
  fmtNum: (n: number, digits?: number) => string;
};

const I18nContext = createContext<Ctx | null>(null);

export function I18nProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<LangCode>(() => {
    const s = typeof window !== "undefined" ? localStorage.getItem("sm.lang") : null;
    return s === "id" ? "id" : "en";
  });
  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);
  const setLang = useCallback((l: LangCode) => {
    localStorage.setItem("sm.lang", l);
    setLangState(l);
  }, []);
  const value = useMemo<Ctx>(() => {
    const L = (en: string, id: string) => (lang === "id" ? id : en);
    const locale = lang === "id" ? "id-ID" : "en-GB";
    return {
      lang,
      setLang,
      L,
      e: (key) => {
        if (!key) return "";
        const v = ENUMS[key];
        return v ? v[lang === "id" ? 1 : 0] : key;
      },
      pl: (n, en, id) => `${n.toLocaleString(locale)} ${lang === "id" ? id : n === 1 ? en[0] : en[1]}`,
      donor: (name, anon) =>
        anon || !name ? (lang === "id" ? "Hamba Allah" : "Anonymous (Hamba Allah)") : name,
      fmtDate: (ymd, opts) => {
        const d = new Date(ymd.length <= 10 ? `${ymd}T12:00:00` : ymd);
        if (isNaN(d.getTime())) return ymd;
        return d.toLocaleDateString(locale, opts ?? { weekday: "short", day: "numeric", month: "short" });
      },
      fmtNum: (n, digits = 0) => n.toLocaleString(locale, { maximumFractionDigits: digits }),
    };
  }, [lang, setLang]);
  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n() {
  const c = useContext(I18nContext);
  if (!c) throw new Error("useI18n outside provider");
  return c;
}
