import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { motion, AnimatePresence } from "framer-motion";
import { AlertTriangle, Bell, CheckCircle2, Clock, LogOut, MessageCircle, Soup, Truck, Hourglass } from "lucide-react";
import { useGetAdminDashboard, getGetAdminDashboardQueryKey, useLogout, getGetMeQueryKey, type AuthUser, type AdminDashboard } from "@workspace/api-client-react";
import { Button } from "@/components/ui/button";
import { useI18n } from "@/lib/i18n";
import { tzAbbr } from "@/lib/app-state";
import { ErrorState, FillBar, ListSkeleton, Pill } from "@/components/shared";
import { Panel } from "@/components/takmir/common";
import { PledgesTab, SurplusTab, WhatsappTab } from "@/components/takmir/ops";
import { ProgramsTab, SettingsTab } from "@/components/takmir/admin";
import { cn } from "@/lib/utils";

type Tab = "overview" | "pledges" | "surplus" | "whatsapp" | "programs" | "settings";

export function TakmirDashboard({ user }: { user: AuthUser }) {
  const { L, e } = useI18n();
  const qc = useQueryClient();
  const logout = useLogout();
  const [tab, setTab] = useState<Tab>("overview");
  const mid = user.mosqueId;
  const dash = useGetAdminDashboard(mid, { query: { queryKey: getGetAdminDashboardQueryKey(mid), refetchInterval: 10000 } });
  const isOwner = user.role === "owner";

  const tabs: { v: Tab; l: string }[] = [
    { v: "overview", l: L("Overview", "Ringkasan") },
    { v: "pledges", l: L("Pledges", "Donasi") },
    { v: "surplus", l: L("Surplus", "Surplus") },
    { v: "whatsapp", l: L("WhatsApp Log", "Log WhatsApp") },
    { v: "programs", l: L("Programs & Schedule", "Program & Jadwal") },
    { v: "settings", l: L("Mosque Settings", "Pengaturan Masjid") },
  ];

  return (
    <div>
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-6 rise">
        <div>
          <div className="flex flex-wrap items-center gap-2 mb-2">
            <Pill tone={isOwner ? "accent" : "primary"} className="text-xs">{e(user.role)}</Pill>
            {dash.data && <Pill tone={dash.data.whatsappMode === "live" ? "dark" : "outline"}><MessageCircle className="h-3 w-3" />{e(dash.data.whatsappMode)}</Pill>}
          </div>
          <h1 className="font-display text-3xl sm:text-4xl font-semibold leading-tight">{user.mosqueName}</h1>
          <div className="text-sm text-muted-foreground mt-1">{user.name} · {user.email}</div>
        </div>
        <div className="flex items-center gap-3">
          {dash.data && (
            <div className="text-right">
              <div className="font-display text-3xl font-semibold tnum leading-none">{dash.data.localTime}</div>
              <div className="text-xs text-muted-foreground mt-1">{dash.data.localDate} · {tzAbbr(dash.data.mosque.timezone)}</div>
            </div>
          )}
          <Button variant="outline" className="rounded-full" disabled={logout.isPending} onClick={() => logout.mutate(undefined, { onSuccess: () => { qc.invalidateQueries({ queryKey: getGetMeQueryKey() }); } })} data-testid="button-logout">
            <LogOut className="h-4 w-4 sm:mr-2" /><span className="hidden sm:inline">{L("Logout", "Keluar")}</span>
          </Button>
        </div>
      </div>

      <div className="flex gap-1.5 overflow-x-auto pb-2 mb-6 -mx-4 px-4 sm:mx-0 sm:px-0">
        {tabs.map((t) => (
          <button key={t.v} onClick={() => setTab(t.v)} className={cn("relative shrink-0 px-4 h-10 rounded-full text-sm font-semibold transition-colors", tab === t.v ? "text-primary-foreground" : "text-muted-foreground hover:text-foreground bg-card border border-border")} data-testid={`tab-takmir-${t.v}`}>
            {tab === t.v && <motion.span layoutId="takmir-tab" className="absolute inset-0 rounded-full bg-primary" transition={{ type: "spring", stiffness: 380, damping: 32 }} />}
            <span className="relative">{t.l}</span>
          </button>
        ))}
      </div>

      <AnimatePresence mode="wait">
        <motion.div key={tab} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }} transition={{ duration: 0.22 }}>
          {tab === "overview" && (dash.isLoading ? <ListSkeleton n={4} h="h-32" /> : dash.isError || !dash.data ? <ErrorState onRetry={() => dash.refetch()} /> : <Overview d={dash.data} goto={setTab} />)}
          {tab === "pledges" && <PledgesTab mosqueId={mid} />}
          {tab === "surplus" && <SurplusTab mosqueId={mid} />}
          {tab === "whatsapp" && <WhatsappTab mosqueId={mid} />}
          {tab === "programs" && <ProgramsTab mosqueId={mid} isOwner={isOwner} />}
          {tab === "settings" && <SettingsTab mosqueId={mid} isOwner={isOwner} />}
        </motion.div>
      </AnimatePresence>
    </div>
  );
}

