import { useEffect, useState, type ReactNode } from "react";
import { Link } from "wouter";
import { motion } from "framer-motion";
import { Clock, HandHeart, Lock, Moon, ArrowRight, Leaf, Recycle, Package, RefreshCw } from "lucide-react";
import type { Session, PackagingType } from "@workspace/api-client-react";
import { useI18n } from "@/lib/i18n";
import { tzAbbr } from "@/lib/app-state";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";

export function useNow(interval = 1000) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), interval);
    return () => clearInterval(id);
  }, [interval]);
  return now;
}

export function useCountdown(expiresAt: string) {
  const now = useNow(1000);
  const ms = Math.max(0, new Date(expiresAt).getTime() - now);
  const total = Math.floor(ms / 1000);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const pad = (n: number) => String(n).padStart(2, "0");
  const label = h > 0 ? `${h}:${pad(m)}:${pad(s)}` : `${pad(m)}:${pad(s)}`;
  return { ms, label, expired: ms <= 0 };
}

export function PageTitle({ kicker, title, sub, right }: { kicker?: string; title: string; sub?: string; right?: ReactNode }) {
  return (
    <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between mb-6 rise">
      <div>
        {kicker && <div className="text-[11px] uppercase tracking-[0.22em] text-accent font-semibold mb-2">{kicker}</div>}
        <h1 className="font-display text-3xl sm:text-[2.6rem] leading-[1.05] font-semibold text-foreground">{title}</h1>
        {sub && <p className="mt-2 text-muted-foreground max-w-xl">{sub}</p>}
      </div>
      {right}
    </div>
  );
}

export function FillBar({ value, max, className, tone = "primary" }: { value: number; max: number; className?: string; tone?: "primary" | "accent" }) {
  const pct = max > 0 ? Math.min(100, (value / max) * 100) : 0;
  return (
    <div className={cn("relative h-2.5 rounded-full bg-muted overflow-hidden", className)}>
      <motion.div
        className={cn("absolute inset-y-0 left-0 rounded-full overflow-hidden bar-shine", tone === "primary" ? "bg-primary" : "bg-accent")}
        initial={{ width: 0 }}
        animate={{ width: `${pct}%` }}
        transition={{ duration: 1.1, ease: [0.2, 0.8, 0.2, 1] }}
      />
    </div>
  );
}

export function Pill({ children, tone = "muted", className }: { children: ReactNode; tone?: "muted" | "primary" | "accent" | "danger" | "outline" | "dark"; className?: string }) {
  const tones = {
    muted: "bg-muted text-foreground/80",
    primary: "bg-primary/10 text-primary",
    accent: "bg-accent/12 text-[hsl(28_90%_32%)]",
    danger: "bg-destructive/10 text-destructive",
    outline: "border border-border text-muted-foreground",
    dark: "bg-primary text-primary-foreground",
  } as const;
  return <span className={cn("inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11.5px] font-semibold whitespace-nowrap", tones[tone], className)}>{children}</span>;
}

export function PackagingIcon({ type, className }: { type: PackagingType | null | undefined; className?: string }) {
  if (type === "reusable") return <Recycle className={className} />;
  if (type === "biodegradable") return <Leaf className={className} />;
  return <Package className={className} />;
}

export function PackagingBadge({ type }: { type: PackagingType }) {
  const { e } = useI18n();
  return (
    <Pill tone={type === "reusable" ? "primary" : type === "biodegradable" ? "accent" : "outline"}>
      <PackagingIcon type={type} className="h-3 w-3" />
      {e(type)}
    </Pill>
  );
}

export function SessionCard({ s, onPledge, index = 0, showMosque }: { s: Session; onPledge?: (s: Session) => void; index?: number; showMosque?: boolean }) {
  const { L, e, pl, fmtDate } = useI18n();
  const done = s.status === "completed";
  return (
    <motion.article
      initial={{ opacity: 0, y: 14 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: Math.min(index, 8) * 0.05, duration: 0.45, ease: [0.2, 0.8, 0.2, 1] }}
      className={cn("rounded-2xl border border-card-border bg-card p-5 card-lift flex flex-col gap-4", done && "opacity-80")}
      data-testid={`card-session-${s.id}`}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-1.5 mb-2">
            <Pill tone="primary">{e(s.programType)}</Pill>
            {s.isToday && <Pill tone="accent">{L("Today", "Hari ini")}</Pill>}
            {s.ramadanDay != null && (
              <Pill tone="dark"><Moon className="h-3 w-3" />{L(`Ramadan day ${s.ramadanDay}`, `Ramadan hari ke-${s.ramadanDay}`)}</Pill>
            )}
          </div>
          <Link href={`/sessions/${s.id}`} className="font-display text-xl font-semibold leading-snug hover:text-primary transition-colors" data-testid={`link-session-${s.id}`}>
            {s.title}
          </Link>
          <div className="text-sm text-muted-foreground mt-1">
            {fmtDate(s.date, { weekday: "long", day: "numeric", month: "long" })}
            {showMosque && <> · {s.mosqueName}</>}
          </div>
        </div>
        <div className="text-right shrink-0">
          <div className="font-display text-2xl font-semibold tnum leading-none">{s.serviceTime}</div>
          <div className="text-[11px] text-muted-foreground mt-1">{tzAbbr(s.timezone)}</div>
        </div>
      </div>

      <div className="flex items-center gap-2 text-sm text-foreground/80 bg-secondary/60 rounded-xl px-3 py-2">
        <Clock className="h-4 w-4 text-accent shrink-0" />
        <span>
          {L("Drop-off", "Antar")} <b className="tnum">{s.dropoffStartTime}–{s.dropoffCutoffTime}</b> · {L("cutoff", "batas")} <b className="tnum">{s.dropoffCutoffTime}</b>
        </span>
      </div>

      <div>
        <div className="flex items-baseline justify-between text-sm mb-2">
          <span className="tnum"><b className="text-base">{s.portionsPledged}</b><span className="text-muted-foreground"> / {pl(s.portionsTarget, ["portion", "portions"], "porsi")}</span></span>
          <span className="text-muted-foreground">{pl(s.pledgeCount, ["pledge", "pledges"], "donasi")}</span>
        </div>
        <FillBar value={s.portionsPledged} max={s.portionsTarget} />
        {s.portionsRemaining > 0 && !done && (
          <div className="text-xs text-accent font-semibold mt-2">{L(`${pl(s.portionsRemaining, ["portion", "portions"], "")} still needed`, `Masih butuh ${s.portionsRemaining} porsi`)}</div>
        )}
      </div>

      <SessionAction s={s} onPledge={onPledge} />
    </motion.article>
  );
}

