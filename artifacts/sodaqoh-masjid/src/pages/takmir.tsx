import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { motion } from "framer-motion";
import { KeyRound, LogIn, Building2, UserPlus, Sparkles } from "lucide-react";
import {
  useGetMe, getGetMeQueryKey, useLogin, useDemoLogin, useRegisterMosque, useJoinMosque, type PrayerMethod,
} from "@workspace/api-client-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useToast } from "@/hooks/use-toast";
import { useI18n } from "@/lib/i18n";
import { errMsg, TIMEZONES } from "@/lib/app-state";
import { ListSkeleton, Segmented } from "@/components/shared";
import { TakmirDashboard } from "@/components/takmir/dashboard";
import { Field, PRAYER_METHODS } from "@/components/takmir/common";

function indonesiaTimezone(city: string): string {
  const c = city.trim().toLocaleLowerCase("id-ID");
  const east = ["jayapura", "manokwari", "sorong", "timika", "merauke", "ambon", "ternate", "tidore"];
  const central = [
    "denpasar", "bali", "mataram", "lombok", "makassar", "ujung pandang", "manado",
    "palu", "kendari", "gorontalo", "banjarmasin", "balikpapan", "samarinda", "tarakan",
  ];
  if (east.some((name) => c.includes(name))) return "Asia/Jayapura";
  if (central.some((name) => c.includes(name))) return "Asia/Makassar";
  return "Asia/Jakarta";
}

export default function TakmirPage() {
  const me = useGetMe({ query: { queryKey: getGetMeQueryKey() } });
  if (me.isLoading) return <ListSkeleton n={2} h="h-64" />;
  if (me.data?.user) return <TakmirDashboard user={me.data.user} />;
  return <AuthScreen />;
}

function AuthScreen() {
  const { L } = useI18n();
  const [mode, setMode] = useState<"login" | "register" | "join">("login");
  return (
    <div className="grid lg:grid-cols-[1fr_1.1fr] gap-8 items-start">
      <div className="rounded-[2rem] golden girih text-primary-foreground p-8 sm:p-10 lg:sticky lg:top-24 rise">
        <KeyRound className="h-8 w-8 text-[hsl(40_95%_72%)]" />
        <h1 className="font-display text-4xl sm:text-5xl font-semibold mt-6 leading-[1.05]">{L("Mosque Committee Portal", "Portal Takmir")}</h1>
        <p className="mt-4 text-primary-foreground/80">{L("Track every tray from pledge to plate, nudge late donors on WhatsApp, and broadcast surplus before it goes cold.", "Pantau setiap nampan dari janji hingga tiba, ingatkan donatur via WhatsApp, dan siarkan surplus sebelum dingin.")}</p>
        <ul className="mt-8 space-y-2 text-sm">
          {[L("Live drop-off tracker with overdue alerts", "Pelacak antar langsung dengan peringatan terlambat"), L("One-click WhatsApp reminders", "Pengingat WhatsApp sekali klik"), L("Pickup code verification at the gate", "Verifikasi kode ambil di gerbang")].map((x) => (
            <li key={x} className="flex gap-2"><span className="mt-2 h-1.5 w-1.5 rounded-full bg-accent shrink-0" />{x}</li>
          ))}
        </ul>
      </div>
      <div>
        <Segmented value={mode} onChange={setMode} className="mb-5" options={[{ value: "login", label: L("Sign in", "Masuk") }, { value: "register", label: L("Register mosque", "Daftar masjid") }, { value: "join", label: L("Join as Organizing Committee", "Gabung sebagai Panitia") }]} />
        <motion.div key={mode} initial={{ opacity: 0, x: 12 }} animate={{ opacity: 1, x: 0 }}>
          {mode === "login" ? <LoginCard /> : mode === "register" ? <RegisterCard /> : <JoinCard />}
        </motion.div>
      </div>
    </div>
  );
}

function useAfterAuth() {
  const qc = useQueryClient();
  const { toast } = useToast();
  const { L } = useI18n();
  return {
    ok: (name: string) => { qc.invalidateQueries({ queryKey: getGetMeQueryKey() }); toast({ title: L(`Assalamu'alaikum, ${name}`, `Assalamu'alaikum, ${name}`) }); },
    fail: (err: unknown) => toast({ title: L("Couldn't sign you in", "Gagal masuk"), description: errMsg(err), variant: "destructive" }),
  };
}

