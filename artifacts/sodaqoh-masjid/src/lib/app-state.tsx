import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useListMosques } from "@workspace/api-client-react";

type Ctx = { mosqueId: number | null; setMosqueId: (id: number) => void };
const AppCtx = createContext<Ctx | null>(null);

export function AppStateProvider({ children }: { children: ReactNode }) {
  const [mosqueId, setState] = useState<number | null>(() => {
    const v = Number(localStorage.getItem("sm.mosque"));
    return v > 0 ? v : null;
  });
  const { data } = useListMosques();
  useEffect(() => {
    if (data && data.length) {
      if (mosqueId == null || !data.some((m) => m.id === mosqueId)) {
        setState(data[0].id);
        localStorage.setItem("sm.mosque", String(data[0].id));
      }
    }
  }, [data, mosqueId]);
  const setMosqueId = useCallback((id: number) => {
    localStorage.setItem("sm.mosque", String(id));
    setState(id);
  }, []);
  return <AppCtx.Provider value={{ mosqueId, setMosqueId }}>{children}</AppCtx.Provider>;
}

export function useAppState() {
  const c = useContext(AppCtx);
  if (!c) throw new Error("no app state");
  return c;
}

export function useRefreshAll() {
  const qc = useQueryClient();
  return useCallback(() => qc.invalidateQueries(), [qc]);
}

export function errMsg(err: unknown, fallback = "Something went wrong"): string {
  const e = err as { data?: { error?: string } | null; message?: string; status?: number } | null;
  return e?.data?.error || e?.message || fallback;
}

export function isForbidden(err: unknown) {
  return (err as { status?: number } | null)?.status === 403;
}

export const COUNTRY_CODES: Record<string, string> = {
  Indonesia: "62",
  Malaysia: "60",
  "United Kingdom": "44",
  UK: "44",
  USA: "1",
  "United States": "1",
};

export const TIMEZONES = [
  "Asia/Jakarta", "Asia/Makassar", "Asia/Jayapura", "Asia/Kuala_Lumpur", "Asia/Singapore",
  "Asia/Riyadh", "Asia/Dubai", "Asia/Karachi", "Asia/Dhaka", "Africa/Cairo", "Europe/Istanbul",
  "Europe/London", "Europe/Paris", "Europe/Berlin", "America/New_York", "America/Chicago",
  "America/Denver", "America/Los_Angeles", "America/Toronto", "Australia/Sydney",
];

export function tzAbbr(tz: string) {
  try {
    const p = new Intl.DateTimeFormat("en-US", { timeZone: tz, timeZoneName: "short" }).formatToParts(new Date());
    return p.find((x) => x.type === "timeZoneName")?.value ?? tz;
  } catch {
    return tz;
  }
}

export async function copyText(s: string) {
  try {
    await navigator.clipboard.writeText(s);
    return true;
  } catch {
    return false;
  }
}