export function SessionAction({ s, onPledge }: { s: Session; onPledge?: (s: Session) => void }) {
  const { L } = useI18n();
  if (s.canPledge && onPledge)
    return (
      <Button onClick={() => onPledge(s)} className="w-full h-11 rounded-xl text-[15px]" data-testid={`button-pledge-${s.id}`}>
        <HandHeart className="h-4 w-4 mr-2" />{L("Pledge Sadaqah", "Janji Sedekah")}
      </Button>
    );
  if (s.status === "completed")
    return <div className="flex items-center justify-center gap-2 h-11 rounded-xl bg-muted text-muted-foreground text-sm font-semibold"><Lock className="h-4 w-4" />{L("Completed", "Selesai")}</div>;
  if (s.status === "cutoff_passed")
    return (
      <div className="rounded-xl border border-dashed border-accent/50 bg-accent/5 p-3 text-sm">
        <div className="font-semibold text-[hsl(28_90%_32%)]">{L("Drop-off cutoff has passed for this slot.", "Batas waktu antar untuk sesi ini sudah lewat.")}</div>
        <Link href="/programs" className="inline-flex items-center gap-1 text-primary font-semibold mt-1">{L("See the next upcoming slot", "Lihat jadwal berikutnya")}<ArrowRight className="h-3.5 w-3.5" /></Link>
      </div>
    );
  if (s.status === "full")
    return <div className="flex items-center justify-center h-11 rounded-xl bg-primary/8 text-primary text-sm font-semibold">{L("Fully pledged — Alhamdulillah", "Sudah penuh — Alhamdulillah")}</div>;
  return null;
}

export function ListSkeleton({ n = 3, h = "h-56" }: { n?: number; h?: string }) {
  return (
    <div className="grid gap-4 md:grid-cols-2">
      {Array.from({ length: n }).map((_, i) => (
        <div key={i} className={cn("rounded-2xl bg-muted/70 animate-pulse", h)} />
      ))}
    </div>
  );
}

export function EmptyState({ icon, title, body, action }: { icon: ReactNode; title: string; body?: string; action?: ReactNode }) {
  return (
    <div className="rounded-3xl border border-dashed border-border bg-card/60 px-6 py-12 text-center flex flex-col items-center rise">
      <div className="arch w-16 h-20 bg-secondary flex items-end justify-center pb-4 text-primary mb-4">{icon}</div>
      <div className="font-display text-xl font-semibold">{title}</div>
      {body && <p className="text-muted-foreground text-sm mt-1.5 max-w-sm">{body}</p>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

export function ErrorState({ onRetry }: { onRetry: () => void }) {
  const { L } = useI18n();
  return (
    <EmptyState
      icon={<RefreshCw className="h-6 w-6" />}
      title={L("Couldn't load this right now", "Gagal memuat data")}
      body={L("The connection to the mosque noticeboard dropped. Try again.", "Koneksi ke papan informasi masjid terputus. Coba lagi.")}
      action={<Button variant="outline" onClick={onRetry} data-testid="button-retry">{L("Retry", "Coba lagi")}</Button>}
    />
  );
}

export function Segmented<const T extends string>({ value, onChange, options, className }: { value: T; onChange: (v: NoInfer<T>) => void; options: { value: NoInfer<T>; label: string }[]; className?: string }) {
  return (
    <div className={cn("inline-flex p-1 rounded-full bg-muted border border-border", className)}>
      {options.map((o) => (
        <button
          key={o.value}
          onClick={() => onChange(o.value)}
          className={cn("relative px-4 py-1.5 text-sm font-semibold rounded-full transition-colors", value === o.value ? "text-primary-foreground" : "text-muted-foreground hover:text-foreground")}
          data-testid={`tab-${o.value}`}
        >
          {value === o.value && <motion.span layoutId={`seg-${options.map((x) => x.value).join("")}`} className="absolute inset-0 rounded-full bg-primary" transition={{ type: "spring", stiffness: 400, damping: 32 }} />}
          <span className="relative">{o.label}</span>
        </button>
      ))}
    </div>
  );
}
