import { Link } from "wouter";
import { Button } from "@/components/ui/button";
import { useI18n } from "@/lib/i18n";

export default function NotFound() {
  const { L } = useI18n();
  return (
    <div className="min-h-[60dvh] flex flex-col items-center justify-center text-center rise">
      <div className="arch w-32 h-44 golden girih flex items-end justify-center pb-6 mb-6">
        <span className="font-display text-4xl font-semibold text-[hsl(40_95%_72%)]">404</span>
      </div>
      <h1 className="font-display text-3xl sm:text-4xl font-semibold">{L("This doorway leads nowhere", "Pintu ini tidak menuju ke mana pun")}</h1>
      <p className="text-muted-foreground mt-2 max-w-sm">{L("The page you're looking for isn't on the noticeboard. Let's head back to the courtyard.", "Halaman yang Anda cari tidak ada di papan informasi. Mari kembali ke halaman masjid.")}</p>
      <Button asChild className="mt-6 rounded-full px-6"><Link href="/" data-testid="link-home-404">{L("Back to mosques", "Kembali ke daftar masjid")}</Link></Button>
    </div>
  );
}
