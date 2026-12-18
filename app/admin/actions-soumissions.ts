"use server";

import { revalidatePath } from "next/cache";
import { enregistrerEvenement } from "@/app/admin/actions";
import { lireSession } from "@/lib/admin/session";
import { statutSoumissionValide } from "@/lib/admin/soumissions-pures";
import { clientServeur } from "@/lib/admin/supabase";
import { extensionPourMime, inspecterImage } from "@/lib/listing/image";

/** Change le statut d'une soumission (nouveau, lu, traité, archivé) via marquer_soumission, réservée à l'admin. */
export async function marquerSoumission(input: { id: string; statut: string }): Promise<{ ok: true } | { ok: false; erreur: string }> {
  try {
    const session = await lireSession();
    if (!session?.isAdmin) return { ok: false, erreur: "Accès réservé." };
    if (!statutSoumissionValide(input.statut) || !/^[0-9a-f-]{36}$/i.test(input.id)) return { ok: false, erreur: "Demande invalide." };
    const { error } = await (await clientServeur()).rpc("marquer_soumission", { p_id: input.id, p_statut: input.statut });
    if (error) return { ok: false, erreur: error.message };
    revalidatePath("/admin");
    return { ok: true };
  } catch (e) {
    return { ok: false, erreur: e instanceof Error ? e.message : "Erreur inconnue." };
  }
}

/**
 * Crée l'événement (brouillon, à vérifier) correspondant à une soumission du
 * formulaire public « Ajouter un événement » : titre, date, lieu, description
 * et flyer sont repris de la soumission, puis la soumission passe « traite ».
 * Si un événement de même slug — ou un doublon proche — existe déjà, rien
 * n'est créé : la soumission est simplement marquée traitée.
 * (Demande de Smith, 18 déc. 2026 : « on doit pouvoir la poster ».)
 */
export async function creerEvenementDepuisSoumission(input: { id: string }): Promise<{ ok: true; id: string; deja: boolean } | { ok: false; erreur: string }> {
  try {
    const session = await lireSession();
    if (!session?.isAdmin) return { ok: false, erreur: "Accès réservé." };
    if (!/^[0-9a-f-]{36}$/i.test(input.id)) return { ok: false, erreur: "Demande invalide." };
    const supabase = await clientServeur();
    const { data: s, error } = await supabase.from("soumissions").select("id, evenement, date_evenement, lieu, details, flyer_path").eq("id", input.id).single();
    if (error || !s) return { ok: false, erreur: "Soumission introuvable." };

    const titre = String(s.evenement ?? "").trim();
    if (!titre) return { ok: false, erreur: "La soumission n'a pas de titre d'événement." };
    const slug = slugifier(titre);

    // Déjà convertie ? Même slug = même événement : aucun doublon.
    const { data: existant } = await supabase.from("events").select("id").eq("slug", slug).maybeSingle();
    if (existant) {
      await marquerTraitee(supabase, input.id);
      return { ok: true, id: existant.id as string, deja: true };
    }

    const date = analyserDateSoumission(String(s.date_evenement ?? ""), String(s.lieu ?? ""));
    if (!date) return { ok: false, erreur: `Date illisible (« ${String(s.date_evenement ?? "")} ») : crée l'événement à la main depuis la section Événements.` };

    // Flyer : copie du bucket privé des soumissions vers le bucket public des événements.
    let flyer: { storagePath: string; publicUrl: string; width: number; height: number; mime: string } | null = null;
    if (s.flyer_path) {
      const copie = await copierFlyerSoumission(supabase, String(s.flyer_path));
      if (!copie.ok) return { ok: false, erreur: copie.erreur };
      flyer = copie;
    }

    const lieu = String(s.lieu ?? "").trim();
    const details = String(s.details ?? "").trim();
    const morceaux: string[] = [];
    if (details) morceaux.push(details);
    if (lieu && !details.includes(lieu)) morceaux.push(`Lieu : ${lieu}`);
    if (date.heureAConfirmer) morceaux.push("Heure à confirmer.");
    const billets = details.match(/https?:\/\/(?:www\.)?eventbrite\.[^\s)]+/i)?.[0] ?? null;

    const res = await enregistrerEvenement({
      champs: {
        titre,
        slug,
        date_debut: date.local,
        fuseau: date.fuseau,
        ville: villeDepuisLieu(lieu),
        description: morceaux.join("\n\n") || null,
        prix: billets ? `Billets sur Eventbrite : ${billets}` : null,
        source: "manuel",
        categorie: categorieDepuisTexte(`${titre} ${details}`),
        a_verifier: true,
        statut: "brouillon",
        flyer_storage_path: flyer?.storagePath ?? null,
        flyer_url: flyer?.publicUrl ?? null,
        flyer_width: flyer?.width ?? null,
        flyer_height: flyer?.height ?? null,
        flyer_mime_type: flyer?.mime ?? null,
      },
      confirmer_doublon: false,
    });
    if (!res.ok) {
      if (res.doublon) {
        await marquerTraitee(supabase, input.id);
        return { ok: true, id: res.doublon.id, deja: true };
      }
      return { ok: false, erreur: res.erreur };
    }
    await marquerTraitee(supabase, input.id);
    revalidatePath("/admin");
    return { ok: true, id: res.id, deja: false };
  } catch (e) {
    return { ok: false, erreur: e instanceof Error ? e.message : "Erreur inconnue." };
  }
}

async function marquerTraitee(supabase: Awaited<ReturnType<typeof clientServeur>>, id: string) {
  await supabase.rpc("marquer_soumission", { p_id: id, p_statut: "traite" });
}

