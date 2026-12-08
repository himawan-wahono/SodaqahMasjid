import { useEffect, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { useQueryClient } from "@tanstack/react-query";
import { Copy, DoorOpen, Hourglass, MessageCircle, Ticket, Users } from "lucide-react";
import {
  useClaimSurplus, useGetSurplusBroadcast, getGetSurplusBroadcastQueryKey,
  type SurplusAlert, type ClaimTicket, type RecipientRole,
} from "@workspace/api-client-react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { useToast } from "@/hooks/use-toast";
import { useI18n } from "@/lib/i18n";
import { copyText, errMsg, useRefreshAll } from "@/lib/app-state";
import { FillBar, Pill, useCountdown } from "@/components/shared";
import { cn } from "@/lib/utils";

function localTime(iso: string, tz: string) {
  try {
    return new Date(iso).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", timeZone: tz });
  } catch {
    return "";
  }
}

export function SurplusCard({ a, onClaim, index = 0, history }: { a: SurplusAlert; onClaim: (a: SurplusAlert) => void; index?: number; history?: boolean }) {
  const { L, e, pl } = useI18n();
  const { label, expired } = useCountdown(a.expiresAt);
  const isLive = a.status === "active" && !expired && !history;
  const status = a.status === "active" && expired ? "expired" : a.status;
  const [bcOpen, setBcOpen] = useState(false);
  return (
    <motion.article
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: Math.min(index, 8) * 0.06 }}
      className={cn("rounded-3xl overflow-hidden border card-lift", isLive ? "border-accent/30 bg-card" : "border-border bg-muted/40")}
      data-testid={`card-surplus-${a.id}`}
    >
      <div className={cn("px-5 py-4 flex items-center justify-between gap-3", isLive ? "golden girih text-primary-foreground" : "bg-muted")}>
        <div className="flex items-center gap-2 text-sm font-semibold">
          {isLive ? <span className="live-dot" /> : <Hourglass className="h-4 w-4 text-muted-foreground" />}
          <span className={isLive ? "" : "text-muted-foreground"}>{isLive ? L("Free food now", "Makanan gratis sekarang") : e(status)}</span>
        </div>
        <AnimatePresence mode="popLayout">
          <motion.div key={isLive ? "live" : "dead"} initial={{ rotateX: 90, opacity: 0 }} animate={{ rotateX: 0, opacity: 1 }} className={cn("font-mono text-2xl font-bold tnum", isLive ? "text-[hsl(40_95%_72%)]" : "text-muted-foreground")} data-testid={`text-countdown-${a.id}`}>
            {isLive ? label : "00:00"}
          </motion.div>
        </AnimatePresence>
      </div>
      <div className="p-5 space-y-4">
        <div>
          <div className="flex flex-wrap gap-1.5 mb-2"><Pill tone="primary">{e(a.programType)}</Pill></div>
          <h3 className="font-display text-2xl font-semibold leading-tight">{a.itemName}</h3>
          <div className="text-sm text-muted-foreground mt-1">{a.mosqueName} · {a.mosqueCity}</div>
        </div>
        <div className="grid grid-cols-2 gap-2 text-sm">
          <div className="rounded-xl bg-secondary/70 p-3"><div className="text-xs text-muted-foreground flex items-center gap-1"><DoorOpen className="h-3 w-3" />{L("Pickup gate", "Gerbang ambil")}</div><div className="font-semibold">{a.pickupGate}</div></div>
          <div className="rounded-xl bg-secondary/70 p-3"><div className="text-xs text-muted-foreground flex items-center gap-1"><Users className="h-3 w-3" />{L("Claimed", "Diklaim")}</div><div className="font-semibold">{pl(a.claimCount, ["claim", "claims"], "klaim")}</div></div>
        </div>
        <div>
          <div className="flex justify-between text-sm mb-1.5"><span className="font-semibold tnum">{pl(a.portionsRemaining, ["portion left", "portions left"], "porsi tersisa")}</span><span className="text-muted-foreground tnum">/ {a.portionsTotal}</span></div>
          <FillBar value={a.portionsRemaining} max={a.portionsTotal} tone="accent" />
        </div>
        {a.notes && <p className="text-sm text-muted-foreground italic">"{a.notes}"</p>}
        {!history && (
          <div className="flex gap-2">
            <Button className="flex-1 h-11 rounded-xl bg-accent hover:bg-accent/90 text-accent-foreground" disabled={!isLive || a.portionsRemaining <= 0} onClick={() => onClaim(a)} data-testid={`button-claim-${a.id}`}>
              <Ticket className="h-4 w-4 mr-2" />{isLive ? (a.portionsRemaining > 0 ? L("Claim a portion", "Ambil porsi") : L("All claimed", "Habis")) : L("Expired", "Kedaluwarsa")}
            </Button>
            <Button variant="outline" className="h-11 rounded-xl" onClick={() => setBcOpen(true)} data-testid={`button-broadcast-${a.id}`} aria-label="WhatsApp broadcast">
              <MessageCircle className="h-4 w-4" />
            </Button>
          </div>
        )}
        {history && a.resolvedAt && <div className="text-xs text-muted-foreground">{L("Resolved at", "Selesai pukul")} {localTime(a.resolvedAt, a.timezone)}</div>}
      </div>
      <BroadcastDialog alertId={bcOpen ? a.id : null} onClose={() => setBcOpen(false)} />
    </motion.article>
  );
}

