import type { Metadata } from "next";
import { AccueilPublic } from "@/components/listing/AccueilPublic";
import { AccueilSeo } from "@/components/listing/AccueilSeo";
import { Gabarit, MessageErreurDonnees } from "@/components/listing/Gabarit";
import { RetraitApresMontage } from "@/components/listing/RetraitApresMontage";
import { calculerAmbiances } from "@/lib/listing/ambiances";
import { choisirBanniere } from "@/lib/listing/banniere";
import { chargerAnnuaire, emailContact, evenementAllege } from "@/lib/listing/data";
import { dansLeWeekend, estTermine } from "@/lib/listing/dates";
import { joursAvecEvenements } from "@/lib/listing/jours";
import { dansLaPeriode } from "@/lib/listing/periode";
import type { EvenementPublic } from "@/lib/listing/types";

export const revalidate = 300;

export async function generateMetadata(): Promise<Metadata> {
  // Page d'accueil SEO (décision de Smith, 14 déc. 2026, comme le homeSeo de
  // NAP DJOB) : titre et description trilingues — c'est ce que Google
  // indexe et affiche ; l'écran d'accueil de l'app reste inchangé.
  const title = "Événements haïtiens — Haitian Events — Evènman Ayisyen | Tèt Weekend";
  const description =
    "Événements haïtiens — Haitian events — Evènman ayisyen : bals, concerts, festivals et soirées kompa aux États-Unis, en Haïti et au Canada, ce week-end et à venir.";
  // Image de partage : le flyer d'un événement à venir plutôt que le logo.
  let image: string | null = null;
  let imageAlt = "Tèt Weekend";
  try {
    const charge = await chargerAnnuaire();
    if (charge.ok) {
      const avecFlyer = charge.annuaire.evenements
        .filter((e) => !estTermine(e))
        .find((e) => e.flyer?.publicUrl);
      if (avecFlyer?.flyer) {
        image = avecFlyer.flyer.publicUrl;
        imageAlt = avecFlyer.flyer.alt;
      }
    }
  } catch {
    /* repli sur le logo ci-dessous */
  }
  const images = image
    ? [{ url: image, alt: imageAlt }]
    : [{ url: "/partage-tw.png", width: 1200, height: 630, alt: "Tèt Weekend" }];
  return {
    title,
    description,
    alternates: { canonical: "https://www.tetweekend.com" },
    openGraph: {
      title,
      description,
      url: "https://www.tetweekend.com",
      siteName: "Tèt Weekend",
      locale: "en_US",
      type: "website",
      images,
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
      images: [image ?? "/partage-tw.png"],
    },
  };
}

export default async function Accueil() {
  const charge = await chargerAnnuaire();
  if (!charge.ok) {
    return (
      <Gabarit large>
        <MessageErreurDonnees erreur={charge.erreur} />
      </Gabarit>
    );
  }
  const aVenir = charge.annuaire.evenements.filter((e) => !estTermine(e));
  // Premier jeu rendu côté serveur (correctif audit 13 nov. 2026) : ce soir,
  // ce weekend et les prochains à venir, plafonné à 40 — l'HTML initial ne
  // transporte plus les ~150 événements (508 Ko mesurés). La liste complète
  // arrive par /api/annuaire seulement quand le jour choisi n'est pas
  // entièrement couvert par ce premier jeu.
  const prioritaires = new Set(
    aVenir
      .filter((e) => dansLaPeriode(e.date_debut, "ce-soir") || dansLeWeekend(e.date_debut))
      .map((e) => e.id),
  );
  const initiaux: EvenementPublic[] = [];
  for (const e of aVenir) {
    if (prioritaires.has(e.id) || initiaux.length < 40) initiaux.push(e);
  }
  // Bandeau de dates de l'accueil : jours et comptes exacts, calculés sur la
  // liste complète — le client les affiche tels quels dès le premier rendu.
  const jours = joursAvecEvenements(aVenir);
  // Ambiances de la nouvelle section d'accueil : compteurs et flyers
  // représentatifs, eux aussi calculés sur la liste complète.
  const ambiances = calculerAmbiances(aVenir);
  const email = await emailContact();
  return (
    <Gabarit large>
      <AccueilPublic
        evenements={initiaux.map(evenementAllege)}
        jours={jours}
        panneaux={choisirBanniere(aVenir).map((p) => ({ ...p, evenement: evenementAllege(p.evenement) }))}
        ambiances={ambiances}
        email={email}
      />
      {/* Couche SEO (décision de Smith, 14 déc. 2026) : rendue côté serveur
          dans le HTML initial, retirée dès le montage de l'app — l'accueil
          habituel reste exactement le même pour les visiteurs. */}
      <RetraitApresMontage>
        <AccueilSeo evenements={aVenir} artistes={charge.annuaire.artistes} />
      </RetraitApresMontage>
    </Gabarit>
  );
}
