/**
 * De whitepaper op gligor.ai en de mails eromheen. Pas de teksten hier aan; de
 * rest van de code hoeft niet mee.
 *
 * Plaatshouders:
 *   {voornaam}  voornaam uit het formulier ("" als die ontbreekt)
 *   {bedrijf}   bedrijfsnaam, of "je bedrijf"
 */

export const WHITEPAPER = {
  titel: "Het werk dat altijd blijft liggen",
  /** Publieke link naar de PDF (gligor-ai/public/downloads, gebouwd met gidsen/whitepaper.mjs). */
  url: "https://gligor.ai/downloads/whitepaper-werk-dat-blijft-liggen.pdf",
  /** Waar de bezoeker een gratis AI-scan plant. */
  afspraakUrl: "https://gligor.ai/#kennismaken",
  afzender: { naam: "Gligor", email: "gligor@gligor.ai" },
};

/** Antwoord op "Gebruik je al AI?" → een zin in de eerste mail. */
export const AI_GEBRUIK_ZIN: Record<"nee" | "soms" | "dagelijks" | "", string> = {
  nee: "Je schreef dat je nog niet met AI werkt. Dan is figuur 3 op pagina 1 een goed begin: de eerste stap is kleiner dan je denkt.",
  soms: "Je schreef dat je AI af en toe gebruikt. Dan zit de meeste winst in de stap van losse vragen naar vaste opdrachten (figuur 3).",
  dagelijks: "Je gebruikt AI al dagelijks, mooi. Dan zit de winst vooral in de werkstromen op pagina 2: AI in je gewone werk, niet ernaast.",
  "": "",
};

export interface WhitepaperMailText {
  onderwerp: string;
  aanhef: string;
  aanhefZonderNaam: string;
  alineas: string[];
  knop?: { label: string; url: "whitepaper" | "afspraak" };
  afsluiting: string;
  ondertekening: string;
}

/** Direct na het formulier: de whitepaper. */
export const MAIL_DOWNLOAD: WhitepaperMailText = {
  onderwerp: "Je whitepaper: Het werk dat altijd blijft liggen",
  aanhef: "Hoi {voornaam},",
  aanhefZonderNaam: "Hoi,",
  alineas: [
    "Dank je wel voor je interesse. Hieronder vind je de whitepaper: twee pagina's, in vijf minuten gelezen.",
    "Het gaat over het lijstje dat elke ondernemer heeft: de verbeteringen die je bedrijf het meest opleveren, maar die nooit aan de beurt komen omdat het gewone werk altijd voorgaat.",
    "{aiZin}",
    "Eén tip: neem de drie vragen op pagina 2 even mee in je week. Het antwoord op de eerste vraag is meestal de plek waar AI je het snelst tijd teruggeeft.",
  ],
  knop: { label: "Download de whitepaper (PDF)", url: "whitepaper" },
  afsluiting: "Vragen of gedachten? Antwoord gewoon op deze mail, die komt rechtstreeks bij mij.",
  ondertekening: "Gligor",
};

/** Drie dagen later, als er nog geen afspraak is. */
export const MAIL_DAG3: WhitepaperMailText = {
  onderwerp: "Wat staat er bovenaan jouw lijstje?",
  aanhef: "Hoi {voornaam},",
  aanhefZonderNaam: "Hoi,",
  alineas: [
    "Een paar dagen geleden stuurde ik je de whitepaper over het werk dat altijd blijft liggen. Ik ben benieuwd: wat staat er bij jou al het langst op het lijstje?",
    "Bij de ondernemers die ik spreek is het vaak iets als offertes die niet worden opgevolgd, prijzen die al lang niet meer kloppen, of een werkinstructie voor een nieuwe collega die er nog steeds niet is.",
    "Antwoord gerust met één zin. Ik lees alles zelf en stuur je een concrete tip terug, ook als je verder niets met mij wilt.",
  ],
  afsluiting: "Groet,",
  ondertekening: "Gligor",
};

/** Een week na de download, als er nog geen afspraak is. Laatste mail van de reeks. */
export const MAIL_DAG7: WhitepaperMailText = {
  onderwerp: "Zullen we jouw week samen doorlopen?",
  aanhef: "Hoi {voornaam},",
  aanhefZonderNaam: "Hoi,",
  alineas: [
    "Nog één laatste mail over de whitepaper, daarna laat ik je met rust.",
    "Wil je weten hoeveel tijd er bij {bedrijf} vrij te maken is? Plan dan een gratis AI-scan van 30 minuten. We lopen samen je week door, ik laat het live zien op een van jouw eigen offertes of mails, en je krijgt drie werkstromen op volgorde van tijdwinst.",
    "Geen verkooppraatje. Ga je daarna liever zelf aan de slag, dan is dat ook prima.",
  ],
  knop: { label: "Plan je gratis AI-scan", url: "afspraak" },
  afsluiting: "Hartelijke groet,",
  ondertekening: "Gligor",
};

/** Opvolgmails: na hoeveel dagen, en welke tekst. */
export const OPVOLGMAILS = [
  { stap: "dag3", dagen: 3, tekst: MAIL_DAG3 },
  { stap: "dag7", dagen: 7, tekst: MAIL_DAG7 },
] as const;

/** Onderaan de opvolgmails en de nieuwsbrief. */
export const AFMELDTEKST = "Liever geen mails meer van mij? Afmelden kan met één klik:";
