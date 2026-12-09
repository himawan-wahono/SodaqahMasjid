import { useMemo, useState } from "react";
import { useLocation } from "wouter";
import { motion } from "framer-motion";
import { BadgeCheck, LocateFixed, MapPin, Moon, Search, Soup, Building2 } from "lucide-react";
import { useListMosques, useGetMosqueFilters, getListMosquesQueryKey, type ListMosquesParams, type MosqueSummary } from "@workspace/api-client-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useI18n } from "@/lib/i18n";
import { useAppState, tzAbbr } from "@/lib/app-state";
import { EmptyState, ErrorState, ListSkeleton, Pill } from "@/components/shared";
import { cn } from "@/lib/utils";

const ALL = "__all";

export default function MosquesPage() {
  const { L } = useI18n();
  const [country, setCountry] = useState(ALL);
  const [city, setCity] = useState(ALL);
  const [q, setQ] = useState("");
  const [geo, setGeo] = useState<{ lat: number; lng: number } | null>(null);
  const [geoMsg, setGeoMsg] = useState<string | null>(null);
  const [locating, setLocating] = useState(false);
  const filters = useGetMosqueFilters();

  const params = useMemo<ListMosquesParams>(() => {
    const p: ListMosquesParams = {};
    if (country !== ALL) p.country = country;
    if (city !== ALL) p.city = city;
    if (q.trim()) p.q = q.trim();
    if (geo) { p.lat = geo.lat; p.lng = geo.lng; }
    return p;
  }, [country, city, q, geo]);
  const { data, isLoading, isError, refetch } = useListMosques(params, { query: { queryKey: getListMosquesQueryKey(params), refetchInterval: 10000 } });

  const cities = (filters.data?.cities ?? []).filter((c) => country === ALL || c.country === country);

  const nearMe = () => {
    if (!navigator.geolocation) { setGeoMsg(L("Location isn't available on this device.", "Lokasi tidak tersedia di perangkat ini.")); return; }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => { setGeo({ lat: pos.coords.latitude, lng: pos.coords.longitude }); setGeoMsg(null); setLocating(false); },
      () => { setGeoMsg(L("Location permission was denied — browse by country and city instead.", "Izin lokasi ditolak — cari berdasarkan negara dan kota.")); setLocating(false); },
      { timeout: 10000 },
    );
  };

  return (
    <div>
      <section className="relative overflow-hidden rounded-[2rem] golden girih text-primary-foreground px-6 py-10 sm:px-10 sm:py-14 mb-8 rise">
        <div className="absolute -right-10 -bottom-16 w-64 h-80 arch border-[14px] border-[hsl(40_90%_65%/0.25)] hidden sm:block" />
        <div className="absolute right-16 -bottom-10 w-40 h-56 arch bg-[hsl(40_90%_65%/0.12)] hidden sm:block" />
        <div className="relative max-w-xl">
          <div className="text-[11px] uppercase tracking-[0.25em] text-[hsl(40_95%_72%)] font-semibold">{L("The mosque kitchen noticeboard", "Papan informasi dapur masjid")}</div>
          <h1 className="font-display text-4xl sm:text-6xl font-semibold leading-[1.02] mt-3">{L("Feed the jamaah.", "Jamu para jamaah.")}<br /><span className="italic text-[hsl(40_95%_75%)]">{L("Waste nothing.", "Tanpa sisa.")}</span></h1>
          <p className="mt-4 text-primary-foreground/80 max-w-md">{L("Pledge a tray for Dawn Meal (Subuh), Friday Meals (Jumat), Ramadan Iftar (Takjil), or a Special Event in twenty seconds — and catch leftovers before they go cold.", "Janjikan satu nampan untuk Sedekah Subuh, Sedekah Jumat, Takjil Ramadan, atau Acara Khusus dalam dua puluh detik — dan selamatkan sisa makanan sebelum dingin.")}</p>
        </div>
      </section>

      <div className="flex flex-col lg:flex-row gap-3 mb-3">
        <div className="relative flex-1">
          <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder={L("Search mosque by name", "Cari nama masjid")} className="pl-10 h-11 rounded-xl bg-card" data-testid="input-search" />
        </div>
        <div className="grid grid-cols-2 gap-3 lg:flex">
          <Select value={country} onValueChange={(v) => { setCountry(v); setCity(ALL); }}>
            <SelectTrigger className="h-11 rounded-xl bg-card lg:w-44" data-testid="select-country"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL}>{L("All countries", "Semua negara")}</SelectItem>
              {(filters.data?.countries ?? []).map((c) => <SelectItem key={c} value={c}>{c}</SelectItem>)}
            </SelectContent>
          </Select>
          <Select value={city} onValueChange={setCity}>
            <SelectTrigger className="h-11 rounded-xl bg-card lg:w-44" data-testid="select-city"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL}>{L("All cities", "Semua kota")}</SelectItem>
              {cities.map((c) => <SelectItem key={`${c.country}-${c.city}`} value={c.city}>{c.city}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>
        <Button onClick={geo ? () => setGeo(null) : nearMe} variant={geo ? "default" : "outline"} className="h-11 rounded-xl" disabled={locating} data-testid="button-near-me">
          <LocateFixed className={cn("h-4 w-4 mr-2", locating && "animate-spin")} />{geo ? L("Near me · on", "Terdekat · aktif") : L("Near Me", "Terdekat")}
        </Button>
      </div>
      {geoMsg && <div className="text-sm text-[hsl(28_80%_30%)] bg-accent/10 rounded-xl px-4 py-2.5 mb-3" data-testid="text-geo-message">{geoMsg}</div>}

      <div className="mt-6">
        {isLoading ? <ListSkeleton n={4} h="h-72" /> : isError ? <ErrorState onRetry={() => refetch()} /> : !data?.length ? (
          <EmptyState icon={<Building2 className="h-6 w-6" />} title={L("No mosques match", "Tidak ada masjid yang cocok")} body={L("Try another city or clear the search.", "Coba kota lain atau hapus pencarian.")} />
        ) : (
          <div className="grid gap-4 md:grid-cols-2">
            {data.map((m, i) => <MosqueCard key={m.id} m={m} i={i} />)}
          </div>
        )}
      </div>
    </div>
  );
}