function LoginCard() {
  const { L } = useI18n();
  const login = useLogin();
  const demo = useDemoLogin();
  const after = useAfterAuth();
  const [email, setEmail] = useState("");
  const [pw, setPw] = useState("");
  return (
    <div className="rounded-3xl bg-card border border-card-border p-6 sm:p-8 space-y-5">
      <button onClick={() => demo.mutate(undefined, { onSuccess: (u) => after.ok(u.name), onError: after.fail })} disabled={demo.isPending}
        className="w-full rounded-2xl border-2 border-accent/50 bg-accent/10 p-4 text-left flex items-center gap-4 hover:bg-accent/15 transition-colors" data-testid="button-demo-login">
        <div className="h-11 w-11 rounded-xl bg-accent text-accent-foreground flex items-center justify-center"><Sparkles className="h-5 w-5" /></div>
        <div className="flex-1"><div className="font-semibold">{L("Demo Committee Login (Masjid Al-Ikhlas)", "Login Demo Takmir (Masjid Al-Ikhlas)")}</div><div className="text-xs text-muted-foreground">{L("One click, no password — explore the full dashboard", "Sekali klik tanpa kata sandi — jelajahi dasbor lengkap")}</div></div>
        <LogIn className="h-5 w-5 text-accent" />
      </button>
      <div className="flex items-center gap-3 text-xs text-muted-foreground"><div className="h-px bg-border flex-1" />{L("or with email", "atau dengan email")}<div className="h-px bg-border flex-1" /></div>
      <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); login.mutate({ data: { email, password: pw } }, { onSuccess: (u) => after.ok(u.name), onError: after.fail }); }}>
        <Field label="Email"><Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required data-testid="input-email" /></Field>
        <Field label={L("Password", "Kata sandi")}><Input type="password" value={pw} onChange={(e) => setPw(e.target.value)} required data-testid="input-password" /></Field>
        <Button type="submit" className="w-full h-11 rounded-xl" disabled={login.isPending} data-testid="button-login">{login.isPending ? L("Signing in...", "Masuk...") : L("Sign in", "Masuk")}</Button>
      </form>
    </div>
  );
}

function RegisterCard() {
  const { L } = useI18n();
  const reg = useRegisterMosque();
  const after = useAfterAuth();
  const [f, setF] = useState({ name: "", email: "", password: "", whatsapp: "", mName: "", country: "Indonesia", city: "", address: "", lat: "", lng: "", tz: "Asia/Jakarta", method: "Kemenag" as PrayerMethod });
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement>) => setF({ ...f, [k]: e.target.value });
  const setCountry = (e: React.ChangeEvent<HTMLInputElement>) => {
    const country = e.target.value;
    setF((prev) => ({
      ...prev,
      country,
      tz: country.trim().toLowerCase() === "indonesia" ? indonesiaTimezone(prev.city) : prev.tz,
    }));
  };
  const setCity = (e: React.ChangeEvent<HTMLInputElement>) => {
    const city = e.target.value;
    setF((prev) => ({
      ...prev,
      city,
      ...(prev.country.trim().toLowerCase() === "indonesia" ? { tz: indonesiaTimezone(city) } : {}),
    }));
  };
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    reg.mutate({ data: { name: f.name, email: f.email, password: f.password, whatsapp: f.whatsapp || undefined, mosque: { name: f.mName, country: f.country, city: f.city, address: f.address, latitude: Number(f.lat), longitude: Number(f.lng), timezone: f.tz, prayerMethod: f.method } } }, { onSuccess: (u) => after.ok(u.name), onError: after.fail });
  };
  return (
    <form onSubmit={submit} className="rounded-3xl bg-card border border-card-border p-6 sm:p-8 space-y-6">
      <div>
        <div className="flex items-center gap-2 font-display text-xl font-semibold mb-3"><UserPlus className="h-5 w-5 text-accent" />{L("Committee Chair account", "Akun Ketua Takmir")}</div>
        <div className="grid sm:grid-cols-2 gap-3">
          <Field label={L("Your name", "Nama Anda")}><Input required value={f.name} onChange={set("name")} data-testid="input-reg-name" /></Field>
          <Field label="WhatsApp"><Input value={f.whatsapp} onChange={set("whatsapp")} placeholder="6281234567890" data-testid="input-reg-whatsapp" /></Field>
          <Field label="Email"><Input required type="email" value={f.email} onChange={set("email")} data-testid="input-reg-email" /></Field>
          <Field label={L("Password (6+ characters)", "Kata sandi (min. 6)")}><Input required minLength={6} type="password" value={f.password} onChange={set("password")} data-testid="input-reg-password" /></Field>
        </div>
      </div>
      <div>
        <div className="flex items-center gap-2 font-display text-xl font-semibold mb-3"><Building2 className="h-5 w-5 text-accent" />{L("Mosque profile", "Profil masjid")}</div>
        <div className="grid sm:grid-cols-2 gap-3">
          <div className="sm:col-span-2"><Field label={L("Mosque name", "Nama masjid")}><Input required value={f.mName} onChange={set("mName")} data-testid="input-reg-mosque" /></Field></div>
          <Field label={L("Country", "Negara")}><Input required value={f.country} onChange={setCountry} data-testid="input-reg-country" /></Field>
          <Field label={L("City", "Kota")}><Input required value={f.city} onChange={setCity} data-testid="input-reg-city" /></Field>
          <div className="sm:col-span-2"><Field label={L("Address", "Alamat")}><Input required value={f.address} onChange={set("address")} data-testid="input-reg-address" /></Field></div>
          <Field label="Latitude"><Input required type="number" step="any" value={f.lat} onChange={set("lat")} data-testid="input-reg-lat" /></Field>
          <Field label="Longitude"><Input required type="number" step="any" value={f.lng} onChange={set("lng")} data-testid="input-reg-lng" /></Field>
          <Field label={L("Timezone", "Zona waktu")}>
            <Select value={f.tz} onValueChange={(v) => setF({ ...f, tz: v })}><SelectTrigger data-testid="select-reg-tz"><SelectValue /></SelectTrigger><SelectContent>{TIMEZONES.map((t) => <SelectItem key={t} value={t}>{t}</SelectItem>)}</SelectContent></Select>
          </Field>
          <Field label={L("Prayer method", "Metode waktu sholat")}>
            <Select value={f.method} onValueChange={(v) => setF({ ...f, method: v as PrayerMethod })}><SelectTrigger data-testid="select-reg-method"><SelectValue /></SelectTrigger><SelectContent>{PRAYER_METHODS.map((t) => <SelectItem key={t} value={t}>{t}</SelectItem>)}</SelectContent></Select>
          </Field>
        </div>
      </div>
      <Button type="submit" className="w-full h-11 rounded-xl" disabled={reg.isPending} data-testid="button-register">{reg.isPending ? L("Registering...", "Mendaftar...") : L("Register New Mosque", "Daftarkan Masjid Baru")}</Button>
    </form>
  );
}

