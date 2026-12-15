"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Search } from "lucide-react";
import { Logo } from "@/components/listing/Logo";

const LIENS = [
  { href: "/", label: "Home", exact: true },
  { href: "/evenements", label: "Events", exact: false },
  { href: "/recherche", label: "Search", exact: false, recherche: true },
  { href: "/villes", label: "Cities", exact: false },
  { href: "/lieux", label: "Venues", exact: false },
  { href: "/artistes", label: "Artists", exact: false },
  { href: "/categories", label: "Categories", exact: false },
] as const;

export function EnTete({ large = false }: { large?: boolean; email?: string }) {
  const pathname = usePathname();
  const largeur = large ? "max-w-[1240px]" : "max-w-3xl";

  return (
    <header className="sticky top-0 z-40 border-b border-[var(--nuit-ligne)] bg-[var(--nuit-fond)]">
      <div className={`mx-auto flex h-14 w-full ${largeur} items-center justify-between gap-4 px-[var(--page-px)] md:h-16`}>
        <Logo />
        {/* Mobile : devenir partenaire / proposer un événement (la recherche vit dans la barre du bas) */}
        <Link
          href="/ajouter-evenement"
          className="flex h-9 items-center rounded-full bg-[var(--accent)] px-3.5 text-[13px] font-extrabold text-[#1C1305] shadow-[0_4px_12px_rgba(0,0,0,.35)] no-underline md:hidden"
        >
          Become a partner
        </Link>
        {/* Desktop : navigation horizontale */}
        <nav className="hidden items-center gap-7 md:flex" aria-label="Main navigation">
          {LIENS.map((lien) => {
            const actif = !("recherche" in lien && lien.recherche) && (lien.exact ? pathname === lien.href : pathname.startsWith(lien.href));
            return (
              <Link
                key={lien.label}
                href={lien.href}
                className={`flex items-center gap-1.5 text-[15px] font-semibold no-underline ${actif ? "text-[var(--accent-texte)]" : "text-[var(--nuit-texte2)]"}`}
              >
                {"recherche" in lien && lien.recherche ? <Search size={16} aria-hidden /> : null}
                {lien.label}
              </Link>
            );
          })}
          <Link
            href="/ajouter-evenement"
            className="rounded-full bg-[var(--accent)] px-5 py-2.5 text-[14px] font-bold text-[#1C1305] shadow-[0_6px_16px_rgba(0,0,0,.3)] no-underline"
          >
            Become a partner
          </Link>
        </nav>
      </div>
    </header>
  );
}
