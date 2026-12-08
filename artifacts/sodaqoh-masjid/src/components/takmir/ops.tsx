import { useState } from "react";
import { motion } from "framer-motion";
import { AlertTriangle, BellRing, Check, Inbox, MessageCircle, Phone, Send, ShieldCheck, Soup, Trash2 } from "lucide-react";
import {
  useListAdminPledges, getListAdminPledgesQueryKey, useUpdatePledgeStatus, useDeletePledge, useRemindPledge, useRemindAllPending,
  useCreateSurplusAlert, useResolveSurplusAlert, useListSurplusClaims, getListSurplusClaimsQueryKey, useVerifyPickup,
  useListSurplusAlerts, getListSurplusAlertsQueryKey, useListNotificationLogs, getListNotificationLogsQueryKey, useSendWhatsappNotification,
  useGetAdminDashboard, getGetAdminDashboardQueryKey,
  type ListAdminPledgesScope, type DeliveryStatus, type NotificationLog, type ProgramType, type AdminPledge,
} from "@workspace/api-client-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useToast } from "@/hooks/use-toast";
import { useI18n } from "@/lib/i18n";
import { errMsg, useRefreshAll } from "@/lib/app-state";
import { EmptyState, ErrorState, ListSkeleton, PackagingBadge, Pill, Segmented, useCountdown } from "@/components/shared";
import { Field, Panel } from "@/components/takmir/common";
import { cn } from "@/lib/utils";

const STEPS: DeliveryStatus[] = ["pledged", "on_the_way", "arrived"];

function useOps() {
  const { toast } = useToast();
  const { L } = useI18n();
  const refresh = useRefreshAll();
  return {
    refresh,
    fail: (err: unknown) => toast({ title: L("Action failed", "Aksi gagal"), description: errMsg(err), variant: "destructive" }),
    ok: (title: string) => { toast({ title }); refresh(); },
  };
}

function WaLinkButton({ log }: { log: NotificationLog }) {
  const { L } = useI18n();
  if (log.status !== "queued_demo" || !log.waLink) return null;
  return (
    <Button asChild size="sm" className="rounded-full bg-[hsl(142_60%_32%)] hover:bg-[hsl(142_60%_28%)]">
      <a href={log.waLink} target="_blank" rel="noreferrer" data-testid={`link-wa-log-${log.id}`}><Send className="h-3.5 w-3.5 mr-1.5" />{L("Send via WhatsApp", "Kirim via WhatsApp")}</a>
    </Button>
  );
}

