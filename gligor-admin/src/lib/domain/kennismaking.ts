/** Mails rond de kennismaking (pure functies, zonder database). */
import { BEDANKMAIL, BEHEER, CAL_BOOKER_URL, VERPLAATSMAIL, VOORBEREIDINGSVRAGEN, WAAR } from "../content/kennismaking";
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

/**
 * Links van Cal.com om een boeking te verplaatsen of te annuleren, zoals
 * Cal.com ze zelf maakt (packages/lib/LinkBuilder.ts):
 *   {bookerUrl}/reschedule/{uid}
 *   {bookerUrl}/booking/{uid}?cancel=true
 */
export function manageLinks(uid: string, bookerUrl?: string | null): { reschedule: string; cancel: string } {
  const base = (bookerUrl || CAL_BOOKER_URL).replace(/\/+$/, "");
  const id = encodeURIComponent(uid);
  return { reschedule: `${base}/reschedule/${id}`, cancel: `${base}/booking/${id}?cancel=true` };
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
  /** Verplaatsen of annuleren, als de uid van de boeking bekend is. */
  manage?: { text: string; reschedule: { label: string; url: string }; cancel: { label: string; url: string } };
}

export interface MeetingInfo {
  name: string;
  startAt: string;
  uid?: string;
  bookerUrl?: string | null;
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
  if (c.manage) {
    parts.push(`${c.manage.text}\n${c.manage.reschedule.label}: ${c.manage.reschedule.url}\n${c.manage.cancel.label}: ${c.manage.cancel.url}`);
  }
  return parts.join("\n\n");
}

function manage(m: MeetingInfo): MailContent["manage"] {
  if (!m.uid) return undefined;
  const links = manageLinks(m.uid, m.bookerUrl);
  return {
    text: BEHEER.tekst,
    reschedule: { label: BEHEER.verplaatsen, url: links.reschedule },
    cancel: { label: BEHEER.annuleren, url: links.cancel },
  };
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
    manage: manage(m),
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
    manage: manage(m),
  };
  return { ...c, text: toText(c) };
}
