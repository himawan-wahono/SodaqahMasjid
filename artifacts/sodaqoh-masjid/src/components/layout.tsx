import { useEffect, useState, type ReactNode } from "react";
import { Link, useLocation } from "wouter";
import { motion, AnimatePresence } from "framer-motion";
import { Building2, CalendarHeart, Soup, Sprout, KeyRound, ChevronRight } from "lucide-react";
import { useListSurplusAlerts, getListSurplusAlertsQueryKey, type SurplusAlert } from "@workspace/api-client-react";
import { useI18n } from "@/lib/i18n";
import { useAppState } from "@/lib/app-state";
import { useCountdown } from "@/components/shared";
import { ClaimDialog } from "@/components/surplus";
import { cn } from "@/lib/utils";

function Logo() {
  const { L } = useI18n();
  return (
    <Link href="/" className="flex items-center gap-2.5 shrink-0" data-testid="link-home">
      <svg viewBox="0 0 40 40" className="h-9 w-9">
        <path d="M6 38V20a14 14 0 0 1 28 0v18z" fill="hsl(163 88% 20%)" />
        <path d="M13 38V24a7 7 0 0 1 14 0v14z" fill="hsl(36 33% 97%)" />
        <circle cx="20" cy="9" r="3" fill="hsl(32 95% 44%)" />
        <path d="M17 30c2-3 4-3 6 0" stroke="hsl(32 95% 44%)" strokeWidth="2" fill="none" strokeLinecap="round" />
      </svg>
      <div className="leading-none">
        <div className="font-display text-[19px] font-semibold text-primary">Sodaqoh<span className="text-accent">Masjid</span></div>
        <div className="text-[10px] tracking-[0.18em] uppercase text-muted-foreground mt-0.5">{L("zero-waste sadaqah", "sedekah masjid nol sampah")}</div>
      </div>
    </Link>
  );
}

function LangToggle() {
  const { lang, setLang } = useI18n();
  return (
    <div className="inline-flex rounded-full border border-border bg-card p-0.5 text-xs font-bold" role="group">
      {(["en", "id"] as const).map((l) => (
        <button key={l} onClick={() => setLang(l)} className={cn("relative px-3 py-1.5 rounded-full transition-colors", lang === l ? "text-primary-foreground" : "text-muted-foreground")} data-testid={`button-lang-${l}`}>
          {lang === l && <motion.span layoutId="lang-pill" className="absolute inset-0 rounded-full bg-primary" />}
          <span className="relative">{l.toUpperCase()}</span>
        </button>
      ))}
    </div>
  );
}

function useNav() {
  const { L } = useI18n();
  return [
    { href: "/", label: L("Mosques", "Masjid"), icon: Building2, match: (p: string) => p === "/" || p.startsWith("/mosques") },
    { href: "/programs", label: L("Programs", "Program"), icon: CalendarHeart, match: (p: string) => p.startsWith("/programs") || p.startsWith("/sessions") },
    { href: "/surplus", label: L("Surplus Rescue", "Selamatkan Surplus"), short: L("Rescue", "Surplus"), icon: Soup, match: (p: string) => p.startsWith("/surplus") },
    { href: "/impact", label: L("Eco Impact", "Dampak Eco"), short: L("Impact", "Dampak"), icon: Sprout, match: (p: string) => p.startsWith("/impact") },
    { href: "/takmir", label: L("Mosque Committee", "Takmir"), short: L("Committee", "Takmir"), icon: KeyRound, match: (p: string) => p.startsWith("/takmir") },
  ];
}

function SurplusBanner() {
  const [loc] = useLocation();
  const { mosqueId } = useAppState();
  const { L, pl } = useI18n();
  const { data } = useListSurplusAlerts({ status: "active" }, { query: { queryKey: getListSurplusAlertsQueryKey({ status: "active" }), refetchInterval: 10000 } });
  const [claiming, setClaiming] = useState<SurplusAlert | null>(null);
  const alerts = (data ?? []).filter((a) => a.status === "active" && new Date(a.expiresAt).getTime() > Date.now() && a.portionsRemaining > 0);
  alerts.sort((a, b) => (a.mosqueId === mosqueId ? -1 : 0) - (b.mosqueId === mosqueId ? -1 : 0));
  const a = alerts[0];
  const hidden = loc.startsWith("/surplus") || !a;
  return (
    <>
      <AnimatePresence>
        {!hidden && a && <BannerInner key={a.id} a={a} onClaim={setClaiming} more={alerts.length - 1} L={L} pl={pl} />}
      </AnimatePresence>
      <ClaimDialog alert={claiming} onClose={() => setClaiming(null)} />
    </>
  );
}

