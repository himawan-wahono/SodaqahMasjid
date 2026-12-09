import { useEffect, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Award, CheckCircle2, Lightbulb, MapPin, Clock, ShieldCheck } from "lucide-react";
import { useCreatePledge, useGetMosque, getGetMosqueQueryKey, type Session, type PackagingType, type PledgeConfirmation } from "@workspace/api-client-react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Checkbox } from "@/components/ui/checkbox";
import { Button } from "@/components/ui/button";
import { useToast } from "@/hooks/use-toast";
import { useI18n } from "@/lib/i18n";
import { COUNTRY_CODES, errMsg, useRefreshAll } from "@/lib/app-state";
import { PackagingIcon, Pill } from "@/components/shared";
import { cn } from "@/lib/utils";

const TIERS: { type: PackagingType; points: number }[] = [
  { type: "reusable", points: 50 },
  { type: "biodegradable", points: 25 },
  { type: "plastic", points: 0 },
];

export function PledgeDialog({ session, onClose }: { session: Session | null; onClose: () => void }) {
  const { L, e, lang, fmtDate } = useI18n();
  const { toast } = useToast();
  const refresh = useRefreshAll();
  const create = useCreatePledge();
  const mosqueId = session?.mosqueId ?? 0;
  const { data: mosque } = useGetMosque(mosqueId, { query: { enabled: !!mosqueId, queryKey: getGetMosqueQueryKey(mosqueId) } });
  const cc = mosque ? COUNTRY_CODES[mosque.country] ?? "" : "";

  const [name, setName] = useState("");
  const [anon, setAnon] = useState(false);
  const [phone, setPhone] = useState("");
  const [optIn, setOptIn] = useState(true);
  const [menu, setMenu] = useState("");
  const [portions, setPortions] = useState("10");
  const [pack, setPack] = useState<PackagingType>("reusable");
  const [notes, setNotes] = useState("");
  const [result, setResult] = useState<PledgeConfirmation | null>(null);

  useEffect(() => {
    if (session) {
      setResult(null);
      setPortions(String(Math.min(10, Math.max(1, session.portionsRemaining || 1))));
    }
  }, [session]);
  const submit = () => {
    if (!session) return;
    let digits = phone.replace(/\D/g, "");
    if (cc) {
      // Accept either a local number (0812...) or a pasted full number (+62...),
      // but send exactly one country prefix to the API.
      if (digits.startsWith(cc)) digits = digits.slice(cc.length);
      digits = digits.replace(/^0+/, "");
      digits = `${cc}${digits}`;
    }
    if (!name.trim() || !menu.trim() || digits.length < 8) {
      toast({ title: L("Please complete your name, WhatsApp and menu", "Lengkapi nama, WhatsApp dan menu"), variant: "destructive" });
      return;
    }
    create.mutate(
      { sessionId: session.id, data: { donorName: name.trim(), isAnonymous: anon, donorWhatsapp: digits, whatsappOptIn: optIn, menuItem: menu.trim(), portions: Math.max(1, Number(portions) || 1), packagingType: pack, notes: notes.trim() || undefined, lang } },
      {
        onSuccess: (r) => {
          setResult(r);
          refresh();
        },
        onError: (err) => toast({ title: L("Pledge failed", "Gagal berdonasi"), description: errMsg(err), variant: "destructive" }),
      },
    );
  };

  return (
    <Dialog open={!!session} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-lg max-h-[92dvh] overflow-y-auto rounded-3xl p-0 gap-0 bg-card">
        <AnimatePresence mode="wait">
          {!result ? (
            <motion.div key="form" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0, scale: 0.97 }} className="p-6">
              <DialogHeader className="text-left">
                <div className="text-[11px] uppercase tracking-[0.2em] text-accent font-semibold">{session && e(session.programType)}</div>
                <DialogTitle className="font-display text-2xl">{L("Pledge Sadaqah", "Janji Sedekah")}</DialogTitle>
                <DialogDescription>{session?.title} · {session && fmtDate(session.date)} · {session?.mosqueName}</DialogDescription>
              </DialogHeader>
              <div className="mt-5 space-y-4">
                <div className="space-y-1.5">
                  <Label>{L("Your name", "Nama Anda")}</Label>
                  <Input value={name} onChange={(x) => setName(x.target.value)} placeholder={L("e.g. Ibu Siti Rahmah", "mis. Ibu Siti Rahmah")} data-testid="input-donor-name" />
                </div>
                <label className="flex items-center justify-between gap-3 rounded-xl bg-secondary/60 px-3 py-2.5 cursor-pointer">
                  <span className="text-sm"><b>{L("Display as Hamba Allah / Anonymous", "Tampilkan sebagai Hamba Allah")}</b><br /><span className="text-muted-foreground text-xs">{L("Your name stays hidden on the public list", "Nama Anda disembunyikan di daftar publik")}</span></span>
                  <Switch checked={anon} onCheckedChange={setAnon} data-testid="switch-anonymous" />
                </label>
                <div className="space-y-1.5">
                  <Label>{L("WhatsApp number", "Nomor WhatsApp")}</Label>
                  <div className="flex gap-2">
                    <div className="h-9 px-3 rounded-md border border-input bg-muted flex items-center text-sm font-semibold tnum">+{cc || "··"}</div>
                    <Input inputMode="tel" value={phone} onChange={(x) => setPhone(x.target.value)} placeholder={cc ? "81234567890" : "6281234567890"} data-testid="input-whatsapp" />
                  </div>
                  <p className="text-xs text-muted-foreground flex items-center gap-1"><ShieldCheck className="h-3 w-3" />{L(cc ? "Enter the number without the country code. Only the Mosque Committee sees it." : "Include country code. Only the Mosque Committee sees this number.", cc ? "Masukkan nomor tanpa kode negara. Hanya Takmir yang dapat melihat nomor ini." : "Sertakan kode negara. Hanya Takmir yang dapat melihat nomor ini.")}</p>
                </div>
                <label className="flex items-center gap-2 text-sm cursor-pointer">
                  <Checkbox checked={optIn} onCheckedChange={(v) => setOptIn(v === true)} data-testid="checkbox-optin" />
                  {L("Send me drop-off reminders on WhatsApp", "Kirim pengingat antar via WhatsApp")}
                </label>
                <div className="grid grid-cols-[1fr_110px] gap-3">
                  <div className="space-y-1.5">
                    <Label>{L("Menu", "Menu")}</Label>
                    <Input value={menu} onChange={(x) => setMenu(x.target.value)} placeholder={L("e.g. Nasi Kebuli", "mis. Nasi Kebuli")} data-testid="input-menu" />
                  </div>
                  <div className="space-y-1.5">
                    <Label>{L("Portions", "Porsi")}</Label>
                    <Input type="number" min={1} max={500} value={portions} onChange={(x) => setPortions(x.target.value)} className="tnum" data-testid="input-portions" />
                  </div>
                </div>
                <div className="space-y-2">
                  <Label>{L("Packaging", "Kemasan")}</Label>
                  <div className="grid gap-2">
                    {TIERS.map((t) => (
                      <button
                        key={t.type}
                        type="button"
                        onClick={() => setPack(t.type)}
                        className={cn("flex items-center gap-3 rounded-2xl border-2 p-3 text-left transition-all", pack === t.type ? "border-primary bg-primary/5" : "border-border hover:border-primary/40")}
                        data-testid={`option-packaging-${t.type}`}
                      >
                        <div className={cn("h-10 w-10 rounded-xl flex items-center justify-center shrink-0", pack === t.type ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground")}>
                          <PackagingIcon type={t.type} className="h-5 w-5" />
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="font-semibold text-sm">{e(t.type)}</div>
                          {t.type === "reusable" && <div className="text-xs text-primary font-medium">{e("zero_waste_champion")}</div>}
                        </div>
                        <div className={cn("font-display text-lg font-semibold tnum", t.points ? "text-accent" : "text-muted-foreground")}>+{t.points}</div>
                      </button>
                    ))}
                  </div>
                  <AnimatePresence>
                    {pack === "plastic" && (
                      <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} exit={{ opacity: 0, height: 0 }} className="overflow-hidden">
                        <div className="flex gap-2 rounded-xl bg-accent/10 p-3 text-sm text-[hsl(28_80%_28%)]">
                          <Lightbulb className="h-4 w-4 shrink-0 mt-0.5" />
                          {L("Small tip: bring food in your own containers or borrow the mosque's plates — it keeps the courtyard clean and earns you +50 Eco Points.", "Tips kecil: bawa wadah sendiri atau pinjam piring masjid — halaman tetap bersih dan Anda dapat +50 Poin Eco.")}
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
                <div className="space-y-1.5">
                  <Label>{L("Notes (optional)", "Catatan (opsional)")}</Label>
                  <Textarea rows={2} value={notes} onChange={(x) => setNotes(x.target.value)} data-testid="input-notes" />
                </div>
              </div>
              <Button className="w-full h-12 mt-6 rounded-xl text-base" onClick={submit} disabled={create.isPending} data-testid="button-submit-pledge">
                {create.isPending ? L("Sending...", "Mengirim...") : L("Confirm my pledge", "Konfirmasi donasi")}
              </Button>
            </motion.div>
          ) : (
            <motion.div key="done" initial={{ opacity: 0, scale: 0.96 }} animate={{ opacity: 1, scale: 1 }} transition={{ type: "spring", stiffness: 260, damping: 24 }}>
              <div className="golden girih text-primary-foreground p-6 pb-8 rounded-t-3xl">
                <motion.div initial={{ scale: 0, rotate: -30 }} animate={{ scale: 1, rotate: 0 }} transition={{ type: "spring", delay: 0.1 }}>
                  <CheckCircle2 className="h-12 w-12 text-[hsl(40_95%_70%)]" />
                </motion.div>
                <DialogTitle className="font-display text-3xl mt-3">{L("Jazakallah khairan", "Jazakallah khairan")}</DialogTitle>
                <DialogDescription className="text-primary-foreground/80 mt-1">{L("Your pledge is on the noticeboard. Here is your drop-off card.", "Donasi Anda sudah tercatat. Ini kartu pengantaran Anda.")}</DialogDescription>
              </div>
              <div className="p-6 -mt-4 bg-card rounded-t-3xl relative space-y-4" data-testid="card-dropoff">
                <div className="font-display text-xl font-semibold">{result.dropoff.mosqueName}</div>
                <div className="flex gap-2 text-sm text-muted-foreground"><MapPin className="h-4 w-4 shrink-0 mt-0.5" />{result.dropoff.mosqueAddress}</div>
                <div className="grid grid-cols-2 gap-3">
                  <div className="rounded-xl bg-secondary/70 p-3"><div className="text-xs text-muted-foreground">{L("Date", "Tanggal")}</div><div className="font-semibold">{fmtDate(result.dropoff.date, { weekday: "long", day: "numeric", month: "short" })}</div></div>
                  <div className="rounded-xl bg-secondary/70 p-3"><div className="text-xs text-muted-foreground flex items-center gap-1"><Clock className="h-3 w-3" />{L("Drop-off window", "Waktu antar")}</div><div className="font-semibold tnum">{result.dropoff.dropoffStartTime}–{result.dropoff.dropoffCutoffTime}</div></div>
                </div>
                <div className="text-sm rounded-xl border border-dashed border-primary/30 p-3"><b>{L("Cutoff", "Batas")} {result.dropoff.dropoffCutoffTime}.</b> {result.dropoff.announcement}</div>
                <div className="flex items-center justify-between rounded-2xl bg-accent/10 p-4">
                  <div>
                    <div className="text-xs text-muted-foreground">{L("Eco Points earned", "Poin Eco didapat")}</div>
                    <div className="font-display text-3xl font-semibold text-accent tnum">+{result.ecoPoints}</div>
                  </div>
                  {result.badge && <Pill tone="dark" className="text-xs py-1"><Award className="h-3.5 w-3.5" />{e(result.badge)}</Pill>}
                </div>
                {result.notificationStatus && <div className="text-xs text-muted-foreground">{L("WhatsApp confirmation:", "Konfirmasi WhatsApp:")} {e(result.notificationStatus)}</div>}
                <Button className="w-full h-11 rounded-xl" onClick={onClose} data-testid="button-close-confirmation">{L("Done", "Selesai")}</Button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </DialogContent>
    </Dialog>
  );
}
