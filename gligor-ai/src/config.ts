/**
 * Alles wat Gligor zelf nog moet invullen staat hier op één plek.
 * Pas deze waarden aan en bouw de site opnieuw (`npm run build`).
 */

/** Cal.com-link: gebruikersnaam/evenement, zonder https://cal.com/ ervoor. */
export const CAL_LINK = "gligorjancev/kennismaking";

export const CONTACT = {
  email: "gligor@gligor.ai",
  /** WhatsApp-nummer in internationaal formaat, alleen cijfers (31 = Nederland). */
  whatsapp: "31628607702",
  /** Het nummer zoals bezoekers het lezen. */
  whatsappDisplay: "06 28 60 77 02",
  linkedin: "https://www.linkedin.com/in/gligor-jancev-889801299/",
};

/** Het contactformulier stuurt berichten naar het dashboard (als lead met een taak "Reageren binnen 1 werkdag"). */
export const LEAD_ENDPOINT = "https://admin.gligor.ai/api/leads";

/** Het whitepaperformulier stuurt naar het dashboard: lead, belactie, mail met de PDF en twee opvolgmails. */
export const WHITEPAPER_ENDPOINT = "https://admin.gligor.ai/api/whitepaper";

/** De whitepaper (gebouwd met gidsen/whitepaper.mjs). Zet op false om het blok op de homepage te verbergen. */
export const WHITEPAPER = {
  show: true,
  title: "Het werk dat altijd blijft liggen",
  pdf: "/downloads/whitepaper-werk-dat-blijft-liggen.pdf",
};

export const BUSINESS = {
  name: "Gligor.ai",
  /** Juridische naam zoals ingeschreven bij de KvK (eenmanszaak). */
  legalName: "Gligor Jancev",
  /** Lege velden worden op de site niet getoond. Vul ze in zodra de KvK-inschrijving rond is. */
  street: "",
  postalCity: "",
  kvk: "",
  btw: "",
};

/** Begeleiding per maand (aan mij), excl. btw. */
export const PRICE_PER_MONTH = 100;

/** Eenmalig startbedrag (inrichting + starttraining), excl. btw. */
export const START_FEE = 250;
/** AI-abonnement per gebruiker per maand, ongeveer, excl. btw. De klant betaalt dit rechtstreeks aan de aanbieder. */
export const AI_SUBSCRIPTION_PER_USER = 20;

/** Tijdbespaargarantie: minimaal zoveel uur besparing in de eerste maand, anders startbedrag terug. */
export const GUARANTEE_HOURS = 4;

/** Voorbereid voor later: tool-logo's, certificaten en reviews. */
export const SHOW_TRUST_SECTION = false;

/** Op locatie of online: tot ongeveer deze afstand kom ik langs (bij "Zo werkt het" en de FAQ). */
export const ON_SITE_NOTE = "Is het verder dan ongeveer een uur rijden, dan doen we het online.";

/** Persoonlijke zin onderaan "Over mij". Laat leeg om weg te laten. */
export const ABOUT_PERSONAL_LINE = "";

/**
 * Afgeronde cursussen, onder de tekst bij "Over mij". Elke naam linkt naar de
 * eigen verify-pagina. Voeg een regel toe om er een bij te zetten.
 */
export const CERTIFICATES = {
  provider: "Claude Academy (Anthropic)",
  courses: [
    { name: "AI Fluency: Framework and foundations", url: "https://academy.claude.com/verify/50a5b677056d5a688537842cac31d98b" },
    { name: "AI Fluency for small businesses", url: "https://academy.claude.com/verify/07cedae5530858eb8ceb710e545a8862" },
    { name: "Claude 101", url: "https://academy.claude.com/verify/84397436cfcb965bea97504cecdcff8c" },
  ],
};