function JoinCard() {
  const { L } = useI18n();
  const join = useJoinMosque();
  const after = useAfterAuth();
  const [f, setF] = useState({ name: "", email: "", password: "", whatsapp: "", inviteCode: "" });
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement>) => setF({ ...f, [k]: e.target.value });
  return (
    <form onSubmit={(e) => { e.preventDefault(); join.mutate({ data: { ...f, whatsapp: f.whatsapp || undefined, inviteCode: f.inviteCode.trim() } }, { onSuccess: (u) => after.ok(u.name), onError: after.fail }); }} className="rounded-3xl bg-card border border-card-border p-6 sm:p-8 space-y-4">
      <div className="font-display text-xl font-semibold">{L("Join as Organizing Committee", "Gabung sebagai Panitia")}</div>
      <p className="text-sm text-muted-foreground -mt-2">{L("Ask your Committee Chair for the mosque's invite code.", "Minta kode undangan dari Ketua Takmir.")}</p>
      <Field label={L("Invite code", "Kode undangan")}><Input required value={f.inviteCode} onChange={set("inviteCode")} className="font-mono uppercase tracking-widest text-lg h-12" data-testid="input-invite-code" /></Field>
      <div className="grid sm:grid-cols-2 gap-3">
        <Field label={L("Your name", "Nama Anda")}><Input required value={f.name} onChange={set("name")} data-testid="input-join-name" /></Field>
        <Field label="WhatsApp"><Input value={f.whatsapp} onChange={set("whatsapp")} data-testid="input-join-whatsapp" /></Field>
        <Field label="Email"><Input required type="email" value={f.email} onChange={set("email")} data-testid="input-join-email" /></Field>
        <Field label={L("Password (6+ characters)", "Kata sandi (min. 6)")}><Input required minLength={6} type="password" value={f.password} onChange={set("password")} data-testid="input-join-password" /></Field>
      </div>
      <Button type="submit" className="w-full h-11 rounded-xl" disabled={join.isPending} data-testid="button-join">{join.isPending ? L("Joining...", "Bergabung...") : L("Join Existing Mosque", "Gabung Masjid")}</Button>
    </form>
  );
}