export function PledgesTab({ mosqueId }: { mosqueId: number }) {
  const { L, lang, pl, fmtDate } = useI18n();
  const ops = useOps();
  const [scope, setScope] = useState<ListAdminPledgesScope>("today");
  const params = { mosqueId, scope };
  const { data, isLoading, isError, refetch } = useListAdminPledges(params, { query: { queryKey: getListAdminPledgesQueryKey(params), refetchInterval: 10000 } });
  const { data: dashboard } = useGetAdminDashboard(mosqueId, { query: { queryKey: getGetAdminDashboardQueryKey(mosqueId), refetchInterval: 10000 } });
  const localToday = dashboard?.localDate;
  const remindAll = useRemindAllPending();
  const [allLogs, setAllLogs] = useState<NotificationLog[] | null>(null);

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="overflow-x-auto -mx-4 px-4 sm:mx-0 sm:px-0">
          <Segmented value={scope} onChange={setScope} options={[
            { value: "today", label: L("Today", "Hari ini") }, { value: "upcoming", label: L("Upcoming", "Mendatang") },
            { value: "overdue", label: L("Overdue", "Terlambat") }, { value: "past", label: L("Past", "Lalu") }, { value: "all", label: L("All", "Semua") },
          ]} />
        </div>
        <Button variant="outline" className="rounded-full" disabled={remindAll.isPending} data-testid="button-remind-all"
          onClick={() => remindAll.mutate({ mosqueId, data: { lang } }, { onSuccess: (r) => { ops.ok(L(`${pl(r.count, ["reminder", "reminders"], "")} queued`, `${r.count} pengingat dikirim`)); if (r.logs.some((l) => l.status === "queued_demo")) setAllLogs(r.logs); }, onError: ops.fail })}>
          <BellRing className="h-4 w-4 mr-2" />{L("Remind All Pending Donors", "Ingatkan Semua Donatur")}
        </Button>
      </div>
      {isLoading ? <ListSkeleton n={3} h="h-40" /> : isError ? <ErrorState onRetry={() => refetch()} /> : !data?.length ? (
        <EmptyState icon={<Inbox className="h-6 w-6" />} title={L("No pledges in this view", "Tidak ada donasi di tampilan ini")} />
      ) : (
        <div className="space-y-3">
          {data.map((p, i) => (
            <div key={p.id}>
              {scope === "upcoming" &&
                (i === 0 || (p.sessionDate > (localToday ?? "") && data[i - 1]?.sessionDate === localToday)) && (
                <div className="flex items-center gap-2 py-2 text-xs font-bold uppercase tracking-wider text-muted-foreground">
                  <span>{p.sessionDate === localToday ? L("Today", "Hari ini") : L("Upcoming", "Mendatang")}</span>
                  <span className="h-px flex-1 bg-border" />
                  <span className="normal-case tracking-normal font-medium">{fmtDate(p.sessionDate)}</span>
                </div>
              )}
              <PledgeRow p={p} i={i} />
            </div>
          ))}
        </div>
      )}
      <Dialog open={!!allLogs} onOpenChange={(o) => !o && setAllLogs(null)}>
        <DialogContent className="max-w-md rounded-3xl max-h-[85dvh] overflow-y-auto">
          <DialogHeader><DialogTitle className="font-display text-2xl">{L("Demo mode: send manually", "Mode demo: kirim manual")}</DialogTitle></DialogHeader>
          <ul className="space-y-2">{(allLogs ?? []).map((l) => <li key={l.id} className="flex items-center justify-between gap-2 rounded-xl bg-secondary/60 p-3 text-sm"><span><b>{l.recipientName}</b><br /><span className="text-xs text-muted-foreground">{l.recipientPhoneMasked}</span></span><WaLinkButton log={l} /></li>)}</ul>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function PledgeRow({ p, i }: { p: AdminPledge; i: number }) {
  const { L, e, lang, pl, fmtDate } = useI18n();
  const ops = useOps();
  const upd = useUpdatePledgeStatus();
  const del = useDeletePledge();
  const remind = useRemindPledge();
  const [log, setLog] = useState<NotificationLog | null>(null);
  const [confirm, setConfirm] = useState(false);
  const idx = STEPS.indexOf(p.deliveryStatus);
  return (
    <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: Math.min(i, 10) * 0.04 }}
      className={cn("rounded-2xl border bg-card p-4 sm:p-5", p.isOverdue ? "border-destructive/40 ring-1 ring-destructive/20" : "border-card-border")} data-testid={`row-pledge-${p.id}`}>
      <div className="flex flex-col lg:flex-row lg:items-center gap-4">
        <div className="flex-1 min-w-0">
          <div className="flex flex-wrap items-center gap-1.5 mb-1">
            <b className="text-base">{p.donorName}</b>
            {p.isAnonymous && <Pill tone="outline">Hamba Allah</Pill>}
            {p.isOverdue && <Pill tone="danger"><AlertTriangle className="h-3 w-3" />{L("Overdue", "Terlambat")}</Pill>}
          </div>
          <a href={p.waLink} target="_blank" rel="noreferrer" className="text-sm text-primary font-semibold inline-flex items-center gap-1 tnum" data-testid={`link-wa-donor-${p.id}`}><Phone className="h-3.5 w-3.5" />+{p.donorWhatsapp}</a>
          <div className="text-sm mt-1"><b>{p.menuItem}</b> · <span className="tnum">{pl(p.portions, ["portion", "portions"], "porsi")}</span></div>
          <div className="text-xs text-muted-foreground mt-1">{e(p.programType)} · {p.sessionTitle} · {fmtDate(p.sessionDate)} · {L("cutoff", "batas")} {p.dropoffCutoffTime}</div>
          <div className="mt-2 flex flex-wrap gap-1.5"><PackagingBadge type={p.packagingType} />{p.notes && <Pill tone="muted">"{p.notes}"</Pill>}</div>
        </div>
        <div className="flex items-center gap-1 shrink-0">
          {STEPS.map((st, k) => (
            <div key={st} className="flex items-center">
              <button disabled={upd.isPending || st === p.deliveryStatus}
                onClick={() => upd.mutate({ pledgeId: p.id, data: { deliveryStatus: st } }, { onSuccess: () => ops.ok(e(st)), onError: ops.fail })}
                className={cn(
                  "h-9 px-3 rounded-full text-xs font-semibold border transition-all disabled:opacity-100",
                  k <= idx
                    ? st === "arrived"
                      ? "bg-amber-400 text-slate-950 border-amber-400"
                      : st === "on_the_way"
                        ? "bg-emerald-500 text-white border-emerald-500"
                        : "bg-emerald-700 text-white border-emerald-700"
                    : "border-border text-muted-foreground hover:border-primary/50",
                )} data-testid={`button-status-${st}-${p.id}`}>
                {k < idx ? <Check className="h-3.5 w-3.5" /> : e(st)}
              </button>
              {k < 2 && <div className={cn("w-3 h-0.5", k < idx ? "bg-primary" : "bg-border")} />}
            </div>
          ))}
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-2 mt-4 pt-3 border-t border-dashed border-border">
        <Button size="sm" variant="outline" className="rounded-full" disabled={remind.isPending || p.deliveryStatus === "arrived"} data-testid={`button-remind-${p.id}`}
          onClick={() => remind.mutate({ pledgeId: p.id, data: { lang } }, { onSuccess: (l) => { setLog(l); ops.ok(L("Reminder prepared", "Pengingat disiapkan")); }, onError: ops.fail })}>
          <BellRing className="h-3.5 w-3.5 mr-1.5" />{L("Remind", "Ingatkan")}
        </Button>
        {log && <WaLinkButton log={log} />}
        {p.lastRemindedAt && <span className="text-xs text-muted-foreground">{L("Last reminded", "Terakhir diingatkan")} {new Date(p.lastRemindedAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}</span>}
        <Button size="sm" variant="ghost" className="rounded-full ml-auto text-destructive hover:text-destructive" onClick={() => setConfirm(true)} data-testid={`button-delete-${p.id}`}><Trash2 className="h-3.5 w-3.5 mr-1.5" />{L("Delete", "Hapus")}</Button>
      </div>
      <AlertDialog open={confirm} onOpenChange={setConfirm}>
        <AlertDialogContent className="rounded-3xl">
          <AlertDialogHeader>
            <AlertDialogTitle className="font-display text-2xl">{L("Delete this pledge?", "Hapus donasi ini?")}</AlertDialogTitle>
            <AlertDialogDescription>{L("Use this for spam or duplicate pledges. The portions will be released back to the session.", "Gunakan untuk donasi spam atau ganda. Porsi akan dikembalikan ke sesi.")}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{L("Cancel", "Batal")}</AlertDialogCancel>
            <AlertDialogAction className="bg-destructive hover:bg-destructive/90" onClick={() => del.mutate({ pledgeId: p.id }, { onSuccess: () => ops.ok(L("Pledge deleted", "Donasi dihapus")), onError: ops.fail })} data-testid={`button-confirm-delete-${p.id}`}>{L("Delete", "Hapus")}</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </motion.div>
  );
}

