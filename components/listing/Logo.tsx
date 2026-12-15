import "./boutons-sombres.css";
import "./theme-clair.css";
import "./anti-debordement.css";
import Link from "next/link";

/** Logo officiel, variante pour fond sombre (« logo-tw.png » : « Tèt » en blanc, « WEEKEND » en cuivre, fond transparent) — le thème public est noir depuis le 15 déc. 2026. */
export function Logo({ compact = false }: { compact?: boolean }) {
  return (
    <Link href="/" aria-label="Tèt Weekend, accueil" className="inline-flex shrink-0 items-center text-inherit no-underline">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/logo-tw.png" alt="Tèt Weekend" width={320} height={177} className={`w-auto ${compact ? "h-10" : "h-10 md:h-12"}`} />
    </Link>
  );
}