function Overview({ d, goto }: { d: AdminDashboard; goto: (t: Tab) => void }) {
  const { L, e, pl } = useI18n();
  const counters = [
    { k: L("Pending", "Menunggu"), v: d.pendingPledges, icon: Hourglass, tone: "" },
    { k: L("On the way", "Dalam perjalanan"), v: d.onTheWayPledges, icon: Truck, tone: "" },
    { k: L("Arrived today", "Tiba hari ini"), v: d.arrivedToday, icon: CheckCircle2, tone: "" },
    { k: L("OVERDUE", "TERLAMBAT"), v: d.overduePledges, icon: AlertTriangle, tone: d.overduePledges > 0 ? "danger" : "" },
  ];
  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {counters.map((c, i) => (
          <motion.button key={c.k} onClick={() => goto("pledges")} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.05 }}
            className={cn("text-left rounded-3xl p-5 border card-lift", c.tone === "danger" ? "bg-destructive text-destructive-foreground border-transparent" : "bg-card border-card-border")} data-testid={`counter-${i}`}>
            <c.icon className={cn("h-5 w-5 mb-5", c.tone === "danger" ? "" : "text-accent")} />
            <div className="font-display text-4xl font-semibold tnum leading-none">{c.v}</div>
            <div className={cn("text-xs mt-2 font-semibold tracking-wide", c.tone === "danger" ? "opacity-90" : "text-muted-foreground")}>{c.k}</div>
          </motion.button>
        ))}
      </div>
      <div className="grid lg:grid-cols-[1.4fr_1fr] gap-5">
        <Panel title={L("Today's sessions", "Sesi hari ini")} icon={<Clock className="h-5 w-5 text-accent" />} right={<span className="text-sm text-muted-foreground tnum">{d.portionsPledgedToday}/{d.portionsTargetToday}</span>}>
          {!d.todaySessions.length ? <p className="text-sm text-muted-foreground">{L("No sessions today.", "Tidak ada sesi hari ini.")} {pl(d.upcomingSessionCount, ["upcoming session", "upcoming sessions"], "sesi mendatang")}.</p> : (
            <ul className="space-y-4">
              {d.todaySessions.map((s) => (
                <li key={s.id}>
                  <div className="flex justify-between text-sm mb-1.5"><span><Pill tone="primary" className="mr-2">{e(s.programType)}</Pill><b>{s.title}</b></span><span className="tnum text-muted-foreground">{s.portionsPledged}/{s.portionsTarget}</span></div>
                  <FillBar value={s.portionsPledged} max={s.portionsTarget} />
                  <div className="text-xs text-muted-foreground mt-1 tnum">{L("Cutoff", "Batas")} {s.dropoffCutoffTime} · {e(s.status)}</div>
                </li>
              ))}
            </ul>
          )}
        </Panel>
        <Panel title={L("Active surplus", "Surplus aktif")} icon={<Soup className="h-5 w-5 text-accent" />}>
          {!d.activeAlerts.length ? <p className="text-sm text-muted-foreground">{L("No live alerts.", "Tidak ada surplus aktif.")}</p> : (
            <ul className="space-y-2">{d.activeAlerts.map((a) => <li key={a.id} className="flex justify-between text-sm rounded-xl bg-secondary/60 px-3 py-2"><b>{a.itemName}</b><span className="tnum">{a.portionsRemaining}/{a.portionsTotal}</span></li>)}</ul>
          )}
          <div className="mt-4 grid grid-cols-2 gap-2 text-sm">
            <div className="rounded-xl bg-muted p-3"><div className="text-xs text-muted-foreground">{L("Pending pickups", "Menunggu diambil")}</div><b className="tnum text-lg">{d.pendingClaims}</b></div>
            <div className="rounded-xl bg-muted p-3"><div className="text-xs text-muted-foreground flex items-center gap-1"><Bell className="h-3 w-3" />{L("Messages today", "Pesan hari ini")}</div><b className="tnum text-lg">{d.notificationsToday}</b></div>
          </div>
        </Panel>
      </div>
    </div>
  );
}
