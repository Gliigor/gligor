/** Mails rond de kennismaking (pure functies, zonder database). */
import { BEDANKMAIL, VERPLAATSMAIL, VOORBEREIDINGSVRAGEN, WAAR } from "../content/kennismaking";
import { splitName } from "./leads";

const TZ = "Europe/Amsterdam";
const dayFmt = new Intl.DateTimeFormat("nl-NL", { weekday: "long", day: "numeric", month: "long", timeZone: TZ });
const timeFmt = new Intl.DateTimeFormat("nl-NL", { hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZone: TZ });

/** "dinsdag 1 december" in Amsterdamse tijd. */
export const meetingDate = (iso: string) => dayFmt.format(new Date(iso));
/** "18:00": altijd 24-uurs, in Amsterdamse tijd. */
export const meetingTime = (iso: string) => timeFmt.format(new Date(iso));

/**
 * Online of op locatie, uit de locatie van de boeking. Een web-link of een
 * Cal.com-integratie ("integrations:daily", "integrations:google:meet") is online;
 * gewone tekst is een adres.
 */
export function meetingPlace(location: string | null | undefined, meetingUrl: string | null | undefined): string {
  const loc = (location ?? "").trim();
  if (meetingUrl || /^https?:\/\//i.test(loc) || /^integrations:/i.test(loc)) return WAAR.online;
  if (loc && !/^(phone|link|attendeeInPerson|inPerson)$/i.test(loc)) return WAAR.opLocatie.replace("{adres}", loc.replace(/[.\s]+$/, ""));
  return WAAR.onbekend;
}

export interface MailContent {
  subject: string;
  /** Platte tekst (voor het logboek en mailprogramma's zonder opmaak). */
  text: string;
  greeting: string;
  paragraphs: string[];
  questions: string[];
  closing: string;
  signature: string;
  /** Knop onder de alinea's (bijv. de downloadlink van de whitepaper). */
  button?: { label: string; url: string } | null;
  /** Regel onderaan, bijv. de afmeldlink. */
  footer?: { text: string; url: string } | null;
}

export interface MeetingInfo {
  name: string;
  startAt: string;
  location?: string | null;
  meetingUrl?: string | null;
}

function fill(tpl: string, vars: Record<string, string>) {
  return tpl.replace(/\{(\w+)\}/g, (m, k: string) => (k in vars ? vars[k] : m)).replace(/\s+([.,!?])/g, "$1").trim();
}

function toText(c: Omit<MailContent, "text">): string {
  const parts = [c.greeting, ...c.paragraphs];
  if (c.questions.length) parts.push(c.questions.map((q, i) => `${i + 1}. ${q}`).join("\n"));
  parts.push(`${c.closing}\n${c.signature}`);
  return parts.join("\n\n");
}

function vars(m: MeetingInfo) {
  return {
    voornaam: splitName(m.name).first,
    datum: meetingDate(m.startAt),
    tijd: meetingTime(m.startAt),
    waar: meetingPlace(m.location, m.meetingUrl),
  };
}

/** De bedankmail met de drie voorbereidingsvragen. */
export function thanksMail(m: MeetingInfo): MailContent {
  const v = vars(m);
  const c = {
    subject: BEDANKMAIL.onderwerp,
    greeting: v.voornaam ? fill(BEDANKMAIL.aanhef, v) : BEDANKMAIL.aanhefZonderNaam,
    paragraphs: [fill(BEDANKMAIL.intro, v), BEDANKMAIL.uitleg],
    questions: [...VOORBEREIDINGSVRAGEN],
    closing: BEDANKMAIL.afsluiting,
    signature: BEDANKMAIL.ondertekening,
  };
  return { ...c, text: toText(c) };
}

/** Korte mail met de nieuwe tijd na een verplaatsing. */
export function movedMail(m: MeetingInfo): MailContent {
  const v = vars(m);
  const c = {
    subject: VERPLAATSMAIL.onderwerp,
    greeting: v.voornaam ? fill(VERPLAATSMAIL.aanhef, v) : VERPLAATSMAIL.aanhefZonderNaam,
    paragraphs: [fill(VERPLAATSMAIL.tekst, v)],
    questions: [],
    closing: VERPLAATSMAIL.afsluiting,
    signature: VERPLAATSMAIL.ondertekening,
  };
  return { ...c, text: toText(c) };
}
