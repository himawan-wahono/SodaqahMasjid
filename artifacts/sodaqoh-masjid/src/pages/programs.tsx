import { useState } from "react";
import { Link } from "wouter";
import { CalendarX } from "lucide-react";
import { useListSessions, getListSessionsQueryKey, useGetMosque, getGetMosqueQueryKey, type ProgramType, type Session, type ListSessionsParams } from "@workspace/api-client-react";
import { Button } from "@/components/ui/button";
import { useI18n } from "@/lib/i18n";
import { useAppState } from "@/lib/app-state";
import { EmptyState, ErrorState, ListSkeleton, PageTitle, Segmented, SessionCard } from "@/components/shared";
import { PledgeDialog } from "@/components/pledge-dialog";
import { cn } from "@/lib/utils";

const TYPES: (ProgramType | "all")[] = ["all", "subuh", "jumat", "takjil", "event"];

export default function ProgramsPage() {
  const { L, e } = useI18n();
  const { mosqueId } = useAppState();
  const [view, setView] = useState<"upcoming" | "past">("upcoming");
  const [type, setType] = useState<ProgramType | "all">("all");
  const [pledging, setPledging] = useState<Session | null>(null);
  const mid = mosqueId ?? 0;
  const mosque = useGetMosque(mid, { query: { enabled: !!mid, queryKey: getGetMosqueQueryKey(mid) } });
  const params: ListSessionsParams = { mosqueId: mid, view, ...(type !== "all" ? { programType: type } : {}) };
  const { data, isLoading, isError, refetch } = useListSessions(params, { query: { enabled: !!mid, queryKey: getListSessionsQueryKey(params), refetchInterval: 10000 } });

  return (
    <div>
      <PageTitle
        kicker={mosque.data ? `${mosque.data.name} · ${mosque.data.city}` : L("Your mosque", "Masjid Anda")}
        title={L("Sadaqah programs", "Program sedekah")}
        sub={L("Pick a slot, bring a tray, drop it off before cutoff.", "Pilih jadwal, bawa nampan, antar sebelum batas waktu.")}
        right={<Link href="/" className="text-sm font-semibold text-primary underline underline-offset-4" data-testid="link-change-mosque">{L("Change mosque", "Ganti masjid")}</Link>}
      />
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-6">
        <div className="flex gap-2 overflow-x-auto pb-1 -mx-4 px-4 sm:mx-0 sm:px-0">
          {TYPES.map((t) => (
            <button key={t} onClick={() => setType(t)} className={cn("shrink-0 px-4 h-9 rounded-full border text-sm font-semibold transition-all", type === t ? "bg-foreground text-background border-foreground" : "bg-card border-border text-muted-foreground hover:text-foreground")} data-testid={`chip-type-${t}`}>
              {t === "all" ? L("All", "Semua") : e(t)}
            </button>
          ))}
        </div>
        <Segmented value={view} onChange={setView} options={[{ value: "upcoming", label: L("Upcoming", "Mendatang") }, { value: "past", label: L("Past History", "Riwayat") }]} />
      </div>
      {!mid || isLoading ? <ListSkeleton n={4} /> : isError ? <ErrorState onRetry={() => refetch()} /> : !data?.length ? (
        <EmptyState icon={<CalendarX className="h-6 w-6" />} title={view === "upcoming" ? L("Nothing on the board yet", "Belum ada jadwal") : L("No past sessions", "Belum ada riwayat")} body={L("Try another program type, or choose a different mosque.", "Coba jenis program lain atau pilih masjid lain.")} action={<Button asChild variant="outline"><Link href="/">{L("Browse mosques", "Lihat masjid")}</Link></Button>} />
      ) : (
        <div className="grid gap-4 md:grid-cols-2">{data.map((s, i) => <SessionCard key={s.id} s={s} index={i} onPledge={setPledging} />)}</div>
      )}
      <PledgeDialog session={pledging} onClose={() => setPledging(null)} />
    </div>
  );
}
