import { useState } from "react";
import { History, Soup } from "lucide-react";
import { useListSurplusAlerts, getListSurplusAlertsQueryKey, type SurplusAlert } from "@workspace/api-client-react";
import { useI18n } from "@/lib/i18n";
import { useAppState } from "@/lib/app-state";
import { EmptyState, ErrorState, ListSkeleton, PageTitle } from "@/components/shared";
import { ClaimDialog, SurplusCard } from "@/components/surplus";

export default function SurplusPage() {
  const { L } = useI18n();
  const { mosqueId } = useAppState();
  const [claiming, setClaiming] = useState<SurplusAlert | null>(null);
  const ap = { status: "active" as const };
  const hp = { status: "history" as const };
  const active = useListSurplusAlerts(ap, { query: { queryKey: getListSurplusAlertsQueryKey(ap), refetchInterval: 10000 } });
  const history = useListSurplusAlerts(hp, { query: { queryKey: getListSurplusAlertsQueryKey(hp), refetchInterval: 10000 } });
  const list = [...(active.data ?? [])].sort((a, b) => Number(b.mosqueId === mosqueId) - Number(a.mosqueId === mosqueId));

  return (
    <div>
      <PageTitle kicker={L("Surplus Rescue", "Selamatkan Surplus")} title={L("Leftovers, still warm.", "Sisa makanan, masih hangat.")} sub={L("When the kitchen cooks more than the jamaah can eat, it lands here. Claim up to three portions and show your code at the gate.", "Saat dapur memasak lebih dari yang bisa dimakan jamaah, muncul di sini. Ambil hingga tiga porsi dan tunjukkan kode di gerbang.")} />
      {active.isLoading ? <ListSkeleton n={2} h="h-96" /> : active.isError ? <ErrorState onRetry={() => active.refetch()} /> : !list.length ? (
        <EmptyState icon={<Soup className="h-6 w-6" />} title={L("Nothing left over right now", "Belum ada surplus saat ini")} body={L("Alhamdulillah, every plate found a home. Check back after Maghrib or Jumat.", "Alhamdulillah, semua makanan habis. Cek lagi setelah Maghrib atau Jumat.")} />
      ) : (
        <div className="grid gap-5 md:grid-cols-2">{list.map((a, i) => <SurplusCard key={a.id} a={a} index={i} onClaim={setClaiming} />)}</div>
      )}

      <section className="mt-14">
        <h2 className="font-display text-2xl font-semibold mb-4 flex items-center gap-2"><History className="h-5 w-5 text-muted-foreground" />{L("Rescue history", "Riwayat surplus")}</h2>
        {history.isLoading ? <ListSkeleton n={2} h="h-64" /> : !history.data?.length ? (
          <p className="text-sm text-muted-foreground">{L("No past alerts yet.", "Belum ada riwayat.")}</p>
        ) : (
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">{history.data.map((a, i) => <SurplusCard key={a.id} a={a} index={i} onClaim={setClaiming} history />)}</div>
        )}
      </section>
      <ClaimDialog alert={claiming} onClose={() => setClaiming(null)} />
    </div>
  );
}
