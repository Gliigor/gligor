/** Whitepaperformulier en de mails eromheen (pure functies, zonder database). */
import { z } from "zod";
import { AFMELDTEKST, AI_GEBRUIK_ZIN, WHITEPAPER, type WhitepaperMailText } from "../content/whitepaper";
import type { MailContent } from "./kennismaking";
import { HONEYPOT_FIELD, splitName } from "./leads";

export type AiUsage = "nee" | "soms" | "dagelijks";

const yes = (v: unknown) => v === true || (typeof v === "string" && ["on", "ja", "true", "1"].includes(v.trim().toLowerCase()));

const schema = z.object({
  naam: z.string().trim().min(1, "Vul je naam in.").max(120),
  email: z.email({ message: "Vul een geldig e-mailadres in." }).max(200),
  bedrijf: z.string().trim().max(160).optional().default(""),
  ai: z.enum(["nee", "soms", "dagelijks", ""]).optional().default(""),
});

export interface WhitepaperForm {
  naam: string;
  email: string;
  bedrijf: string;
  ai: AiUsage | "";
  /** Apart vinkje: ook de nieuwsbrief (AVG: los van de download). */
  nieuwsbrief: boolean;
}

export type WhitepaperParse = { kind: "ok"; data: WhitepaperForm } | { kind: "spam" } | { kind: "invalid"; error: string };

export function parseWhitepaperForm(raw: Record<string, unknown>): WhitepaperParse {
  const trap = raw[HONEYPOT_FIELD];
  if (typeof trap === "string" && trap.trim() !== "") return { kind: "spam" };
  const parsed = schema.safeParse({
    naam: raw.naam,
    email: typeof raw.email === "string" ? raw.email.trim().toLowerCase() : raw.email,
    bedrijf: raw.bedrijf ?? "",
    ai: typeof raw.ai === "string" ? raw.ai : "",
  });
  if (!parsed.success) return { kind: "invalid", error: parsed.error.issues[0]?.message ?? "Controleer het formulier." };
  return { kind: "ok", data: { ...parsed.data, nieuwsbrief: yes(raw.nieuwsbrief) } };
}

const fill = (s: string, v: Record<string, string>) => s.replace(/\{(\w+)\}/g, (_, k: string) => v[k] ?? "");

export interface WhitepaperMailVars {
  name: string;
  company?: string;
  ai?: AiUsage | "" | null;
  /** Afmeldlink (opvolgmails); leeg bij de downloadmail. */
  unsubscribeUrl?: string | null;
}

/** Tekst uit content/whitepaper.ts → een mail in de vorm van de kennismakingsmails. */
export function whitepaperMail(t: WhitepaperMailText, v: WhitepaperMailVars): MailContent {
  const first = splitName(v.name).first;
  const vars = { voornaam: first, bedrijf: v.company?.trim() || "je bedrijf", aiZin: AI_GEBRUIK_ZIN[v.ai ?? ""] };
  const paragraphs = t.alineas.map((a) => fill(a, vars)).filter((a) => a.trim() !== "");
  const button = t.knop ? { label: t.knop.label, url: t.knop.url === "whitepaper" ? WHITEPAPER.url : WHITEPAPER.afspraakUrl } : null;
  const footer = v.unsubscribeUrl ? { text: AFMELDTEKST, url: v.unsubscribeUrl } : null;
  const greeting = first ? fill(t.aanhef, vars) : t.aanhefZonderNaam;
  const parts = [greeting, ...paragraphs];
  if (button) parts.push(`${button.label}: ${button.url}`);
  parts.push(`${t.afsluiting}\n${t.ondertekening}`);
  if (footer) parts.push(`--\n${footer.text} ${footer.url}`);
  return {
    subject: t.onderwerp,
    text: parts.join("\n\n"),
    greeting,
    paragraphs,
    questions: [],
    closing: t.afsluiting,
    signature: t.ondertekening,
    button,
    footer,
  };
}

/** Afmeldlink op het dashboard (werkt zonder login). */
export function unsubscribeUrl(baseUrl: string, token: string): string {
  return `${baseUrl.replace(/\/$/, "")}/api/afmelden?t=${encodeURIComponent(token)}`;
}
