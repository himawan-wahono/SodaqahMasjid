import { useEffect, useState } from "react";
import { useParams } from "wouter";
import { Archive, BadgeCheck, CalendarX, MapPin, Moon } from "lucide-react";
import {
  useGetMosque, getGetMosqueQueryKey, useListSessions, getListSessionsQueryKey, useListMosquePrograms, getListMosqueProgramsQueryKey,
  useListSurplusAlerts, getListSurplusAlertsQueryKey, type Session, type SurplusAlert,
} from "@workspace/api-client-react";
import { useI18n } from "@/lib/i18n";
import { useAppState, tzAbbr } from "@/lib/app-state";
import { EmptyState, ErrorState, ListSkeleton, Pill, Segmented, SessionCard } from "@/components/shared";
import { PledgeDialog } from "@/components/pledge-dialog";
import { ClaimDialog, SurplusCard } from "@/components/surplus";
import { BackLink } from "@/components/layout";

export default function MosqueDetailPage() {
  const { id } = useParams<{ id: string }>();
  const mid = Number(id);
  const { L, e, pl } = useI18n();
  const { setMosqueId } = useAppState();
  const [view, setView] = useState<"upcoming" | "past">("upcoming");
  const [pledging, setPledging] = useState<Session | null>(null);
  const [claiming, setClaiming] = useState<SurplusAlert | null>(null);
  useEffect(() => { if (mid) setMosqueId(mid); }, [mid, setMosqueId]);

  const mosque = useGetMosque(mid, { query: { enabled: !!mid, queryKey: getGetMosqueQueryKey(mid), refetchInterval: 10000 } });
  const sp = { mosqueId: mid, view };
  const sessions = useListSessions(sp, { query: { enabled: !!mid, queryKey: getListSessionsQueryKey(sp), refetchInterval: 10000 } });
  const programs = useListMosquePrograms(mid, { query: { enabled: !!mid, queryKey: getListMosqueProgramsQueryKey(mid) } });
  const ap = { mosqueId: mid, status: "active" as const };
  const alerts = useListSurplusAlerts(ap, { query: { enabled: !!mid, queryKey: getListSurplusAlertsQueryKey(ap), refetchInterval: 10000 } });

  if (mosque.isLoading) return <ListSkeleton n={2} h="h-64" />;
  if (mosque.isError || !mosque.data) return <ErrorState onRetry={() => mosque.refetch()} />;
  const m = mosque.data;

  return (
    <div>
      <BackLink href="/" label={L("All mosques", "Semua masjid")} />
      <section className="rounded-[2rem] golden girih text-primary-foreground p-6 sm:p-10 mb-8 rise">
        <div className="flex flex-wrap gap-1.5 mb-3">
          {m.isVerified && <Pill className="bg-white/15 text-primary-foreground"><BadgeCheck className="h-3 w-3" />{L("Verified", "Terverifikasi")}</Pill>}
          {m.isRamadan && m.ramadanDay != null && <Pill className="bg-accent text-accent-foreground"><Moon className="h-3 w-3" />{L(`Ramadan day ${m.ramadanDay}`, `Ramadan hari ke-${m.ramadanDay}`)}</Pill>}
        </div>
        <h1 className="font-display text-3xl sm:text-5xl font-semibold leading-tight">{m.name}</h1>
        <div className="flex items-start gap-1.5 mt-2 text-primary-foreground/80 text-sm"><MapPin className="h-4 w-4 mt-0.5 shrink-0" />{m.address}, {m.city}, {m.country}</div>
        <div className="mt-6 grid grid-cols-2 sm:grid-cols-4 gap-2">
          {([[L("Local time", "Waktu lokal"), m.localTime], ["Subuh", m.prayerTimes.subuh], ["Dzuhur", m.prayerTimes.dzuhur], ["Maghrib", m.prayerTimes.maghrib]] as const).map(([k, v], i) => (
            <div key={k} className={i === 0 ? "rounded-2xl bg-accent/90 p-3" : "rounded-2xl bg-white/10 p-3"}>
              <div className="text-[11px] uppercase tracking-wider opacity-80">{k}</div>
              <div className="font-display text-2xl font-semibold tnum">{v}</div>
            </div>
          ))}
        </div>
        <div className="text-xs opacity-70 mt-3">{m.timezone} · {tzAbbr(m.timezone)} · {m.prayerMethod}</div>
      </section>

      {!!alerts.data?.length && (
        <section className="mb-10">
          <h2 className="font-display text-2xl font-semibold mb-4">{L("Free food right now", "Makanan gratis sekarang")}</h2>
          <div className="grid gap-4 md:grid-cols-2">{alerts.data.map((a, i) => <SurplusCard key={a.id} a={a} index={i} onClaim={setClaiming} />)}</div>
        </section>
      )}

      <section className="mb-10">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <h2 className="font-display text-2xl font-semibold">{L("Sessions", "Sesi")}</h2>
          <Segmented value={view} onChange={setView} options={[{ value: "upcoming", label: L("Today & Upcoming", "Hari ini & Mendatang") }, { value: "past", label: L("Past History", "Riwayat") }]} />
        </div>
        {sessions.isLoading ? <ListSkeleton n={2} /> : sessions.isError ? <ErrorState onRetry={() => sessions.refetch()} /> : !sessions.data?.length ? (
          <EmptyState icon={<CalendarX className="h-6 w-6" />} title={view === "upcoming" ? L("No sessions scheduled yet", "Belum ada sesi terjadwal") : L("No history yet", "Belum ada riwayat")} />
        ) : (
          <div className="grid gap-4 md:grid-cols-2">{sessions.data.map((s, i) => <SessionCard key={s.id} s={s} index={i} onPledge={setPledging} />)}</div>
        )}
      </section>

      <section>
        <h2 className="font-display text-2xl font-semibold mb-4">{L("Programs", "Program")}</h2>
        {programs.isLoading ? <ListSkeleton n={2} h="h-28" /> : (
          <div className="grid gap-3 md:grid-cols-2">
            {(programs.data ?? []).map((p) => (
              <div key={p.id} className={p.isArchived ? "rounded-2xl border border-dashed border-border p-4 bg-muted/40" : "rounded-2xl border border-card-border bg-card p-4"} data-testid={`card-program-${p.id}`}>
                <div className="flex items-center gap-1.5 mb-1.5">
                  <Pill tone={p.isArchived ? "outline" : "primary"}>{e(p.programType)}</Pill>
                  {p.isArchived && <Pill tone="outline"><Archive className="h-3 w-3" />{p.programType === "takjil" ? L("Archived · off-season", "Diarsipkan · di luar Ramadan") : L("Archived", "Diarsipkan")}</Pill>}
                </div>
                <div className="font-display text-lg font-semibold">{p.title}</div>
                {p.description && <p className="text-sm text-muted-foreground mt-1">{p.description}</p>}
                <div className="text-xs text-muted-foreground mt-2 tnum">{L("Drop-off", "Antar")} {p.dropoffStartTime}–{p.dropoffCutoffTime} · {L("target", "target")} {pl(p.portionsTarget, ["portion", "portions"], "porsi")}</div>
              </div>
            ))}
          </div>
        )}
      </section>
      <PledgeDialog session={pledging} onClose={() => setPledging(null)} />
      <ClaimDialog alert={claiming} onClose={() => setClaiming(null)} />
    </div>
  );
}