function MosqueCard({ m, i }: { m: MosqueSummary; i: number }) {
  const { L, pl, fmtNum } = useI18n();
  const { mosqueId, setMosqueId } = useAppState();
  const [, nav] = useLocation();
  const current = mosqueId === m.id;
  const go = () => { setMosqueId(m.id); nav(`/mosques/${m.id}`); };
  return (
    <motion.button
      onClick={go}
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: Math.min(i, 8) * 0.05 }}
      className={cn("text-left rounded-3xl border bg-card p-5 card-lift flex flex-col gap-4", current ? "border-primary/50 ring-2 ring-primary/15" : "border-card-border")}
      data-testid={`card-mosque-${m.id}`}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap gap-1.5 mb-2">
            {current && <Pill tone="dark">{L("Your mosque", "Masjid Anda")}</Pill>}
            {m.hasFreeFoodNow && <Pill tone="accent"><span className="live-dot" style={{ width: 6, height: 6 }} />{L("Free food now", "Makanan gratis")}</Pill>}
            {m.isRamadan && m.ramadanDay != null && <Pill tone="primary"><Moon className="h-3 w-3" />{L(`Ramadan ${m.ramadanDay}/${m.totalRamadanDays}`, `Ramadan ${m.ramadanDay}/${m.totalRamadanDays}`)}</Pill>}
          </div>
          <div className="font-display text-xl font-semibold leading-snug flex items-center gap-1.5">
            {m.name}{m.isVerified && <BadgeCheck className="h-5 w-5 text-primary shrink-0" aria-label="verified" />}
          </div>
          <div className="text-sm text-muted-foreground mt-1 flex items-center gap-1"><MapPin className="h-3.5 w-3.5" />{m.city}, {m.country}{m.distanceKm != null && <b className="text-foreground ml-1 tnum">· {fmtNum(m.distanceKm, 1)} km</b>}</div>
        </div>
        <div className="text-right shrink-0">
          <div className="font-display text-2xl font-semibold tnum leading-none">{m.localTime}</div>
          <div className="text-[11px] text-muted-foreground mt-1">{tzAbbr(m.timezone)}</div>
        </div>
      </div>
      <div className="grid grid-cols-3 rounded-2xl bg-secondary/60 divide-x divide-border/70">
        {([["Subuh", m.prayerTimes.subuh], ["Dzuhur", m.prayerTimes.dzuhur], ["Maghrib", m.prayerTimes.maghrib]] as const).map(([k, v]) => (
          <div key={k} className="py-2.5 text-center">
            <div className="text-[10.5px] uppercase tracking-wider text-muted-foreground">{k}</div>
            <div className="font-semibold tnum">{v}</div>
          </div>
        ))}
      </div>
      <div className="flex items-center justify-between text-sm">
        <span className="text-muted-foreground">{pl(m.upcomingSessionCount, ["upcoming session", "upcoming sessions"], "sesi mendatang")}</span>
        {m.portionsNeeded > 0 ? <span className="font-semibold text-accent tnum">{L(`${pl(m.portionsNeeded, ["portion", "portions"], "")} needed`, `Butuh ${m.portionsNeeded} porsi`)}</span> : <span className="text-primary font-semibold">{L("All covered", "Sudah tercukupi")}</span>}
      </div>
      {m.activeSurplusCount > 0 && <div className="flex items-center gap-2 text-xs font-semibold text-[hsl(28_85%_32%)]"><Soup className="h-3.5 w-3.5" />{pl(m.activeSurplusCount, ["live surplus alert", "live surplus alerts"], "surplus aktif")}</div>}
    </motion.button>
  );
}