export function BroadcastDialog({ alertId, onClose }: { alertId: number | null; onClose: () => void }) {
  const { L, lang } = useI18n();
  const { toast } = useToast();
  const id = alertId ?? 0;
  const { data, isLoading } = useGetSurplusBroadcast(id, lang, { query: { enabled: !!alertId, queryKey: getGetSurplusBroadcastQueryKey(id, lang) } });
  const doCopy = async () => {
    if (!data) return;
    const ok = await copyText(data.message);
    toast({ title: ok ? L("Broadcast copied — paste it in your WhatsApp group", "Pesan disalin — tempel di grup WhatsApp") : L("Copy failed", "Gagal menyalin") });
  };
  return (
    <Dialog open={!!alertId} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-md rounded-3xl">
        <DialogHeader>
          <DialogTitle className="font-display text-2xl">{L("WhatsApp Broadcast", "Siaran WhatsApp")}</DialogTitle>
          <DialogDescription>{L("Share this surplus with your community group.", "Bagikan surplus ini ke grup komunitas.")}</DialogDescription>
        </DialogHeader>
        {isLoading || !data ? (
          <div className="h-40 rounded-2xl bg-muted animate-pulse" />
        ) : (
          <pre className="whitespace-pre-wrap font-sans text-sm rounded-2xl bg-[hsl(120_30%_93%)] p-4 max-h-64 overflow-y-auto" data-testid="text-broadcast">{data.message}</pre>
        )}
        <div className="flex gap-2">
          <Button className="flex-1" onClick={doCopy} disabled={!data} data-testid="button-copy-broadcast"><Copy className="h-4 w-4 mr-2" />{L("Copy WhatsApp Broadcast", "Salin Siaran WhatsApp")}</Button>
          {data && (
            <Button variant="outline" asChild><a href={data.waShareLink} target="_blank" rel="noreferrer" data-testid="link-wa-share">{L("Open WhatsApp", "Buka WhatsApp")}</a></Button>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}

const ROLES: RecipientRole[] = ["student", "worker", "family", "other"];

export function ClaimDialog({ alert, onClose }: { alert: SurplusAlert | null; onClose: () => void }) {
  const { L, e, pl } = useI18n();
  const { toast } = useToast();
  const refresh = useRefreshAll();
  const qc = useQueryClient();
  const claim = useClaimSurplus();
  const [name, setName] = useState("");
  const [role, setRole] = useState<RecipientRole>("student");
  const [portions, setPortions] = useState(1);
  const [ticket, setTicket] = useState<ClaimTicket | null>(null);
  const max = Math.max(1, Math.min(3, alert?.portionsRemaining ?? 1));
  const cd = useCountdown(alert?.expiresAt ?? new Date(0).toISOString());

  useEffect(() => {
    if (alert) {
      setTicket(null);
      setPortions(1);
    }
  }, [alert]);

  const submit = () => {
    if (!alert) return;
    if (cd.expired) {
      toast({ title: L("This alert just expired", "Surplus ini baru saja berakhir"), variant: "destructive" });
      return;
    }
    if (!name.trim()) {
      toast({ title: L("Please enter your name", "Masukkan nama Anda"), variant: "destructive" });
      return;
    }
    claim.mutate(
      { alertId: alert.id, data: { claimantName: name.trim(), role, portions: Math.min(portions, max) } },
      {
        onSuccess: (t) => {
          setTicket(t);
          refresh();
          void qc;
        },
        onError: (err) => toast({ title: L("Claim failed", "Gagal mengambil"), description: errMsg(err), variant: "destructive" }),
      },
    );
  };

  return (
    <Dialog open={!!alert} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-md rounded-3xl bg-card">
        <AnimatePresence mode="wait">
          {!ticket ? (
            <motion.div key="f" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="space-y-4">
              <DialogHeader className="text-left">
                <DialogTitle className="font-display text-2xl">{L("Claim Surplus", "Ambil Surplus")}</DialogTitle>
                <DialogDescription>{alert?.itemName} · {alert?.mosqueName} · <span className="font-mono tnum">{cd.label}</span></DialogDescription>
              </DialogHeader>
              <div className="space-y-1.5">
                <Label>{L("Portions", "Porsi")}</Label>
                <div className="flex gap-2">
                  {[1, 2, 3].map((n) => (
                    <button key={n} disabled={n > max} onClick={() => setPortions(n)} className={cn("flex-1 h-14 rounded-2xl border-2 font-display text-2xl font-semibold transition-all disabled:opacity-30", portions === n ? "border-accent bg-accent/10 text-accent" : "border-border")} data-testid={`button-portions-${n}`}>{n}</button>
                  ))}
                </div>
              </div>
              <div className="space-y-1.5">
                <Label>{L("Your name", "Nama Anda")}</Label>
                <Input value={name} onChange={(x) => setName(x.target.value)} data-testid="input-claimant-name" />
              </div>
              <div className="space-y-1.5">
                <Label>{L("I am a", "Saya")}</Label>
                <div className="grid grid-cols-2 gap-2">
                  {ROLES.map((r) => (
                    <button key={r} onClick={() => setRole(r)} className={cn("h-10 rounded-xl border text-sm font-semibold transition-colors", role === r ? "bg-primary text-primary-foreground border-primary" : "border-border hover:border-primary/40")} data-testid={`button-role-${r}`}>{e(r)}</button>
                  ))}
                </div>
              </div>
              <Button className="w-full h-12 rounded-xl bg-accent hover:bg-accent/90" onClick={submit} disabled={claim.isPending || cd.expired} data-testid="button-submit-claim">
                {claim.isPending ? L("Claiming...", "Memproses...") : L(`Claim ${pl(portions, ["portion", "portions"], "")}`, `Ambil ${portions} porsi`)}
              </Button>
            </motion.div>
          ) : (
            <motion.div key="t" initial={{ opacity: 0, y: 20, rotate: -2 }} animate={{ opacity: 1, y: 0, rotate: 0 }} transition={{ type: "spring", stiffness: 220, damping: 20 }} className="space-y-4">
              <DialogHeader className="text-left">
                <DialogTitle className="font-display text-2xl">{L("Your pickup ticket", "Tiket pengambilan")}</DialogTitle>
                <DialogDescription>{L("Show this code at the gate.", "Tunjukkan kode ini di gerbang.")}</DialogDescription>
              </DialogHeader>
              <div className="ticket-edge golden girih text-primary-foreground rounded-2xl p-6 text-center" data-testid="card-ticket">
                <div className="text-xs uppercase tracking-[0.25em] opacity-80">{L("Pickup code", "Kode ambil")}</div>
                <motion.div initial={{ scale: 0.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ delay: 0.15, type: "spring" }} className="font-mono text-5xl font-bold my-3 text-[hsl(40_95%_72%)]" data-testid="text-pickup-code">#{ticket.pickupCode}</motion.div>
                <div className="font-semibold">{ticket.claimantName} · {e(ticket.role)} · {pl(ticket.portions, ["portion", "portions"], "porsi")}</div>
              </div>
              <div className="grid grid-cols-2 gap-2 text-sm">
                <div className="rounded-xl bg-secondary/70 p-3"><div className="text-xs text-muted-foreground">{L("Pickup gate", "Gerbang ambil")}</div><div className="font-semibold">{ticket.alert.pickupGate}</div></div>
                <div className="rounded-xl bg-secondary/70 p-3"><div className="text-xs text-muted-foreground">{L("Before", "Sebelum")}</div><div className="font-semibold tnum">{localTime(ticket.alert.expiresAt, ticket.alert.timezone)}</div></div>
              </div>
              <Button className="w-full" onClick={onClose} data-testid="button-close-ticket">{L("Done", "Selesai")}</Button>
            </motion.div>
          )}
        </AnimatePresence>
      </DialogContent>
    </Dialog>
  );
}