function AlertMini({ id, item, remaining, total, expiresAt, onResolve, pending }: { id: number; item: string; remaining: number; total: number; expiresAt: string; onResolve: () => void; pending: boolean }) {
  const { L } = useI18n();
  const { label, expired } = useCountdown(expiresAt);
  return (
    <li className="flex items-center gap-3 rounded-2xl bg-secondary/60 p-3" data-testid={`row-alert-${id}`}>
      <span className={expired ? "h-2 w-2 rounded-full bg-muted-foreground" : "live-dot"} />
      <div className="flex-1 min-w-0"><b className="block truncate">{item}</b><span className="text-xs text-muted-foreground tnum">{remaining}/{total}</span></div>
      <span className="font-mono font-bold tnum text-accent">{expired ? "00:00" : label}</span>
      <Button size="sm" variant="outline" className="rounded-full" disabled={pending} onClick={onResolve} data-testid={`button-resolve-${id}`}>{L("Resolve", "Selesaikan")}</Button>
    </li>
  );
}

export function SurplusTab({ mosqueId }: { mosqueId: number }) {
  const { L, e, lang } = useI18n();
  const ops = useOps();
  const create = useCreateSurplusAlert();
  const resolve = useResolveSurplusAlert();
  const verify = useVerifyPickup();
  const ap = { mosqueId, status: "active" as const };
  const alerts = useListSurplusAlerts(ap, { query: { queryKey: getListSurplusAlertsQueryKey(ap), refetchInterval: 10000 } });
  const claims = useListSurplusClaims(mosqueId, { query: { queryKey: getListSurplusClaimsQueryKey(mosqueId), refetchInterval: 10000 } });
  const [f, setF] = useState({ programType: "jumat" as ProgramType, itemName: "", pickupGate: "", portionsTotal: "20", durationMinutes: "45", notes: "" });
  const [code, setCode] = useState("");

  const submit = (ev: React.FormEvent) => {
    ev.preventDefault();
    create.mutate({ mosqueId, data: { programType: f.programType, itemName: f.itemName, pickupGate: f.pickupGate, portionsTotal: Number(f.portionsTotal), durationMinutes: Number(f.durationMinutes), notes: f.notes || undefined, lang } }, {
      onSuccess: () => { ops.ok(L("Surplus alert is live", "Surplus sudah disiarkan")); setF({ ...f, itemName: "", notes: "" }); }, onError: ops.fail,
    });
  };

  return (
    <div className="grid lg:grid-cols-2 gap-5">
      <Panel title={L("Post a surplus alert", "Siarkan surplus")} icon={<Soup className="h-5 w-5 text-accent" />}>
        <form onSubmit={submit} className="grid grid-cols-2 gap-3">
          <Field label={L("Program", "Program")}>
            <Select value={f.programType} onValueChange={(v) => setF({ ...f, programType: v as ProgramType })}><SelectTrigger data-testid="select-alert-type"><SelectValue /></SelectTrigger>
              <SelectContent>{(["subuh", "jumat", "takjil", "event"] as const).map((t) => <SelectItem key={t} value={t}>{e(t)}</SelectItem>)}</SelectContent></Select>
          </Field>
          <Field label={L("Item", "Makanan")}><Input required value={f.itemName} onChange={(x) => setF({ ...f, itemName: x.target.value })} placeholder="Nasi Kebuli" data-testid="input-alert-item" /></Field>
          <Field label={L("Pickup gate", "Gerbang ambil")}><Input required value={f.pickupGate} onChange={(x) => setF({ ...f, pickupGate: x.target.value })} placeholder={L("North gate", "Gerbang utara")} data-testid="input-alert-gate" /></Field>
          <Field label={L("Portions", "Porsi")}><Input required type="number" min={1} value={f.portionsTotal} onChange={(x) => setF({ ...f, portionsTotal: x.target.value })} data-testid="input-alert-portions" /></Field>
          <Field label={L("Duration (minutes, 5–240)", "Durasi (menit, 5–240)")}><Input required type="number" min={5} max={240} value={f.durationMinutes} onChange={(x) => setF({ ...f, durationMinutes: x.target.value })} data-testid="input-alert-duration" /></Field>
          <Field label={L("Notes", "Catatan")}><Input value={f.notes} onChange={(x) => setF({ ...f, notes: x.target.value })} data-testid="input-alert-notes" /></Field>
          <Button type="submit" className="col-span-2 h-11 rounded-xl bg-accent hover:bg-accent/90" disabled={create.isPending} data-testid="button-create-alert">{L("Broadcast surplus", "Siarkan surplus")}</Button>
        </form>
      </Panel>
      <div className="space-y-5">
        <Panel title={L("Verify pickup code", "Verifikasi kode ambil")} icon={<ShieldCheck className="h-5 w-5 text-primary" />}>
          <form className="flex gap-2" onSubmit={(ev) => { ev.preventDefault(); const c = code.trim().replace(/^#/, "").toUpperCase(); if (!c) return; verify.mutate({ mosqueId, data: { code: c } }, { onSuccess: (cl) => { ops.ok(L(`#${cl.pickupCode} verified — ${cl.claimantName}, ${cl.portions} portion(s)`, `#${cl.pickupCode} valid — ${cl.claimantName}, ${cl.portions} porsi`)); setCode(""); }, onError: ops.fail }); }}>
            <Input value={code} onChange={(x) => setCode(x.target.value)} placeholder="#SM-204" className="font-mono uppercase text-lg h-12" data-testid="input-verify-code" />
            <Button type="submit" className="h-12 rounded-xl px-5" disabled={verify.isPending} data-testid="button-verify">{L("Verify", "Cek")}</Button>
          </form>
        </Panel>
        <Panel title={L("Live alerts", "Surplus aktif")}>
          {!alerts.data?.length ? <p className="text-sm text-muted-foreground">{L("No live alerts.", "Tidak ada surplus aktif.")}</p> : (
            <ul className="space-y-2">{alerts.data.map((a) => <AlertMini key={a.id} id={a.id} item={a.itemName} remaining={a.portionsRemaining} total={a.portionsTotal} expiresAt={a.expiresAt} pending={resolve.isPending} onResolve={() => resolve.mutate({ alertId: a.id }, { onSuccess: () => ops.ok(L("Alert resolved", "Surplus diselesaikan")), onError: ops.fail })} />)}</ul>
          )}
        </Panel>
      </div>
      <div className="lg:col-span-2">
        <Panel title={L("Claims", "Klaim")}>
          {claims.isLoading ? <ListSkeleton n={1} h="h-24" /> : !claims.data?.length ? <p className="text-sm text-muted-foreground">{L("No claims yet.", "Belum ada klaim.")}</p> : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead><tr className="text-left text-xs text-muted-foreground"><th className="py-2 pr-3">{L("Code", "Kode")}</th><th className="pr-3">{L("Name", "Nama")}</th><th className="pr-3">{L("Role", "Peran")}</th><th className="pr-3">{L("Item", "Makanan")}</th><th className="pr-3">{L("Portions", "Porsi")}</th><th>{L("Status", "Status")}</th></tr></thead>
                <tbody>{claims.data.map((c) => (
                  <tr key={c.id} className="border-t border-border" data-testid={`row-claim-${c.id}`}>
                    <td className="py-2.5 pr-3 font-mono font-bold">#{c.pickupCode}</td><td className="pr-3">{c.claimantName}</td><td className="pr-3">{e(c.role)}</td><td className="pr-3">{c.itemName}</td><td className="pr-3 tnum">{c.portions}</td>
                    <td><Pill tone={c.status === "picked_up" ? "dark" : "accent"}>{e(c.status)}</Pill></td>
                  </tr>
                ))}</tbody>
              </table>
            </div>
          )}
        </Panel>
      </div>
    </div>
  );
}

export function WhatsappTab({ mosqueId }: { mosqueId: number }) {
  const { L, e } = useI18n();
  const ops = useOps();
  const logs = useListNotificationLogs(mosqueId, { query: { queryKey: getListNotificationLogsQueryKey(mosqueId), refetchInterval: 10000 } });
  const send = useSendWhatsappNotification();
  const [f, setF] = useState({ recipientName: "", phone: "", message: "" });
  const [last, setLast] = useState<NotificationLog | null>(null);
  return (
    <div className="grid lg:grid-cols-[1fr_1.5fr] gap-5 items-start">
      <Panel title={L("Custom message", "Pesan khusus")} icon={<MessageCircle className="h-5 w-5 text-primary" />}>
        <form className="space-y-3" onSubmit={(ev) => { ev.preventDefault(); send.mutate({ data: { mosqueId, recipientName: f.recipientName, phone: f.phone.replace(/\D/g, ""), message: f.message } }, { onSuccess: (l) => { setLast(l); ops.ok(e(l.status)); setF({ recipientName: "", phone: "", message: "" }); }, onError: ops.fail }); }}>
          <Field label={L("Recipient name", "Nama penerima")}><Input required value={f.recipientName} onChange={(x) => setF({ ...f, recipientName: x.target.value })} data-testid="input-msg-name" /></Field>
          <Field label={L("WhatsApp (with country code)", "WhatsApp (dengan kode negara)")}><Input required minLength={5} value={f.phone} onChange={(x) => setF({ ...f, phone: x.target.value })} placeholder="6281234567890" data-testid="input-msg-phone" /></Field>
          <Field label={L("Message", "Pesan")}><Textarea required rows={4} value={f.message} onChange={(x) => setF({ ...f, message: x.target.value })} data-testid="input-msg-body" /></Field>
          <Button type="submit" className="w-full rounded-xl" disabled={send.isPending} data-testid="button-send-msg"><Send className="h-4 w-4 mr-2" />{L("Send", "Kirim")}</Button>
          {last && <div className="flex items-center justify-between rounded-xl bg-secondary/60 p-3 text-sm"><span>{e(last.status)}</span><WaLinkButton log={last} /></div>}
        </form>
      </Panel>
      <Panel title={L("WhatsApp Log", "Log WhatsApp")}>
        {logs.isLoading ? <ListSkeleton n={1} h="h-40" /> : logs.isError ? <ErrorState onRetry={() => logs.refetch()} /> : !logs.data?.length ? <p className="text-sm text-muted-foreground">{L("No messages yet.", "Belum ada pesan.")}</p> : (
          <ul className="space-y-3">
            {logs.data.map((l) => (
              <li key={l.id} className="rounded-2xl border border-border p-4" data-testid={`row-log-${l.id}`}>
                <div className="flex flex-wrap items-center gap-1.5 mb-2">
                  <Pill tone="primary">{e(l.type)}</Pill>
                  <Pill tone={l.status === "sent" ? "dark" : l.status === "failed" ? "danger" : "accent"}>{e(l.status)}</Pill>
                  <span className="text-xs text-muted-foreground ml-auto">{new Date(l.createdAt).toLocaleString([], { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}</span>
                </div>
                <div className="text-sm font-semibold">{l.recipientName} <span className="font-mono text-xs text-muted-foreground">{l.recipientPhoneMasked}</span></div>
                <p className="text-sm text-muted-foreground mt-1 whitespace-pre-wrap line-clamp-4">{l.messageBody}</p>
                <div className="mt-2"><WaLinkButton log={l} /></div>
              </li>
            ))}
          </ul>
        )}
      </Panel>
    </div>
  );
}
