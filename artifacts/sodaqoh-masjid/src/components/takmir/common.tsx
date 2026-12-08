import type { ReactNode } from "react";
import type { PrayerMethod } from "@workspace/api-client-react";
import { Label } from "@/components/ui/label";

export const PRAYER_METHODS: PrayerMethod[] = ["Kemenag", "JAKIM", "MWL", "ISNA", "UmmAlQura"];

export function Field({ label, children, hint }: { label: string; children: ReactNode; hint?: string }) {
  return (
    <div className="space-y-1.5">
      <Label className="text-xs font-semibold">{label}</Label>
      {children}
      {hint && <p className="text-[11px] text-muted-foreground">{hint}</p>}
    </div>
  );
}

export function Panel({ title, icon, right, children }: { title: string; icon?: ReactNode; right?: ReactNode; children: ReactNode }) {
  return (
    <section className="rounded-3xl bg-card border border-card-border p-5 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
        <h3 className="font-display text-xl font-semibold flex items-center gap-2">{icon}{title}</h3>
        {right}
      </div>
      {children}
    </section>
  );
}
