import { useState } from "react";
import { motion } from "framer-motion";
import { Award, Cloud, Leaf, Recycle, Soup, Sparkles, Trophy, Utensils, Activity } from "lucide-react";
import { Bar, BarChart, Cell, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import {
  useGetImpactSummary, getGetImpactSummaryQueryKey, useGetImpactBreakdown, getGetImpactBreakdownQueryKey,
  useGetImpactLeaderboard, getGetImpactLeaderboardQueryKey, useGetRecentActivity, getGetRecentActivityQueryKey,
  useGetMosque, getGetMosqueQueryKey,
} from "@workspace/api-client-react";
import { useI18n } from "@/lib/i18n";
import { useAppState } from "@/lib/app-state";
import { EmptyState, ErrorState, ListSkeleton, PageTitle, Pill, Segmented } from "@/components/shared";
import { cn } from "@/lib/utils";

const PACK_COLORS: Record<string, string> = { reusable: "hsl(163 88% 20%)", biodegradable: "hsl(32 95% 44%)", plastic: "hsl(30 10% 70%)" };

export default function ImpactPage() {
  const { L, e, pl, donor, fmtNum } = useI18n();
  const { mosqueId } = useAppState();
  const [scope, setScope] = useState<"mosque" | "global">("mosque");
  const params = scope === "mosque" && mosqueId ? { mosqueId } : {};
  const q = { refetchInterval: 10000 };
  const summary = useGetImpactSummary(params, { query: { ...q, queryKey: getGetImpactSummaryQueryKey(params) } });
  const breakdown = useGetImpactBreakdown(params, { query: { ...q, queryKey: getGetImpactBreakdownQueryKey(params) } });
  const board = useGetImpactLeaderboard(params, { query: { ...q, queryKey: getGetImpactLeaderboardQueryKey(params) } });
  const activity = useGetRecentActivity(params, { query: { ...q, queryKey: getGetRecentActivityQueryKey(params) } });
  const mid = mosqueId ?? 0;
  const mosque = useGetMosque(mid, { query: { enabled: !!mid, queryKey: getGetMosqueQueryKey(mid) } });
  const s = summary.data;

  const stats = s ? [
    { k: L("Total Portions Coordinated", "Total Porsi Terkoordinasi"), v: fmtNum(s.totalPortions), icon: Utensils, big: true },
    { k: L("Single-Use Plastics Saved", "Plastik Sekali Pakai Dihemat"), v: fmtNum(s.plasticsSaved), icon: Recycle },
    { k: L("Food Waste Prevented", "Sampah Makanan Dicegah"), v: `${fmtNum(s.foodWastePreventedKg, 1)} kg`, icon: Leaf },
    { k: L("CO2 Emissions Reduced", "Emisi CO2 Berkurang"), v: `${fmtNum(s.co2ReducedKg, 1)} kg`, icon: Cloud },
    { k: L("Zero-Waste Rate", "Tingkat Nol Sampah"), v: `${fmtNum(s.zeroWasteRate, 1)}%`, icon: Sparkles },
    { k: L("Total Eco Points", "Total Poin Eco"), v: fmtNum(s.totalEcoPoints), icon: Award },
    { k: L("Surplus Portions Rescued", "Porsi Surplus Diselamatkan"), v: fmtNum(s.surplusPortionsRescued), icon: Soup },
  ] : [];

  const byType = (breakdown.data?.byProgramType ?? []).map((x) => ({ name: e(x.programType), portions: x.portions }));
  const byPack = (breakdown.data?.byPackaging ?? []).map((x) => ({ key: x.packagingType, name: e(x.packagingType), value: x.portions }));
  const packTotal = byPack.reduce((a, b) => a + b.value, 0);

  return (
    <div>
      <PageTitle
        kicker={scope === "mosque" ? mosque.data?.name ?? L("Selected Mosque", "Masjid Terpilih") : L(`Across ${s ? pl(s.mosqueCount, ["mosque", "mosques"], "masjid") : "the network"}`, `Di ${s ? s.mosqueCount : ""} masjid`)}
        title={L("Every plate, counted.", "Setiap piring, tercatat.")}
        sub={L("What our jamaah kept out of the bin — and in good hands.", "Apa yang jamaah selamatkan dari tempat sampah.")}
        right={<Segmented value={scope} onChange={setScope} options={[{ value: "mosque", label: L("Selected Mosque", "Masjid Terpilih") }, { value: "global", label: L("Global Network", "Jaringan Global") }]} />}
      />
      {summary.isLoading ? <ListSkeleton n={4} h="h-28" /> : summary.isError ? <ErrorState onRetry={() => summary.refetch()} /> : (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          {stats.map((st, i) => (
            <motion.div key={st.k} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.05 }}
              className={cn("rounded-3xl p-5 border", st.big ? "col-span-2 golden girih text-primary-foreground border-transparent" : "bg-card border-card-border")} data-testid={`stat-${i}`}>
              <st.icon className={cn("h-5 w-5 mb-6", st.big ? "text-[hsl(40_95%_72%)]" : "text-accent")} />
              <div className={cn("font-display font-semibold tnum leading-none", st.big ? "text-5xl" : "text-3xl")}>{st.v}</div>
              <div className={cn("text-xs mt-2", st.big ? "opacity-80" : "text-muted-foreground")}>{st.k}</div>
            </motion.div>
          ))}
        </div>
      )}

      <div className="grid lg:grid-cols-2 gap-4 mt-6">
        <div className="rounded-3xl bg-card border border-card-border p-5">
          <h3 className="font-display text-xl font-semibold mb-4">{L("Portions by program", "Porsi per program")}</h3>
          {byType.length ? (
            <div className="h-60">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={byType} margin={{ left: -20 }}>
                  <XAxis dataKey="name" tick={{ fontSize: 11 }} axisLine={false} tickLine={false} />
                  <YAxis tick={{ fontSize: 11 }} axisLine={false} tickLine={false} />
                  <Tooltip cursor={{ fill: "hsl(36 28% 93%)" }} contentStyle={{ borderRadius: 12, border: "1px solid hsl(36 22% 87%)" }} />
                  <Bar dataKey="portions" radius={[10, 10, 4, 4]} fill="hsl(163 88% 20%)" />
                </BarChart>
              </ResponsiveContainer>
            </div>
          ) : <p className="text-sm text-muted-foreground">{L("No data yet.", "Belum ada data.")}</p>}
        </div>
        <div className="rounded-3xl bg-card border border-card-border p-5">
          <h3 className="font-display text-xl font-semibold mb-4">{L("Packaging split", "Komposisi kemasan")}</h3>
          {packTotal ? (
            <div className="flex items-center gap-4">
              <div className="h-52 w-52 shrink-0">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie data={byPack} dataKey="value" innerRadius={55} outerRadius={90} paddingAngle={3} stroke="none">
                      {byPack.map((p) => <Cell key={p.key} fill={PACK_COLORS[p.key]} />)}
                    </Pie>
                    <Tooltip contentStyle={{ borderRadius: 12 }} />
                  </PieChart>
                </ResponsiveContainer>
              </div>
              <ul className="space-y-3 text-sm flex-1">
                {byPack.map((p) => (
                  <li key={p.key} className="flex items-center gap-2">
                    <span className="h-3 w-3 rounded-full" style={{ background: PACK_COLORS[p.key] }} />
                    <span className="flex-1">{p.name}</span>
                    <b className="tnum">{fmtNum((p.value / packTotal) * 100, 1)}%</b>
                  </li>
                ))}
              </ul>
            </div>
          ) : <p className="text-sm text-muted-foreground">{L("No data yet.", "Belum ada data.")}</p>}
        </div>
      </div>

      <div className="grid lg:grid-cols-[1.1fr_1fr] gap-4 mt-6">
        <section className="rounded-3xl bg-card border border-card-border p-5">
          <h3 className="font-display text-xl font-semibold mb-4 flex items-center gap-2"><Trophy className="h-5 w-5 text-accent" />{L("Top Eco-Donors", "Donatur Eco Teratas")}</h3>
          {board.isLoading ? <ListSkeleton n={1} h="h-40" /> : !board.data?.length ? (
            <EmptyState icon={<Trophy className="h-6 w-6" />} title={L("No donors yet", "Belum ada donatur")} />
          ) : (
            <ol className="space-y-2">
              {board.data.map((d) => (
                <li key={d.rank} className="flex items-center gap-3 rounded-2xl p-3 hover:bg-secondary/50 transition-colors" data-testid={`row-leader-${d.rank}`}>
                  <div className={cn("h-9 w-9 rounded-full flex items-center justify-center font-display font-semibold shrink-0", d.rank === 1 ? "bg-accent text-accent-foreground" : d.rank <= 3 ? "bg-primary text-primary-foreground" : "bg-muted")}>{d.rank}</div>
                  <div className="flex-1 min-w-0">
                    <div className="font-semibold truncate">{donor(d.donorDisplayName, d.isAnonymous)}</div>
                    <div className="text-xs text-muted-foreground tnum">{pl(d.pledgeCount, ["pledge", "pledges"], "donasi")} · {pl(d.portions, ["portion", "portions"], "porsi")}</div>
                    {!!d.badges.length && <div className="flex flex-wrap gap-1 mt-1">{d.badges.map((b) => <Pill key={b} tone={b === "zero_waste_champion" ? "primary" : "accent"} className="text-[10px]">{e(b)}</Pill>)}</div>}
                  </div>
                  <div className="text-right"><div className="font-display text-xl font-semibold text-accent tnum">{fmtNum(d.ecoPoints)}</div><div className="text-[10px] text-muted-foreground">{L("pts", "poin")}</div></div>
                </li>
              ))}
            </ol>
          )}
        </section>
        <section className="rounded-3xl bg-card border border-card-border p-5">
          <h3 className="font-display text-xl font-semibold mb-4 flex items-center gap-2"><Activity className="h-5 w-5 text-primary" />{L("Recent activity", "Aktivitas terbaru")}</h3>
          {!activity.data?.length ? <p className="text-sm text-muted-foreground">{L("Quiet for now.", "Masih sepi.")}</p> : (
            <ul className="relative border-l-2 border-dashed border-border ml-2 space-y-4">
              {activity.data.map((a) => (
                <li key={a.id} className="pl-5 relative" data-testid={`row-activity-${a.id}`}>
                  <span className={cn("absolute -left-[7px] top-1.5 h-3 w-3 rounded-full ring-4 ring-card", a.kind === "pledge" ? "bg-primary" : a.kind === "claim" ? "bg-accent" : "bg-foreground/50")} />
                  <div className="text-sm"><b>{a.kind === "surplus" ? a.mosqueName : donor(a.actorDisplayName, a.isAnonymous)}</b> {e(a.kind)} <b>{a.itemName}</b> · <span className="tnum">{pl(a.portions, ["portion", "portions"], "porsi")}</span></div>
                  <div className="text-xs text-muted-foreground mt-0.5 flex flex-wrap gap-x-2">
                    <span>{a.mosqueName}</span><span>{e(a.programType)}</span>{a.packagingType && <span>{e(a.packagingType)}</span>}
                    <span>{new Date(a.createdAt).toLocaleString(undefined, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}</span>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}
