/**
 * Alles rond de kennismaking op één plek: de bedankmail met de drie vragen,
 * de korte mail bij een verplaatste afspraak en de gespreksleidraad in het
 * dashboard. Pas de teksten hier aan; de rest van de code hoeft niet mee.
 *
 * Plaatshouders in de mailteksten:
 *   {voornaam}  voornaam uit de boeking ("" als die ontbreekt)
 *   {datum}     bijv. "dinsdag 1 december" (Nederlands, Europe/Amsterdam)
 *   {tijd}      bijv. "18:00" (24-uurs, Europe/Amsterdam)
 *   {waar}      zin over online of op locatie (zie hieronder)
 */

/** Afzender en antwoordadres van deze mails. */
export const KENNISMAKING_AFZENDER = { naam: "Gligor", email: "gligor@gligor.ai" };

/** De drie vragen in de bedankmail (en bovenaan de gespreksleidraad). */
export const VOORBEREIDINGSVRAGEN = [
  "Welk terugkerend werk kost jou of je team de meeste tijd of energie? Denk aan een concreet voorbeeld van deze week.",
  "Waar lopen jij of je collega's het vaakst op vast, of waar ergeren jullie je aan?",
  "Stel dat we dit over drie maanden goed geregeld hebben: wat is er dan anders?",
];

export const BEDANKMAIL = {
  onderwerp: "Bedankt voor je afspraak, alvast 3 vragen",
  aanhef: "Hoi {voornaam},",
  /** Aanhef zonder voornaam. */
  aanhefZonderNaam: "Hoi,",
  intro: "Fijn dat je een kennismaking hebt ingepland op {datum} om {tijd}. {waar}",
  uitleg:
    "We hebben 30 minuten. Om er het meeste uit te halen, vraag ik je om alvast over drie dingen na te denken. Opschrijven hoeft niet, maar mag altijd: je kunt gewoon op deze mail antwoorden.",
  afsluiting: "Tot dan!",
  ondertekening: "Gligor",
};

export const VERPLAATSMAIL = {
  onderwerp: "Je afspraak is verplaatst",
  aanhef: "Hoi {voornaam},",
  aanhefZonderNaam: "Hoi,",
  tekst: "Je kennismaking staat nu op {datum} om {tijd}. {waar}",
  afsluiting: "Tot dan!",
  ondertekening: "Gligor",
};

/**
 * Links om de afspraak zelf te verplaatsen of te annuleren (pagina's van
 * Cal.com). Staan onderaan de bedankmail en de verplaatsmail.
 */
export const BEHEER = {
  tekst: "Past het toch niet? Dan kun je de afspraak zelf verplaatsen of annuleren.",
  verplaatsen: "Afspraak verplaatsen",
  annuleren: "Afspraak annuleren",
};

/** Basisadres van de Cal.com-boekingspagina's als de webhook er geen meestuurt. */
export const CAL_BOOKER_URL = "https://cal.com";

/** Zin over de plek van de afspraak. {adres} is het adres uit de boeking. */
export const WAAR = {
  online: "Online, via de link in je agenda.",
  opLocatie: "Ik kom naar: {adres}.",
  onbekend: "Hoe we elkaar spreken, staat in je agenda.",
};

// ---------------------------------------------------------------------------
// Gespreksleidraad (alleen zichtbaar in het dashboard)
// ---------------------------------------------------------------------------

export interface LeidraadStap {
  titel: string;
  tijd?: string;
  punten: string[];
}

export const GESPREKSLEIDRAAD: LeidraadStap[] = [
  {
    titel: "Opening",
    tijd: "0–3 min",
    punten: [
      "Stel jezelf kort voor.",
      "\"Aan het eind weten we allebei of ik je kan helpen.\"",
      "Vraag of 30 minuten nog uitkomt.",
    ],
  },
  {
    titel: "Het bedrijf",
    tijd: "3–8 min",
    punten: ["Wat doen jullie, en voor wie?", "Met hoeveel mensen, en wie doet wat?", "Hoe ziet een gewone week eruit?"],
  },
  {
    titel: "Het probleem",
    tijd: "8–18 min",
    punten: [
      "Waar gaat de tijd naartoe?",
      "Wanneer ging het voor het laatst mis, en wat gebeurde er toen?",
      "Hoe vaak komt dat voor, en hoeveel tijd kost het?",
      "Wat hebben jullie al geprobeerd?",
      "Hoe zit het bij je collega's?",
    ],
  },
  {
    titel: "Hoe voelt het",
    tijd: "doorvragen",
    punten: ["Wat doet dit met je avonden, je klanten of je team?", "Wat gebeurt er als er niets verandert?"],
  },
  {
    titel: "Gewenste uitkomst",
    tijd: "18–24 min",
    punten: [
      "Over drie maanden is het opgelost: wat is er anders?",
      "Waaraan merk je dat?",
      "Wat is het belangrijkst om als eerste aan te pakken?",
    ],
  },
  {
    titel: "Past het?",
    tijd: "24–28 min",
    punten: [
      "Vertel eerlijk wat je als eerste zou doen, en of het past.",
      "Noem de prijzen kort en transparant: implementatie, maandbedrag en het eigen AI-abonnement.",
      "Vraag: online of op locatie?",
    ],
  },
  {
    titel: "Afronden",
    tijd: "28–30 min",
    punten: [
      "Wat is de vervolgstap, wie doet wat, en wanneer?",
      "Bijvoorbeeld: een intakelink sturen of een tweede afspraak plannen.",
    ],
  },
];

export const GESPREKSTIPS = [
  "Laat stiltes vallen.",
  "Vat samen in de woorden van de klant.",
  "Vraag: \"Kun je een voorbeeld geven?\"",
  "Luister meer dan je praat.",
  "Beloof niets wat je niet zeker weet.",
];
