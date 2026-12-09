import { useEffect, useRef, useState } from "react";
import { Copy, Lock, Pencil, Plus, RefreshCw, Users, CalendarClock } from "lucide-react";
import {
  useListMosquePrograms, getListMosqueProgramsQueryKey, useCreateProgram, useUpdateProgram, useUpdateSession,
  useListSessions, getListSessionsQueryKey, useGetMosqueSettings, getGetMosqueSettingsQueryKey, useUpdateMosqueSettings,
  useRegenerateInviteCode, useListStaff, getListStaffQueryKey,
  type Program, type ProgramType, type Session, type PrayerMethod, type MosqueSettingsUpdate,
} from "@workspace/api-client-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useToast } from "@/hooks/use-toast";
import { useI18n } from "@/lib/i18n";
import { copyText, errMsg, isForbidden, TIMEZONES, useRefreshAll } from "@/lib/app-state";
import { ErrorState, ListSkeleton, Pill } from "@/components/shared";
import { Field, Panel, PRAYER_METHODS } from "@/components/takmir/common";
import { cn } from "@/lib/utils";

function useOps() {
  const { toast } = useToast();
  const { L } = useI18n();
  const refresh = useRefreshAll();
  return {
    fail: (err: unknown) => toast({ title: isForbidden(err) ? L("Committee Chair only", "Hanya Ketua Takmir") : L("Action failed", "Aksi gagal"), description: errMsg(err), variant: "destructive" }),
    ok: (title: string) => { toast({ title }); refresh(); },
  };
}

function ReadOnlyNote() {
  const { L } = useI18n();
  return <div className="flex items-center gap-2 rounded-2xl bg-muted px-4 py-3 text-sm text-muted-foreground mb-4"><Lock className="h-4 w-4" />{L("Read-only: only the Committee Chair can edit this.", "Hanya baca: hanya Ketua Takmir yang dapat mengubah.")}</div>;
}

const DAYS_EN = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const DAYS_ID = ["Min", "Sen", "Sel", "Rab", "Kam", "Jum", "Sab"];

type ProgForm = { programType: ProgramType; title: string; description: string; portionsTarget: string; dropoffStartTime: string; dropoffCutoffTime: string; dropoffAnnouncement: string; daysOfWeek: number[]; eventDate: string; eventTime: string };
const emptyProg: ProgForm = { programType: "subuh", title: "", description: "", portionsTarget: "40", dropoffStartTime: "03:30", dropoffCutoffTime: "04:15", dropoffAnnouncement: "", daysOfWeek: [1, 4], eventDate: "", eventTime: "" };