async function copierFlyerSoumission(
  supabase: Awaited<ReturnType<typeof clientServeur>>,
  cheminSource: string,
): Promise<{ ok: true; storagePath: string; publicUrl: string; width: number; height: number; mime: string } | { ok: false; erreur: string }> {
  const { data, error } = await supabase.storage.from("soumissions-flyers").download(cheminSource);
  if (error || !data) return { ok: false, erreur: "Flyer de la soumission illisible." };
  const octets = new Uint8Array(await data.arrayBuffer());
  let image: ReturnType<typeof inspecterImage>;
  try {
    image = inspecterImage(octets, data.type || null);
  } catch {
    return { ok: false, erreur: "Le flyer de la soumission n'est pas une image valide." };
  }
  const chemin = `flyers/${crypto.randomUUID()}.${extensionPourMime(image.mime)}`;
  const copie = new ArrayBuffer(octets.byteLength);
  new Uint8Array(copie).set(octets);
  const { error: envoi } = await supabase.storage.from("event-flyers").upload(chemin, new Blob([copie], { type: image.mime }), { contentType: image.mime, upsert: false });
  if (envoi) return { ok: false, erreur: "Copie du flyer vers les événements impossible." };
  const { data: pub } = supabase.storage.from("event-flyers").getPublicUrl(chemin);
  return { ok: true, storagePath: chemin, publicUrl: pub.publicUrl, width: image.width, height: image.height, mime: image.mime };
}

function slugifier(titre: string): string {
  return titre
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 120);
}

const MOIS_SOUMISSION: Record<string, number> = {
  january: 1, janvier: 1, february: 2, "février": 2, fevrier: 2, march: 3, mars: 3,
  april: 4, avril: 4, may: 5, mai: 5, june: 6, juin: 6, july: 7, juillet: 7,
  august: 8, "août": 8, aout: 8, september: 9, septembre: 9, october: 10, octobre: 10,
  november: 11, novembre: 11, december: 12, "décembre": 12, decembre: 12,
};

/**
 * Lit la date libre du formulaire (« Saturday, January 2, 2027 · 9:30 p.m. ET »,
 * formats anglais ou français). Sans heure lisible : 20 h 00 et mention
 * « Heure à confirmer » (règle du site). Sans date lisible : null.
 */
function analyserDateSoumission(texte: string, lieu: string): { local: string; fuseau: string; heureAConfirmer: boolean } | null {
  const t = texte.toLowerCase();
  let jour: number | null = null;
  let mois: number | null = null;
  let annee: number | null = null;
  const m1 = t.match(/([a-zàâäéèêëîïôöùûüç]+)\s+(\d{1,2})(?:st|nd|rd|th)?,?\s+(\d{4})/);
  const m2 = t.match(/(\d{1,2})\s+([a-zàâäéèêëîïôöùûüç]+)\s+(\d{4})/);
  if (m1 && MOIS_SOUMISSION[m1[1]]) {
    mois = MOIS_SOUMISSION[m1[1]];
    jour = Number(m1[2]);
    annee = Number(m1[3]);
  } else if (m2 && MOIS_SOUMISSION[m2[2]]) {
    jour = Number(m2[1]);
    mois = MOIS_SOUMISSION[m2[2]];
    annee = Number(m2[3]);
  }
  if (!jour || !mois || !annee) {
    const iso = t.match(/(\d{4})-(\d{2})-(\d{2})/);
    if (!iso) return null;
    annee = Number(iso[1]);
    mois = Number(iso[2]);
    jour = Number(iso[3]);
  }
  let heure = 20;
  let minute = 0;
  let heureAConfirmer = true;
  const h1 = t.match(/(\d{1,2})(?::(\d{2}))?\s*(a\.?m\.?|p\.?m\.?)/);
  const h2 = t.match(/(\d{1,2})\s*h\s*(\d{2})?/);
  const h3 = t.match(/(\d{1,2}):(\d{2})/);
  if (h1) {
    heure = Number(h1[1]) % 12;
    if (/p/.test(h1[3])) heure += 12;
    minute = Number(h1[2] ?? 0);
    heureAConfirmer = false;
  } else if (h2) {
    heure = Number(h2[1]);
    minute = Number(h2[2] ?? 0);
    heureAConfirmer = false;
  } else if (h3) {
    heure = Number(h3[1]);
    minute = Number(h3[2]);
    heureAConfirmer = false;
  }
  let fuseau = "America/Port-au-Prince";
  const contexte = `${t} ${lieu.toLowerCase()}`;
  if (/\b(EST|EDT|ET)\b/.test(texte) || /new york|buffalo|miami|boston/.test(contexte)) fuseau = "America/New_York";
  if (/toronto|montréal|montreal/.test(contexte)) fuseau = "America/Toronto";
  if (/paris|france/.test(contexte)) fuseau = "Europe/Paris";
  const pad = (n: number) => String(n).padStart(2, "0");
  return { local: `${annee}-${pad(mois)}-${pad(jour)}T${pad(heure)}:${pad(minute)}`, fuseau, heureAConfirmer };
}

function villeDepuisLieu(lieu: string): string | null {
  const morceaux = lieu.split(",").map((x) => x.trim()).filter(Boolean);
  if (morceaux.length >= 2) return morceaux.slice(-2).join(", ");
  return lieu || null;
}

function categorieDepuisTexte(texte: string): string {
  const t = texte.toLowerCase();
  if (/festival/.test(t)) return "festivals";
  if (/konpa|compas|gouyad/.test(t)) return "soirees-kompa";
  if (/concert/.test(t)) return "concerts";
  if (/\bbal\b|gala/.test(t)) return "bals";
  return "autre";
}