function BannerInner({ a, onClaim, more, L, pl }: { a: SurplusAlert; onClaim: (a: SurplusAlert) => void; more: number; L: (e: string, i: string) => string; pl: (n: number, e: [string, string], i: string) => string }) {
  const { label, expired } = useCountdown(a.expiresAt);
  if (expired) return null;
  return (
    <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden">
      <div className="golden girih text-primary-foreground" data-testid="banner-surplus">
        <div className="max-w-6xl mx-auto px-4 py-2.5 flex items-center gap-3 text-sm">
          <span className="live-dot shrink-0" />
          <div className="min-w-0 flex-1 truncate">
            <b>{a.itemName}</b>
            <span className="opacity-80"> · {a.mosqueName} · {a.pickupGate} · {pl(a.portionsRemaining, ["portion left", "portions left"], "porsi tersisa")}</span>
            {more > 0 && <Link href="/surplus" className="ml-2 underline opacity-80">+{more}</Link>}
          </div>
          <span className="font-mono font-bold tnum text-[hsl(40_95%_72%)]" data-testid="text-banner-countdown">{label}</span>
          <button onClick={() => onClaim(a)} className="shrink-0 rounded-full bg-accent px-3.5 py-1.5 text-xs font-bold hover:brightness-110 transition" data-testid="button-banner-claim">
            {L("Claim", "Ambil")}
          </button>
        </div>
      </div>
    </motion.div>
  );
}

export function Layout({ children }: { children: ReactNode }) {
  const [loc] = useLocation();
  const nav = useNav();
  const { L } = useI18n();
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [loc]);
  return (
    <div className="min-h-[100dvh] flex flex-col">
      <header className="sticky top-0 z-40 bg-background/85 backdrop-blur-md border-b border-border/70">
        <div className="max-w-6xl mx-auto px-4 h-16 flex items-center gap-4">
          <Logo />
          <nav className="hidden sm:flex items-center gap-1 mx-auto bg-card/70 border border-border rounded-full p-1">
            {nav.map((n) => {
              const active = n.match(loc);
              return (
                <Link key={n.href} href={n.href} className={cn("relative px-3.5 py-1.5 text-sm font-semibold rounded-full transition-colors whitespace-nowrap", active ? "text-primary-foreground" : "text-muted-foreground hover:text-foreground")} data-testid={`nav-${n.href.replace("/", "") || "mosques"}`}>
                  {active && <motion.span layoutId="nav-pill" className="absolute inset-0 rounded-full bg-primary" transition={{ type: "spring", stiffness: 380, damping: 32 }} />}
                  <span className="relative">{n.label}</span>
                </Link>
              );
            })}
          </nav>
          <div className="ml-auto sm:ml-0"><LangToggle /></div>
        </div>
        <SurplusBanner />
      </header>
      <motion.main key={loc} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.35 }} className="flex-1 w-full max-w-6xl mx-auto px-4 pt-6 sm:pt-10 pb-32 sm:pb-16">
        {children}
      </motion.main>
      <footer className="hidden sm:block border-t border-border/70 py-6 text-center text-xs text-muted-foreground">
        SodaqohMasjid — <span className="font-display italic">{L("feed the jamaah, waste nothing.", "beri makan jamaah, jangan sisakan sampah.")}</span>
      </footer>
      <nav className="sm:hidden fixed bottom-0 inset-x-0 z-40 bg-card/95 backdrop-blur-md border-t border-border pb-[env(safe-area-inset-bottom)]">
        <div className="grid grid-cols-5">
          {nav.map((n) => {
            const active = n.match(loc);
            const Icon = n.icon;
            return (
              <Link key={n.href} href={n.href} className="relative flex flex-col items-center gap-1 py-2.5 text-[10.5px] font-semibold" data-testid={`bottomnav-${n.href.replace("/", "") || "mosques"}`}>
                {active && <motion.span layoutId="bnav" className="absolute top-0 h-0.5 w-8 rounded-full bg-accent" />}
                <Icon className={cn("h-5 w-5 transition-colors", active ? "text-primary" : "text-muted-foreground")} />
                <span className={active ? "text-primary" : "text-muted-foreground"}>{n.short ?? n.label}</span>
              </Link>
            );
          })}
        </div>
      </nav>
    </div>
  );
}

export function BackLink({ href, label }: { href: string; label: string }) {
  return (
    <Link href={href} className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-primary mb-4" data-testid="link-back">
      <ChevronRight className="h-4 w-4 rotate-180" />{label}
    </Link>
  );
}
