import { useState } from "react";
import { Link, useParams } from "wouter";
import { ArrowRight, Megaphone, MapPin, Users, Clock } from "lucide-react";
import { useGetSession, getGetSessionQueryKey, type Session } from "@workspace/api-client-react";
import { Button } from "@/components/ui/button";
import { useI18n } from "@/lib/i18n";
import { tzAbbr } from "@/lib/app-state";
import { EmptyState, ErrorState, FillBar, ListSkeleton, PackagingBadge, Pill, SessionAction } from "@/components/shared";
import { PledgeDialog } from "@/components/pledge-dialog";
import { BackLink } from "@/components/layout";

export default function SessionDetailPage() {
  const { id } = useParams<{ id: string }>();
  const sid = Number(id);
  const { L, e, pl, donor, fmtDate } = useI18n();
  const [pledging, setPledging] = useState<Session | null>(null);
  const { data: s, isLoading, isError, refetch } = useGetSession(sid, { query: { enabled: !!sid, queryKey: getGetSessionQueryKey(sid), refetchInterval: 10000 } });
  if (isLoading) return <ListSkeleton n={2} h="h-64" />;
  if (isError || !s) return <ErrorState onRetry={() => refetch()} />;

  return (
    <div>
      <BackLink href="/programs" label={L("Programs", "Program")} />
      <div className="grid lg:grid-cols-[1.2fr_1fr] gap-6">
        <section className="rounded-3xl border border-card-border bg-card p-6 sm:p-8 rise">
          <div className="flex flex-wrap gap-1.5 mb-3">
            <Pill tone="primary">{e(s.programType)}</Pill>
            {s.isToday && <Pill tone="accent">{L("Today", "Hari ini")}</Pill>}
            {s.ramadanDay != null && <Pill tone="dark">{L(`Ramadan day ${s.ramadanDay}`, `Ramadan hari ke-${s.ramadanDay}`)}</Pill>}
            <Pill tone="outline">{e(s.status)}</Pill>
          </div>
          <h1 className="font-display text-3xl sm:text-4xl font-semibold leading-tight">{s.title}</h1>
          <div className="text-muted-foreground mt-1">{fmtDate(s.date, { weekday: "long", day: "numeric", month: "long", year: "numeric" })}</div>
          <div className="flex items-start gap-1.5 text-sm mt-3"><MapPin className="h-4 w-4 mt-0.5 text-accent shrink-0" /><span><b>{s.mosqueName}</b> · {s.mosqueAddress}</span></div>

          <div className="grid grid-cols-3 gap-2 mt-6">
            <div className="rounded-2xl bg-secondary/70 p-3"><div className="text-[11px] text-muted-foreground uppercase tracking-wider">{L("Service", "Waktu")}</div><div className="font-display text-xl font-semibold tnum">{s.serviceTime}</div></div>
            <div className="rounded-2xl bg-secondary/70 p-3"><div className="text-[11px] text-muted-foreground uppercase tracking-wider">{L("Drop-off", "Antar")}</div><div className="font-display text-xl font-semibold tnum">{s.dropoffStartTime}</div></div>
            <div className="rounded-2xl bg-accent/10 p-3"><div className="text-[11px] text-[hsl(28_80%_32%)] uppercase tracking-wider">{L("Cutoff", "Batas")}</div><div className="font-display text-xl font-semibold tnum text-accent">{s.dropoffCutoffTime}</div></div>
          </div>
          <div className="text-xs text-muted-foreground mt-2 flex items-center gap-1"><Clock className="h-3 w-3" />{L("Times in mosque local time", "Waktu lokal masjid")} ({tzAbbr(s.timezone)})</div>

          <div className="mt-6 rounded-2xl border border-dashed border-primary/30 p-4 flex gap-3">
            <Megaphone className="h-5 w-5 text-primary shrink-0" />
            <div><div className="text-xs font-semibold uppercase tracking-wider text-primary mb-1">{L("Drop-off announcement", "Pengumuman antar")}</div><p className="text-sm">{s.dropoffAnnouncement}</p></div>
          </div>

          <div className="mt-6">
            <div className="flex justify-between items-baseline mb-2"><span className="font-display text-3xl font-semibold tnum">{s.portionsPledged}<span className="text-base text-muted-foreground font-sans"> / {pl(s.portionsTarget, ["portion", "portions"], "porsi")}</span></span><span className="text-sm text-muted-foreground">{pl(s.pledgeCount, ["pledge", "pledges"], "donasi")}</span></div>
            <FillBar value={s.portionsPledged} max={s.portionsTarget} className="h-3.5" />
            {s.portionsRemaining > 0 && <div className="text-sm font-semibold text-accent mt-2">{L(`${pl(s.portionsRemaining, ["portion", "portions"], "")} still needed`, `Masih butuh ${s.portionsRemaining} porsi`)}</div>}
          </div>
          <div className="mt-6"><SessionAction s={s} onPledge={setPledging} /></div>
          {!s.canPledge && s.nextOpenSessionId && (
            <Button asChild variant="outline" className="w-full mt-3 rounded-xl h-11"><Link href={`/sessions/${s.nextOpenSessionId}`} data-testid="link-next-session">{L("Go to the next open slot", "Ke jadwal berikutnya")}<ArrowRight className="h-4 w-4 ml-2" /></Link></Button>
          )}
        </section>

        <section>
          <h2 className="font-display text-2xl font-semibold mb-4 flex items-center gap-2"><Users className="h-5 w-5 text-accent" />{L("Who's bringing what", "Siapa membawa apa")}</h2>
          {!s.donors.length ? (
            <EmptyState icon={<Users className="h-6 w-6" />} title={L("Be the first tray on the table", "Jadilah yang pertama")} body={L("No pledges yet for this session.", "Belum ada donasi untuk sesi ini.")} />
          ) : (
            <ul className="space-y-2.5">
              {s.donors.map((d, i) => (
                <li key={d.id} className="rounded-2xl border border-card-border bg-card p-4 rise" style={{ animationDelay: `${i * 50}ms` }} data-testid={`row-donor-${d.id}`}>
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="font-semibold">{donor(d.donorDisplayName, d.isAnonymous)}</div>
                      <div className="text-sm text-muted-foreground">{d.menuItem} · <span className="tnum">{pl(d.portions, ["portion", "portions"], "porsi")}</span></div>
                    </div>
                    <Pill tone={d.deliveryStatus === "arrived" ? "dark" : d.deliveryStatus === "on_the_way" ? "accent" : "muted"}>{e(d.deliveryStatus)}</Pill>
                  </div>
                  <div className="mt-2 flex items-center gap-2"><PackagingBadge type={d.packagingType} />{d.ecoPoints > 0 && <span className="text-xs font-semibold text-accent tnum">+{d.ecoPoints}</span>}</div>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
      <PledgeDialog session={pledging} onClose={() => setPledging(null)} />
    </div>
  );
}