function ProgramDialog({ mosqueId, program, open, onClose }: { mosqueId: number; program: Program | null; open: boolean; onClose: () => void }) {
  const { L, lang, e } = useI18n();
  const ops = useOps();
  const create = useCreateProgram();
  const update = useUpdateProgram();
  const [f, setF] = useState<ProgForm>(emptyProg);
  useEffect(() => {
    if (!open) return;
    setF(program ? { programType: program.programType, title: program.title, description: program.description ?? "", portionsTarget: String(program.portionsTarget), dropoffStartTime: program.dropoffStartTime, dropoffCutoffTime: program.dropoffCutoffTime, dropoffAnnouncement: program.dropoffAnnouncement, daysOfWeek: program.daysOfWeek, eventDate: program.eventDate ?? "", eventTime: program.eventTime ?? "" } : emptyProg);
  }, [open, program]);
  const days = lang === "id" ? DAYS_ID : DAYS_EN;
  const submit = (ev: React.FormEvent) => {
    ev.preventDefault();
    const base = { title: f.title, description: f.description || undefined, portionsTarget: Number(f.portionsTarget), dropoffStartTime: f.dropoffStartTime, dropoffCutoffTime: f.dropoffCutoffTime, dropoffAnnouncement: f.dropoffAnnouncement, daysOfWeek: f.programType === "subuh" ? f.daysOfWeek : undefined, eventDate: f.programType === "event" ? f.eventDate || undefined : undefined, eventTime: f.programType === "event" ? f.eventTime || undefined : undefined };
    if (program) update.mutate({ programId: program.id, data: base }, { onSuccess: () => { ops.ok(L("Program updated", "Program diperbarui")); onClose(); }, onError: ops.fail });
    else create.mutate({ mosqueId, data: { ...base, programType: f.programType } }, { onSuccess: () => { ops.ok(L("Program created", "Program dibuat")); onClose(); }, onError: ops.fail });
  };
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-lg rounded-3xl max-h-[90dvh] overflow-y-auto">
        <DialogHeader><DialogTitle className="font-display text-2xl">{program ? L("Edit program", "Ubah program") : L("New program", "Program baru")}</DialogTitle></DialogHeader>
        <form onSubmit={submit} className="grid grid-cols-2 gap-3">
          <Field label={L("Type", "Jenis")}>
            <Select value={f.programType} disabled={!!program} onValueChange={(v) => setF({ ...f, programType: v as ProgramType })}><SelectTrigger data-testid="select-program-type"><SelectValue /></SelectTrigger>
              <SelectContent>{(["subuh", "jumat", "takjil", "event"] as const).map((t) => <SelectItem key={t} value={t}>{e(t)}</SelectItem>)}</SelectContent></Select>
          </Field>
          <Field label={L("Target portions", "Target porsi")}><Input required type="number" min={1} value={f.portionsTarget} onChange={(x) => setF({ ...f, portionsTarget: x.target.value })} data-testid="input-program-target" /></Field>
          <div className="col-span-2"><Field label={L("Title", "Judul")}><Input required value={f.title} onChange={(x) => setF({ ...f, title: x.target.value })} data-testid="input-program-title" /></Field></div>
          <div className="col-span-2"><Field label={L("Description", "Deskripsi")}><Textarea rows={2} value={f.description} onChange={(x) => setF({ ...f, description: x.target.value })} data-testid="input-program-desc" /></Field></div>
          <Field label={L("Drop-off start", "Mulai antar")}><Input required type="time" value={f.dropoffStartTime} onChange={(x) => setF({ ...f, dropoffStartTime: x.target.value })} data-testid="input-program-start" /></Field>
          <Field label={L("Cutoff", "Batas")}><Input required type="time" value={f.dropoffCutoffTime} onChange={(x) => setF({ ...f, dropoffCutoffTime: x.target.value })} data-testid="input-program-cutoff" /></Field>
          <div className="col-span-2"><Field label={L("Drop-off announcement", "Pengumuman antar")}><Textarea required rows={2} value={f.dropoffAnnouncement} onChange={(x) => setF({ ...f, dropoffAnnouncement: x.target.value })} data-testid="input-program-announcement" /></Field></div>
          {f.programType === "subuh" && (
            <div className="col-span-2"><Field label={L("Days of week", "Hari")}>
              <div className="flex gap-1.5 flex-wrap">{days.map((d, i) => (
                <button type="button" key={d} onClick={() => setF({ ...f, daysOfWeek: f.daysOfWeek.includes(i) ? f.daysOfWeek.filter((x) => x !== i) : [...f.daysOfWeek, i].sort() })}
                  className={cn("h-9 w-12 rounded-full text-xs font-semibold border", f.daysOfWeek.includes(i) ? "bg-primary text-primary-foreground border-primary" : "border-border")} data-testid={`button-day-${i}`}>{d}</button>
              ))}</div>
            </Field></div>
          )}
          {f.programType === "event" && (<>
            <Field label={L("Event date", "Tanggal acara")}><Input type="date" value={f.eventDate} onChange={(x) => setF({ ...f, eventDate: x.target.value })} data-testid="input-program-date" /></Field>
            <Field label={L("Event time", "Waktu acara")}><Input type="time" value={f.eventTime} onChange={(x) => setF({ ...f, eventTime: x.target.value })} data-testid="input-program-time" /></Field>
          </>)}
          <Button type="submit" className="col-span-2 h-11 rounded-xl mt-2" disabled={create.isPending || update.isPending} data-testid="button-save-program">{L("Save", "Simpan")}</Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function SessionDialog({ s, onClose }: { s: Session | null; onClose: () => void }) {
  const { L } = useI18n();
  const ops = useOps();
  const upd = useUpdateSession();
  const [f, setF] = useState({ portionsTarget: "", dropoffStartTime: "", dropoffCutoffTime: "", dropoffAnnouncement: "" });
  useEffect(() => { if (s) setF({ portionsTarget: String(s.portionsTarget), dropoffStartTime: s.dropoffStartTime, dropoffCutoffTime: s.dropoffCutoffTime, dropoffAnnouncement: s.dropoffAnnouncement }); }, [s]);
  return (
    <Dialog open={!!s} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-md rounded-3xl">
        <DialogHeader><DialogTitle className="font-display text-2xl">{L("Edit session", "Ubah sesi")}</DialogTitle></DialogHeader>
        <form className="grid grid-cols-2 gap-3" onSubmit={(ev) => { ev.preventDefault(); if (!s) return; upd.mutate({ sessionId: s.id, data: { portionsTarget: Number(f.portionsTarget), dropoffStartTime: f.dropoffStartTime, dropoffCutoffTime: f.dropoffCutoffTime, dropoffAnnouncement: f.dropoffAnnouncement } }, { onSuccess: () => { ops.ok(L("Session updated", "Sesi diperbarui")); onClose(); }, onError: ops.fail }); }}>
          <div className="col-span-2"><Field label={L("Target portions", "Target porsi")}><Input type="number" min={1} value={f.portionsTarget} onChange={(x) => setF({ ...f, portionsTarget: x.target.value })} data-testid="input-session-target" /></Field></div>
          <Field label={L("Drop-off start", "Mulai antar")}><Input type="time" value={f.dropoffStartTime} onChange={(x) => setF({ ...f, dropoffStartTime: x.target.value })} data-testid="input-session-start" /></Field>
          <Field label={L("Cutoff", "Batas")}><Input type="time" value={f.dropoffCutoffTime} onChange={(x) => setF({ ...f, dropoffCutoffTime: x.target.value })} data-testid="input-session-cutoff" /></Field>
          <div className="col-span-2"><Field label={L("Announcement", "Pengumuman")}><Textarea rows={3} value={f.dropoffAnnouncement} onChange={(x) => setF({ ...f, dropoffAnnouncement: x.target.value })} data-testid="input-session-announcement" /></Field></div>
          <Button type="submit" className="col-span-2 rounded-xl" disabled={upd.isPending} data-testid="button-save-session">{L("Save", "Simpan")}</Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function ProgramsTab({ mosqueId, isOwner }: { mosqueId: number; isOwner: boolean }) {
  const { L, e, pl, fmtDate } = useI18n();
  const ops = useOps();
  const programs = useListMosquePrograms(mosqueId, { query: { queryKey: getListMosqueProgramsQueryKey(mosqueId) } });
  const sp = { mosqueId, view: "upcoming" as const };
  const sessions = useListSessions(sp, { query: { queryKey: getListSessionsQueryKey(sp), refetchInterval: 10000 } });
  const update = useUpdateProgram();
  const [editing, setEditing] = useState<Program | null>(null);
  const [creating, setCreating] = useState(false);
  const [editSession, setEditSession] = useState<Session | null>(null);
  return (
    <div className="space-y-5">
      {!isOwner && <ReadOnlyNote />}
      <Panel title={L("Programs", "Program")} right={isOwner && <Button className="rounded-full" onClick={() => setCreating(true)} data-testid="button-new-program"><Plus className="h-4 w-4 mr-1.5" />{L("New program", "Program baru")}</Button>}>
        {programs.isLoading ? <ListSkeleton n={2} h="h-24" /> : programs.isError ? <ErrorState onRetry={() => programs.refetch()} /> : (
          <div className="grid md:grid-cols-2 gap-3">
            {(programs.data ?? []).map((p) => (
              <div key={p.id} className={cn("rounded-2xl border p-4", p.isArchived || !p.isActive ? "border-dashed bg-muted/40" : "border-border")} data-testid={`row-program-${p.id}`}>
                <div className="flex items-center gap-1.5 mb-1"><Pill tone="primary">{e(p.programType)}</Pill>{!p.isActive ? <Pill tone="outline">{L("Closed", "Ditutup")}</Pill> : p.isArchived && <Pill tone="outline">{L("Archived", "Diarsipkan")}</Pill>}</div>
                <div className="font-display text-lg font-semibold">{p.title}</div>
                <div className="text-xs text-muted-foreground tnum">{p.dropoffStartTime}–{p.dropoffCutoffTime} · {pl(p.portionsTarget, ["portion", "portions"], "porsi")}</div>
                {isOwner && (
                  <div className="flex gap-2 mt-3">
                    <Button size="sm" variant="outline" className="rounded-full" onClick={() => setEditing(p)} data-testid={`button-edit-program-${p.id}`}><Pencil className="h-3.5 w-3.5 mr-1" />{L("Edit", "Ubah")}</Button>
                    <Button size="sm" variant="ghost" className="rounded-full" disabled={update.isPending} onClick={() => update.mutate({ programId: p.id, data: { isActive: !p.isActive } }, { onSuccess: () => ops.ok(p.isActive ? L("Program closed", "Program ditutup") : L("Program reopened", "Program dibuka")), onError: ops.fail })} data-testid={`button-toggle-program-${p.id}`}>
                      {p.isActive ? L("Close", "Tutup") : L("Reopen", "Buka lagi")}
                    </Button>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </Panel>
      <Panel title={L("Upcoming sessions", "Sesi mendatang")} icon={<CalendarClock className="h-5 w-5 text-accent" />}>
        {sessions.isLoading ? <ListSkeleton n={1} h="h-24" /> : !sessions.data?.length ? <p className="text-sm text-muted-foreground">{L("No upcoming sessions.", "Tidak ada sesi mendatang.")}</p> : (
          <ul className="divide-y divide-border">
            {sessions.data.map((s) => (
              <li key={s.id} className="py-3 flex items-center gap-3" data-testid={`row-admin-session-${s.id}`}>
                <div className="flex-1 min-w-0"><div className="font-semibold truncate">{s.title}</div><div className="text-xs text-muted-foreground tnum">{fmtDate(s.date)} · {e(s.programType)} · {s.dropoffStartTime}–{s.dropoffCutoffTime} · {s.portionsPledged}/{s.portionsTarget}</div></div>
                {isOwner && <Button size="sm" variant="outline" className="rounded-full" onClick={() => setEditSession(s)} data-testid={`button-edit-session-${s.id}`}><Pencil className="h-3.5 w-3.5" /></Button>}
              </li>
            ))}
          </ul>
        )}
      </Panel>
      <ProgramDialog mosqueId={mosqueId} program={editing} open={creating || !!editing} onClose={() => { setCreating(false); setEditing(null); }} />
      <SessionDialog s={editSession} onClose={() => setEditSession(null)} />
    </div>
  );
}

type SF = Record<"name" | "country" | "city" | "address" | "latitude" | "longitude" | "timezone" | "prayerMethod" | "subuhOverride" | "dzuhurOverride" | "maghribOverride" | "ramadanStartDate" | "donationStartDate" | "takjilStartRamadanDay" | "totalRamadanDays" | "whatsappWebhookUrl" | "whatsappGroupName", string>;

export function SettingsTab({ mosqueId, isOwner }: { mosqueId: number; isOwner: boolean }) {
  const { L, e } = useI18n();
  const ops = useOps();
  const { toast } = useToast();
  const settings = useGetMosqueSettings(mosqueId, { query: { queryKey: getGetMosqueSettingsQueryKey(mosqueId) } });
  const staff = useListStaff(mosqueId, { query: { queryKey: getListStaffQueryKey(mosqueId) } });
  const save = useUpdateMosqueSettings();
  const regen = useRegenerateInviteCode();
  const [f, setF] = useState<SF | null>(null);
  const inited = useRef(false);
  useEffect(() => {
    const s = settings.data;
    if (s && !inited.current) {
      inited.current = true;
      setF({ name: s.name, country: s.country, city: s.city, address: s.address, latitude: String(s.latitude), longitude: String(s.longitude), timezone: s.timezone, prayerMethod: s.prayerMethod, subuhOverride: s.subuhOverride ?? "", dzuhurOverride: s.dzuhurOverride ?? "", maghribOverride: s.maghribOverride ?? "", ramadanStartDate: s.ramadanStartDate ?? "", donationStartDate: s.donationStartDate ?? "", takjilStartRamadanDay: String(s.takjilStartRamadanDay), totalRamadanDays: String(s.totalRamadanDays), whatsappWebhookUrl: s.whatsappWebhookUrl ?? "", whatsappGroupName: s.whatsappGroupName ?? "" });
    }
  }, [settings.data]);
  if (settings.isLoading || !f) return settings.isError ? <ErrorState onRetry={() => settings.refetch()} /> : <ListSkeleton n={2} h="h-48" />;
  const s = settings.data!;
  const set = (k: keyof SF) => (x: React.ChangeEvent<HTMLInputElement>) => setF({ ...f, [k]: x.target.value });
  const nul = (v: string) => (v.trim() ? v.trim() : null);
  const submit = (ev: React.FormEvent) => {
    ev.preventDefault();
    const data: MosqueSettingsUpdate = { name: f.name, country: f.country, city: f.city, address: f.address, latitude: Number(f.latitude), longitude: Number(f.longitude), timezone: f.timezone, prayerMethod: f.prayerMethod as PrayerMethod, subuhOverride: nul(f.subuhOverride), dzuhurOverride: nul(f.dzuhurOverride), maghribOverride: nul(f.maghribOverride), ramadanStartDate: nul(f.ramadanStartDate), donationStartDate: nul(f.donationStartDate), takjilStartRamadanDay: Number(f.takjilStartRamadanDay), totalRamadanDays: Number(f.totalRamadanDays), whatsappWebhookUrl: nul(f.whatsappWebhookUrl), whatsappGroupName: nul(f.whatsappGroupName) };
    save.mutate({ mosqueId, data }, { onSuccess: () => ops.ok(L("Settings saved", "Pengaturan disimpan")), onError: ops.fail });
  };
  const ro = !isOwner;
  return (
    <div className="grid lg:grid-cols-[1.5fr_1fr] gap-5 items-start">
      <form onSubmit={submit} className="space-y-5">
        {ro && <ReadOnlyNote />}
        <fieldset disabled={ro} className="space-y-5">
          <Panel title={L("Mosque profile", "Profil masjid")}>
            <div className="grid sm:grid-cols-2 gap-3">
              <div className="sm:col-span-2"><Field label={L("Name", "Nama")}><Input value={f.name} onChange={set("name")} data-testid="input-set-name" /></Field></div>
              <Field label={L("Country", "Negara")}><Input value={f.country} onChange={set("country")} data-testid="input-set-country" /></Field>
              <Field label={L("City", "Kota")}><Input value={f.city} onChange={set("city")} data-testid="input-set-city" /></Field>
              <div className="sm:col-span-2"><Field label={L("Address", "Alamat")}><Input value={f.address} onChange={set("address")} data-testid="input-set-address" /></Field></div>
              <Field label="Latitude"><Input type="number" step="any" value={f.latitude} onChange={set("latitude")} data-testid="input-set-lat" /></Field>
              <Field label="Longitude"><Input type="number" step="any" value={f.longitude} onChange={set("longitude")} data-testid="input-set-lng" /></Field>
              <Field label={L("Timezone", "Zona waktu")}><Select disabled={ro} value={f.timezone} onValueChange={(v) => setF({ ...f, timezone: v })}><SelectTrigger data-testid="select-set-tz"><SelectValue /></SelectTrigger><SelectContent>{Array.from(new Set([f.timezone, ...TIMEZONES])).map((t) => <SelectItem key={t} value={t}>{t}</SelectItem>)}</SelectContent></Select></Field>
              <Field label={L("Prayer method", "Metode sholat")}><Select disabled={ro} value={f.prayerMethod} onValueChange={(v) => setF({ ...f, prayerMethod: v })}><SelectTrigger data-testid="select-set-method"><SelectValue /></SelectTrigger><SelectContent>{PRAYER_METHODS.map((t) => <SelectItem key={t} value={t}>{t}</SelectItem>)}</SelectContent></Select></Field>
            </div>
          </Panel>
          <Panel title={L("Prayer time overrides", "Penyesuaian waktu sholat")}>
            <p className="text-xs text-muted-foreground mb-3">{L(`Calculated today: Subuh ${s.prayerTimes.subuh} · Dzuhur ${s.prayerTimes.dzuhur} · Maghrib ${s.prayerTimes.maghrib}. Leave empty to use the calculation.`, `Perhitungan hari ini: Subuh ${s.prayerTimes.subuh} · Dzuhur ${s.prayerTimes.dzuhur} · Maghrib ${s.prayerTimes.maghrib}. Kosongkan untuk memakai perhitungan.`)}</p>
            <div className="grid grid-cols-3 gap-3">
              <Field label="Subuh"><Input placeholder="HH:MM" value={f.subuhOverride} onChange={set("subuhOverride")} data-testid="input-set-subuh" /></Field>
              <Field label="Dzuhur"><Input placeholder="HH:MM" value={f.dzuhurOverride} onChange={set("dzuhurOverride")} data-testid="input-set-dzuhur" /></Field>
              <Field label="Maghrib"><Input placeholder="HH:MM" value={f.maghribOverride} onChange={set("maghribOverride")} data-testid="input-set-maghrib" /></Field>
            </div>
          </Panel>
          <Panel title={L("Ramadan & Takjil", "Ramadan & Takjil")}>
            <div className="grid sm:grid-cols-2 gap-3">
              <Field label={L("Ramadan start date", "Tanggal mulai Ramadan")}><Input type="date" value={f.ramadanStartDate} onChange={set("ramadanStartDate")} data-testid="input-set-ramadan" /></Field>
              <Field label={L("Donations open from", "Donasi dibuka mulai")}><Input type="date" value={f.donationStartDate} onChange={set("donationStartDate")} data-testid="input-set-donation" /></Field>
              <Field label={L("Takjil starts on Ramadan day", "Takjil mulai hari ke-")}><Input type="number" min={1} max={30} value={f.takjilStartRamadanDay} onChange={set("takjilStartRamadanDay")} data-testid="input-set-takjil-day" /></Field>
              <Field label={L("Total Ramadan days", "Jumlah hari Ramadan")}><Select disabled={ro} value={f.totalRamadanDays} onValueChange={(v) => setF({ ...f, totalRamadanDays: v })}><SelectTrigger data-testid="select-set-days"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="29">29</SelectItem><SelectItem value="30">30</SelectItem></SelectContent></Select></Field>
            </div>
          </Panel>
          <Panel title="WhatsApp" right={<Pill tone={s.whatsappMode === "live" ? "dark" : "outline"}>{e(s.whatsappMode)}</Pill>}>
            <div className="grid gap-3">
              <Field label={L("Webhook URL", "URL Webhook")} hint={L("Leave empty to stay in demo mode (1-click wa.me links).", "Kosongkan untuk mode demo (tautan wa.me sekali klik).")}><Input value={f.whatsappWebhookUrl} onChange={set("whatsappWebhookUrl")} data-testid="input-set-webhook" /></Field>
              <Field label={L("Community group name", "Nama grup komunitas")}><Input value={f.whatsappGroupName} onChange={set("whatsappGroupName")} data-testid="input-set-group" /></Field>
            </div>
          </Panel>
          {isOwner && <Button type="submit" className="w-full h-12 rounded-xl" disabled={save.isPending} data-testid="button-save-settings">{save.isPending ? L("Saving...", "Menyimpan...") : L("Save settings", "Simpan pengaturan")}</Button>}
        </fieldset>
      </form>
      <div className="space-y-5 lg:sticky lg:top-24">
        <Panel title={L("Invite code", "Kode undangan")}>
          {s.inviteCode ? (
            <>
              <div className="ticket-edge golden girih rounded-2xl p-5 text-center font-mono text-3xl font-bold text-[hsl(40_95%_72%)] tracking-widest" data-testid="text-invite-code">{s.inviteCode}</div>
              <div className="flex gap-2 mt-3">
                <Button variant="outline" className="flex-1 rounded-full" onClick={async () => { const ok = await copyText(s.inviteCode ?? ""); toast({ title: ok ? L("Invite code copied", "Kode disalin") : L("Copy failed", "Gagal menyalin") }); }} data-testid="button-copy-invite"><Copy className="h-4 w-4 mr-1.5" />{L("Copy", "Salin")}</Button>
                <Button variant="outline" className="flex-1 rounded-full" disabled={regen.isPending || !isOwner} onClick={() => regen.mutate({ mosqueId }, { onSuccess: () => ops.ok(L("New invite code generated", "Kode baru dibuat")), onError: ops.fail })} data-testid="button-regen-invite"><RefreshCw className={cn("h-4 w-4 mr-1.5", regen.isPending && "animate-spin")} />{L("Regenerate", "Buat ulang")}</Button>
              </div>
            </>
          ) : <p className="text-sm text-muted-foreground">{L("Only the Committee Chair can see the invite code.", "Hanya Ketua Takmir yang dapat melihat kode undangan.")}</p>}
        </Panel>
        <Panel title={L("Team", "Tim")} icon={<Users className="h-5 w-5 text-accent" />}>
          {staff.isLoading ? <ListSkeleton n={1} h="h-20" /> : (
            <ul className="space-y-2">{(staff.data ?? []).map((m) => (
              <li key={m.id} className="flex items-center gap-3" data-testid={`row-staff-${m.id}`}>
                <div className="h-9 w-9 rounded-full bg-secondary flex items-center justify-center font-semibold text-sm text-primary">{m.name.split(" ").map((x) => x[0]).slice(0, 2).join("").toUpperCase()}</div>
                <div className="flex-1 min-w-0"><div className="font-semibold text-sm truncate">{m.name}</div><div className="text-xs text-muted-foreground truncate">{m.email}</div></div>
                <Pill tone={m.role === "owner" ? "accent" : "primary"}>{e(m.role)}</Pill>
              </li>
            ))}</ul>
          )}
        </Panel>
      </div>
    </div>
  );
}
