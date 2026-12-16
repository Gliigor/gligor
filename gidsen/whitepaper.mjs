/**
 * Whitepaper (lead magnet) voor gligor.ai: twee pagina's A4 in de huisstijl.
 *
 *   npm install && npm run whitepaper
 *
 * Schrijft pdf/whitepaper-werk-dat-blijft-liggen.pdf en zet een kopie in
 * ../gligor-ai/public/downloads/, waar de mail met de downloadlink naar wijst.
 * Met --preview komen er ook PNG's van beide pagina's in pdf/preview/.
 * Vereist Playwright met Chromium, en `npm install` in ../gligor-ai (lettertype en logo).
 */
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import QRCode from "qrcode";

const require = createRequire(import.meta.url);
const { chromium } = require("playwright");

const root = path.dirname(fileURLToPath(import.meta.url));
const site = path.join(root, "..", "gligor-ai");
const FILE = "whitepaper-werk-dat-blijft-liggen.pdf";
const BOOK_URL = "https://gligor.ai/#kennismaken";

const font = (f) =>
  "data:font/woff2;base64," +
  fs.readFileSync(path.join(site, "node_modules/@fontsource-variable/dm-sans/files", f)).toString("base64");
const logo = fs.readFileSync(path.join(site, "public/logo.svg"), "utf8").replace("<svg", '<svg class="logo"');
const qr = await QRCode.toString(BOOK_URL, { type: "svg", margin: 0, color: { dark: "#0a0a0b", light: "#00000000" } });

// ---------------------------------------------------------------------------
// Inhoud
// ---------------------------------------------------------------------------

/** Rekenvoorbeeld (uren per week): voor en na. Geen gemiddelde, een voorbeeldweek. */
const week = [
  ["E-mail beantwoorden", 4, 2.5],
  ["Offertes en prijsopgaven", 3, 1],
  ["Vaste klantvragen (WhatsApp)", 2.5, 1],
  ["Bonnetjes en facturen overtypen", 2, 0.5],
  ["Posts en reviews", 1.5, 0.5],
];
const before = week.reduce((s, r) => s + r[1], 0);
const after = week.reduce((s, r) => s + r[2], 0);
const saved = before - after;
const nl = (n) => String(n).replace(".", ",");
const max = Math.max(...week.map((r) => r[1]));

const flows = [
  {
    n: "01",
    title: "Offertes en e-mails",
    steps: ["Aanvraag via mail of app", "AI maakt een concept met jouw prijzen en toon", "Jij leest na en past aan", "Verstuurd, met herinnering na 5 dagen"],
    you: "Nakijken en versturen",
    gain: "Van een avond naar een kwartier",
  },
  {
    n: "02",
    title: "Vaste klantvragen",
    steps: ["Vraag komt binnen", "AI herkent de vraag", "Kant-en-klaar antwoord of een concept", "Lastige vragen gaan naar jou"],
    you: "Alleen de uitzonderingen",
    gain: "Openingstijden, prijzen, levertijd: één tik",
  },
  {
    n: "03",
    title: "Bonnetjes en facturen",
    steps: ["Stapel PDF's en foto's", "AI leest bedragen en datums uit", "Nette tabel in Excel", "Jij ziet alleen wat afwijkt"],
    you: "Controleren wat opvalt",
    gain: "Geen overtypwerk meer",
  },
  {
    n: "04",
    title: "Posts en reviews",
    steps: ["15 minuten op maandag", "AI maakt 3 posts uit jouw week", "Reviews beantwoord in jouw toon", "Jij kiest en plant in"],
    you: "Kiezen wat erop gaat",
    gain: "Elke week zichtbaar, zonder avondwerk",
  },
];

const arrow = `<svg class="arr" viewBox="0 0 12 12" aria-hidden="true"><path d="M2 6h7M6 2.5 9.5 6 6 9.5" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
const check = `<svg class="chk" viewBox="0 0 12 12" aria-hidden="true"><path d="M2.5 6.4 5 8.8l4.6-5.6" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>`;

// ---------------------------------------------------------------------------
// Opmaak
// ---------------------------------------------------------------------------

const css = `
@font-face { font-family: "DM"; src: url(${font("dm-sans-latin-wght-normal.woff2")}) format("woff2"); font-weight: 100 1000; }
@font-face { font-family: "DM"; font-style: italic; src: url(${font("dm-sans-latin-wght-italic.woff2")}) format("woff2"); font-weight: 100 1000; }
@page { size: A4; margin: 0; }
:root { --fg:#0a0a0b; --ink:#3a3d40; --muted:#6b6f73; --line:#e6e8e7; --mist:#f6f7f6; --accent:#0e8f50; --brand:#3ee08f; --block:#0a0a0b; --mint:#e9f9f0; }
* { box-sizing: border-box; }
html { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
body { margin: 0; font-family: "DM", system-ui, sans-serif; font-size: 8.9pt; line-height: 1.5; color: var(--ink); }
.page { width: 210mm; height: 297mm; padding: 0 14mm 11mm; position: relative; overflow: hidden; break-after: page; display: flex; flex-direction: column; }
.page:last-child { break-after: auto; }
.page > * { flex-shrink: 0; }
h1, h2, h3, h4 { color: var(--fg); letter-spacing: -0.025em; margin: 0; text-wrap: balance; }
p { margin: 0 0 6px; text-wrap: pretty; }
strong { color: var(--fg); }
em { font-style: italic; }
.kicker { font-size: 7pt; font-weight: 700; letter-spacing: .14em; text-transform: uppercase; color: var(--accent); }
.logo { height: 17px; width: auto; display: block; }
.on-dark .logo path:first-child { fill: #ededed; }
.on-dark .logo path:last-child { fill: var(--brand); }

/* Kop pagina 1 */
.hero { margin: 0 -14mm; padding: 8mm 14mm 6mm; background: var(--block); color: #c4c4cb; position: relative; overflow: hidden; }
.hero::after { content: ""; position: absolute; right: -40mm; top: -50mm; width: 120mm; height: 120mm; border-radius: 50%;
  background: radial-gradient(circle, rgb(62 224 143 / .28), rgb(62 224 143 / 0) 65%); }
.hero .top { display: flex; justify-content: space-between; align-items: center; position: relative; z-index: 1; }
.hero .top .kicker { color: var(--brand); }
.hero h1 { color: #fff; font-size: 28pt; line-height: 1.02; letter-spacing: -0.035em; margin-top: 5mm; max-width: 150mm; position: relative; z-index: 1; }
.hero h1 em { color: var(--brand); font-style: italic; }
.hero .sub { margin-top: 3mm; font-size: 10.5pt; line-height: 1.4; color: #c4c4cb; max-width: 140mm; position: relative; z-index: 1; }

.lead { margin: 4.5mm 0 3.5mm; display: grid; grid-template-columns: 1fr 52mm; gap: 8mm; align-items: start; }
.lead p { font-size: 10pt; line-height: 1.45; color: var(--fg); margin: 0; }
.lead p::first-letter { float: left; font-size: 27pt; line-height: .9; font-weight: 700; color: var(--accent); margin: 2px 6px 0 0; }
.pull { border-left: 3px solid var(--brand); padding: 1mm 0 1mm 4mm; font-size: 9.4pt; line-height: 1.35; font-weight: 600; color: var(--fg); font-style: italic; }

.cols { display: grid; grid-template-columns: 1fr 1fr; gap: 7mm; }
.cols.bottom { grid-template-columns: 1.2fr 1fr; margin-top: 3.6mm; align-items: start; }
.col > * + * { margin-top: 3.6mm; }
h2 { font-size: 13pt; line-height: 1.15; margin-bottom: 2mm; }
h2 .num { color: var(--accent); font-weight: 700; margin-right: 5px; }

figure { margin: 0; border: 1px solid var(--line); border-radius: 8px; padding: 3.4mm 3.6mm; background: #fff; }
figcaption { font-size: 7pt; font-weight: 700; letter-spacing: .1em; text-transform: uppercase; color: var(--muted); margin-bottom: 3mm; display: flex; justify-content: space-between; }
figcaption b { color: var(--accent); }
.note { font-size: 7pt; color: var(--muted); margin: 2.5mm 0 0; line-height: 1.35; }

/* Figuur 1: kwadrant */
.matrix { display: grid; grid-template-columns: 5mm 1fr 1fr; grid-template-rows: 1fr 1fr 5mm; gap: 1.6mm; }
.matrix .q { border-radius: 6px; padding: 2.4mm 2.6mm; font-size: 7.4pt; line-height: 1.35; background: var(--mist); min-height: 22mm; }
.matrix .q h4 { font-size: 7.8pt; margin-bottom: 1mm; letter-spacing: -0.01em; }
.matrix .q.hot { background: var(--mint); border: 1.4px solid var(--brand); }
.matrix .q.hot h4 { color: #0b4d2a; }
.matrix .q.ai { background: var(--block); color: #c4c4cb; }
.matrix .q.ai h4 { color: #fff; }
.matrix .q.ai .tag { display: inline-block; margin-top: 1.5mm; background: var(--brand); color: var(--fg); font-weight: 700; font-size: 6.6pt; padding: .4mm 1.8mm; border-radius: 99px; }
.matrix .ax { font-size: 6.4pt; font-weight: 700; letter-spacing: .08em; text-transform: uppercase; color: var(--muted); display: flex; align-items: center; justify-content: center; }
.matrix .ax.y { writing-mode: vertical-rl; transform: rotate(180deg); }

/* Figuur 2: staven */
.bars { display: grid; gap: 1.6mm; }
.bar .lbl { display: flex; justify-content: space-between; font-size: 7.6pt; color: var(--fg); margin-bottom: .8mm; }
.bar .lbl span:last-child { color: var(--muted); font-variant-numeric: tabular-nums; }
.bar .track { position: relative; height: 3.2mm; background: var(--mist); border-radius: 99px; }
.bar .was { position: absolute; inset: 0 auto 0 0; background: #d6dad8; border-radius: 99px; }
.bar .now { position: absolute; inset: 0 auto 0 0; background: var(--fg); border-radius: 99px; }
.legend { display: inline-flex; gap: 3mm; margin-right: 2mm; }
.legend i { display: inline-block; width: 8px; height: 8px; border-radius: 2px; margin-right: 4px; vertical-align: -1px; }
.total { margin-top: 2.4mm; padding-top: 2.4mm; border-top: 1px solid var(--line); display: flex; align-items: baseline; justify-content: space-between; }
.total .big { font-size: 18pt; font-weight: 700; color: var(--accent); letter-spacing: -0.03em; line-height: 1; }
.total .txt { font-size: 7.6pt; color: var(--ink); text-align: right; max-width: 42mm; line-height: 1.3; }

/* Figuur 3: trap */
.ladder { display: grid; grid-template-columns: repeat(3, 1fr); gap: 1.6mm; align-items: end; }
.step { border-radius: 6px; padding: 2.4mm; font-size: 7.2pt; line-height: 1.35; background: var(--mist); display: flex; flex-direction: column; }
.step .lv { font-size: 6.4pt; font-weight: 700; letter-spacing: .1em; text-transform: uppercase; color: var(--muted); }
.step h4 { font-size: 8.4pt; margin: .6mm 0 1mm; }
.step .win { margin-top: auto; padding-top: 1.6mm; font-weight: 700; color: var(--fg); font-size: 7.6pt; }
.step:nth-child(1) { min-height: 16mm; }
.step:nth-child(2) { min-height: 20mm; background: var(--mint); }
.step:nth-child(2) .win { color: #0b4d2a; }
.step:nth-child(3) { min-height: 24mm; background: var(--block); color: #c4c4cb; }
.step:nth-child(3) h4 { color: #fff; }
.step:nth-child(3) .lv { color: var(--brand); }
.step:nth-child(3) .win { color: var(--brand); }
.youarehere { font-size: 7pt; color: var(--muted); margin: 2mm 0 0; line-height: 1.35; }
.youarehere b { color: var(--fg); }

.selfcheck { list-style: none; padding: 0; margin: 0; }
.selfcheck li { display: flex; gap: 2.2mm; padding: 1mm 0; border-bottom: 1px dashed var(--line); font-size: 8.4pt; }
.selfcheck li:last-child { border-bottom: 0; }
.selfcheck .box { flex: none; width: 3.2mm; height: 3.2mm; border: 1.3px solid var(--accent); border-radius: 2px; margin-top: .7mm; }

/* Pagina 2 */
.bandtop { margin: 0 -14mm; padding: 6mm 14mm 5mm; border-bottom: 1px solid var(--line); display: flex; justify-content: space-between; align-items: center; }
.intro2 { display: grid; grid-template-columns: 1fr 70mm; gap: 8mm; margin: 5mm 0 4mm; align-items: end; }
.intro2 h2 { font-size: 19pt; line-height: 1.05; margin: 1.5mm 0 0; }
.intro2 p { margin: 0; font-size: 9pt; }

.flows { display: grid; grid-template-columns: 1fr 1fr; gap: 3.4mm; }
.flow { border: 1px solid var(--line); border-radius: 8px; padding: 3.6mm 4mm 3.4mm; display: flex; flex-direction: column; }
.flow .hd { display: flex; align-items: baseline; gap: 2mm; margin-bottom: 2.6mm; }
.flow .hd .n { font-size: 7pt; font-weight: 700; color: var(--accent); letter-spacing: .08em; }
.flow .hd h3 { font-size: 10.5pt; }
.chain { display: flex; align-items: stretch; gap: 1mm; }
.chip { flex: 1; border-radius: 5px; padding: 1.8mm 1.8mm; font-size: 6.9pt; line-height: 1.28; background: var(--mist); color: var(--fg); display: flex; align-items: center; }
.chip.ai { background: var(--block); color: #fff; }
.chip.you { background: var(--mint); color: #0b4d2a; font-weight: 600; box-shadow: inset 0 0 0 1.2px var(--brand); }
.arr { flex: none; width: 2.6mm; align-self: center; color: var(--muted); }
.flow .ft { display: flex; justify-content: space-between; gap: 3mm; margin-top: 2.6mm; font-size: 7.3pt; color: var(--muted); }
.flow .ft b { color: var(--fg); }
.flow .ft .gain { color: var(--accent); font-weight: 700; text-align: right; }
.key { display: flex; gap: 4mm; font-size: 7pt; color: var(--muted); margin-top: 2.6mm; }
.key i { display: inline-block; width: 8px; height: 8px; border-radius: 2px; margin-right: 4px; vertical-align: -1px; }

.row2 { display: grid; grid-template-columns: 1.05fr 1fr; gap: 7mm; margin-top: 4mm; }
.stat { display: flex; gap: 4mm; align-items: center; margin-bottom: 3mm; }
.stat .big { white-space: nowrap; font-size: 34pt; font-weight: 700; color: var(--fg); letter-spacing: -0.04em; line-height: .9; }
.stat .big small { font-size: 12pt; color: var(--accent); letter-spacing: -0.01em; }
.stat .eq { font-size: 8pt; color: var(--ink); line-height: 1.35; }
.list { list-style: none; padding: 0; margin: 0; }
.list li { display: flex; gap: 2mm; padding: 1.1mm 0; font-size: 8.6pt; color: var(--fg); }
.chk { flex: none; width: 3.4mm; height: 3.4mm; color: var(--accent); margin-top: .5mm; }
.qs { counter-reset: q; list-style: none; padding: 0; margin: 0; }
.qs li { counter-increment: q; position: relative; padding: 2mm 0 2mm 9mm; border-bottom: 1px solid var(--line); font-size: 9pt; color: var(--fg); font-weight: 600; line-height: 1.35; }
.qs li:last-child { border-bottom: 0; }
.qs li::before { content: counter(q); position: absolute; left: 0; top: 1.8mm; width: 6mm; height: 6mm; border-radius: 50%; background: var(--brand); color: var(--fg); font-size: 8pt; font-weight: 700; display: flex; align-items: center; justify-content: center; }
.qs li span { display: block; font-weight: 400; color: var(--muted); font-size: 7.8pt; margin-top: .5mm; }
.safe { margin-top: 3.5mm; font-size: 7.6pt; color: var(--ink); background: var(--mist); border-radius: 6px; padding: 2.6mm 3mm; line-height: 1.4; }
.safe b { color: var(--fg); }

.cta { margin-top: auto; flex-shrink: 0; background: var(--block); border-radius: 10px; padding: 6mm 6mm; display: grid; grid-template-columns: 1fr 30mm; gap: 6mm; align-items: center; color: #c4c4cb; position: relative; overflow: hidden; }
.cta::after { content: ""; position: absolute; left: -30mm; bottom: -60mm; width: 110mm; height: 110mm; border-radius: 50%; background: radial-gradient(circle, rgb(62 224 143 / .22), rgb(62 224 143 / 0) 65%); }
.cta > * { position: relative; z-index: 1; }
.cta .kicker { color: var(--brand); }
.cta h3 { color: #fff; font-size: 16pt; line-height: 1.1; margin: 1.5mm 0 2mm; }
.cta p { font-size: 8.8pt; margin: 0 0 3mm; max-width: 120mm; }
.cta .who { display: flex; flex-wrap: wrap; gap: 1mm 5mm; font-size: 8pt; color: #ededed; }
.cta .who b { color: var(--brand); font-weight: 700; }
.cta .qr { background: #fff; border-radius: 8px; padding: 2.6mm; }
.cta .qr svg { display: block; width: 100%; height: auto; }
.cta .qr div { text-align: center; font-size: 6.4pt; color: var(--fg); font-weight: 700; margin-top: 1.4mm; letter-spacing: .02em; }
.foot { display: flex; justify-content: space-between; font-size: 6.8pt; color: var(--muted); margin-top: 3mm; }
`;

// ---------------------------------------------------------------------------
// Pagina's
// ---------------------------------------------------------------------------

const page1 = `
<section class="page">
  <header class="hero on-dark">
    <div class="top">${logo}<span class="kicker">Whitepaper · december 2026</span></div>
    <h1>Het werk dat <em>altijd</em> blijft liggen</h1>
    <p class="sub">Waarom de verbeteringen die je bedrijf het meest opleveren nooit aan de beurt komen, en hoe AI daar elke week uren voor vrijmaakt.</p>
  </header>

  <div class="lead">
    <p>Elke ondernemer heeft een lijstje. Offertes die beter opgevolgd moeten worden. Prijzen die al een jaar niet meer kloppen. Een nieuwe medewerker die eigenlijk een werkinstructie nodig heeft. Iedereen weet dat het belangrijk is. Niemand heeft er tijd voor. Dit stuk gaat over dat lijstje, en over hoe je er weer aan toekomt.</p>
    <div class="pull">“Het probleem is niet dat je te weinig doet. Het probleem is dat het verkeerde werk altijd voorgaat.”</div>
  </div>

  <div class="cols">
    <div class="col">
      <div>
        <h2><span class="num">1</span>Druk zijn is niet het probleem</h2>
        <p>De uren van een kleine ondernemer gaan zelden naar moeilijk werk. Ze gaan naar <strong>terugkerend werk</strong>: mails beantwoorden, offertes typen, dezelfde vraag voor de tiende keer uitleggen, bonnetjes overtypen. Niet lastig, wel altijd er. En omdat het dringend voelt, gaat het altijd voor.</p>
        <p>Wat blijft liggen, is juist het werk dat je bedrijf beter maakt: het groene vak hieronder. Nooit dringend, dus nooit aan de beurt.</p>
      </div>
      <figure>
        <figcaption><span>Figuur 1 · Waar je week naartoe gaat</span></figcaption>
        <div class="matrix">
          <div class="ax y">Dringend</div>
          <div class="q"><h4>Brandjes</h4>Een klacht, een levering die misgaat, een zieke medewerker. Moet nu, door jou.</div>
          <div class="q ai"><h4>Terugkerend werk</h4>Mail, offertes, vaste vragen, bonnetjes, posts. Moet nu, maar niet per se door jou.<br><span class="tag">AI doet het voorwerk</span></div>
          <div class="ax y">Niet dringend</div>
          <div class="q hot"><h4>Het lijstje</h4>Offertes opvolgen, prijzen herzien, werkinstructies, die nieuwe dienst. Levert het meest op.</div>
          <div class="q"><h4>Ruis</h4>Zoeken naar dat ene bestand, twee keer hetzelfde invoeren, onnodig overleg.</div>
          <div></div>
          <div class="ax">Belangrijk</div>
          <div class="ax">Minder belangrijk</div>
        </div>
        <p class="note">Haal je het voorwerk uit het zwarte vak, dan komt er elke week tijd vrij voor het groene.</p>
      </figure>
    </div>

    <div class="col">
      <figure>
        <figcaption><span>Figuur 2 · Een gewone week</span><b>uren per week</b></figcaption>
        <div class="bars">
          ${week
            .map(
              ([label, b, a]) => `<div class="bar"><div class="lbl"><span>${label}</span><span>${nl(b)} → ${nl(a)} u</span></div>
            <div class="track"><div class="was" style="width:${(b / max) * 100}%"></div><div class="now" style="width:${(a / max) * 100}%"></div></div></div>`,
            )
            .join("")}
        </div>
        <div class="total"><span class="big">${nl(saved)} uur</span><span class="txt">per week terug, van ${nl(before)} naar ${nl(after)} uur aan terugkerend werk.</span></div>
        <p class="note"><span class="legend"><span><i style="background:#d6dad8"></i>Nu</span><span><i style="background:#0a0a0b"></i>Met ingerichte AI</span></span> Rekenvoorbeeld voor een klein team, geen gemiddelde.</p>
      </figure>
      <div>
        <h2><span class="num">2</span>Gebruik je al AI? Dan zit de winst in de volgende stap</h2>
        <p>Een mailtje herschrijven met ChatGPT of Copilot scheelt minuten. Maar elke keer leg je opnieuw uit wie je bent, wat je kost en hoe je klinkt. De uren zitten in de stap daarna: je prijslijst, je toon en je werkwijze <strong>één keer vastleggen</strong>, zodat AI het voorwerk doet in je gewone werk. Jij leest na en beslist.</p>
      </div>
    </div>
  </div>
  <div class="cols bottom">
    <figure>
      <figcaption><span>Figuur 3 · Drie niveaus van AI</span><b>winst per week</b></figcaption>
      <div class="ladder">
        <div class="step"><span class="lv">Niveau 1</span><h4>Losse vragen</h4>Elke keer opnieuw uitleggen.<span class="win">Minuten</span></div>
        <div class="step"><span class="lv">Niveau 2</span><h4>Vaste opdrachten</h4>Prijzen, toon en voorbeelden staan klaar.<span class="win">1 tot 3 uur</span></div>
        <div class="step"><span class="lv">Niveau 3</span><h4>Ingerichte werkstromen</h4>AI doet het voorwerk in je mail en administratie.<span class="win">4 tot 8 uur</span></div>
      </div>
      <p class="youarehere">De meeste ondernemers die ik spreek staan op <b>niveau 1</b>. De sprong naar 3 kost een paar dagdelen, geen maanden. Indicatie.</p>
    </figure>
    <div>
      <h2><span class="num">3</span>Herken je dit?</h2>
      <ul class="selfcheck">
        <li><span class="box"></span>Ik schrijf offertes of mails ’s avonds, overdag lukt het niet.</li>
        <li><span class="box"></span>Ik typ steeds hetzelfde antwoord op dezelfde vragen.</li>
        <li><span class="box"></span>Er staat iets al maanden op mijn lijstje.</li>
        <li><span class="box"></span>Ik gebruik ChatGPT wel eens, maar het scheelt geen uren.</li>
      </ul>
      <p class="note">Twee of meer aangevinkt? Dan zit er tijd voor je in de werkstromen op de volgende pagina.</p>
    </div>
  </div>
</section>`;

const page2 = `
<section class="page">
  <div class="bandtop">${logo}<span class="kicker">Het werk dat altijd blijft liggen · 2 / 2</span></div>

  <div class="intro2">
    <div><span class="kicker">4 · Werkstromen</span><h2>Vier werkstromen die je volgende week al kunt gebruiken</h2></div>
    <p>Elke werkstroom volgt hetzelfde patroon: AI doet het voorwerk, jij houdt de controle. Je werkt in de tools die je al hebt, zoals Outlook, Gmail, Word, Excel en WhatsApp.</p>
  </div>

  <div class="flows">
    ${flows
      .map(
        (f) => `<div class="flow">
      <div class="hd"><span class="n">${f.n}</span><h3>${f.title}</h3></div>
      <div class="chain">
        <div class="chip">${f.steps[0]}</div>${arrow}
        <div class="chip ai">${f.steps[1]}</div>${arrow}
        <div class="chip you">${f.steps[2]}</div>${arrow}
        <div class="chip">${f.steps[3]}</div>
      </div>
      <div class="ft"><span>Jij doet nog: <b>${f.you}</b></span><span class="gain">${f.gain}</span></div>
    </div>`,
      )
      .join("")}
  </div>
  <div class="key"><span><i style="background:#f6f7f6;box-shadow:inset 0 0 0 1px #e6e8e7"></i>Zoals nu</span><span><i style="background:#0a0a0b"></i>AI doet het voorwerk</span><span><i style="background:#e9f9f0;box-shadow:inset 0 0 0 1.2px #3ee08f"></i>Jij beslist</span></div>

  <div class="row2">
    <div>
      <span class="kicker">5 · De tijd die vrijkomt</span>
      <div class="stat" style="margin-top:2mm">
        <span class="big">230<small> uur</small></span>
        <span class="eq">5 uur per week × 46 werkweken. Dat zijn bijna <strong>zes volle werkweken</strong> per jaar, alleen al voor jou.</span>
      </div>
      <p>Die tijd is pas iets waard als je hem ergens aan besteedt. Zet hem op je lijstje:</p>
      <ul class="list">
        <li>${check}Offertes opvolgen die nu blijven hangen</li>
        <li>${check}Je prijzen en marges eindelijk herzien</li>
        <li>${check}Een werkinstructie voor nieuwe mensen</li>
        <li>${check}Die nieuwe dienst of klantgroep uitwerken</li>
        <li>${check}Of gewoon: om vijf uur naar huis</li>
      </ul>
    </div>
    <div>
      <span class="kicker">6 · Drie vragen voor deze week</span>
      <ol class="qs" style="margin-top:2mm">
        <li>Welke klus doe je elke week opnieuw, op bijna dezelfde manier?<span>Dat is je eerste werkstroom.</span></li>
        <li>Wat staat er al langer dan drie maanden op je lijstje?<span>Dat is waar je tijd naartoe moet.</span></li>
                <li>Wat zou je doen als je morgen twee weken uitvalt?<span>Werk dat vastligt, loopt ook zonder jou door.</span></li>
      </ol>
      <div class="safe"><b>Jij blijft eigenaar.</b> Je AI-account staat op jouw naam, je gegevens blijven van jou, en AI verstuurt niets zonder dat jij het gezien hebt. Ik richt het in volgens de AVG, met een verwerkersovereenkomst.</div>
    </div>
  </div>

  <div class="cta on-dark">
    <div>
      <span class="kicker">Gratis AI-scan · 30 minuten</span>
      <h3>Zullen we jouw lijstje samen bekijken?</h3>
      <p>We lopen je week door en ik laat het live zien op een van jouw eigen offertes of mails. Je gaat weg met drie werkstromen, op volgorde van tijdwinst. Geen verkooppraatje, ook als je daarna zelf verdergaat.</p>
      <div class="who"><span><b>Gligor Jancev</b>, Gligor.ai</span><span>gligor@gligor.ai</span><span>06 28 60 77 02</span><span>gligor.ai</span></div>
    </div>
    <div class="qr">${qr}<div>Plan je scan</div></div>
  </div>
  <div class="foot"><span>© 2026 Gligor.ai · AI-hulp voor kleine bedrijven</span><span>De tijdwinst in dit stuk is een rekenvoorbeeld. Jouw situatie rekenen we samen uit.</span></div>
</section>`;

const html = `<!doctype html><html lang="nl"><head><meta charset="utf-8"><title>Het werk dat altijd blijft liggen · Gligor.ai</title><style>${css}</style></head><body>${page1}${page2}</body></html>`;

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 794, height: 1123 }, deviceScaleFactor: 2 });
await page.setContent(html, { waitUntil: "load" });
await page.evaluate(() => document.fonts.ready);

// Pagina's mogen niet overlopen: dan valt er stilletjes tekst weg.
const overflow = await page.evaluate(() =>
  [...document.querySelectorAll(".page")].map((p) => p.scrollHeight - p.clientHeight),
);
if (overflow.some((o) => o > 1)) {
  console.error("Tekst past niet op de pagina (px te veel per pagina):", overflow);
  process.exitCode = 1;
}

const out = path.join(root, "pdf", FILE);
fs.mkdirSync(path.dirname(out), { recursive: true });
await page.pdf({ path: out, width: "210mm", height: "297mm", printBackground: true, preferCSSPageSize: true });
const pub = path.join(site, "public", "downloads");
fs.mkdirSync(pub, { recursive: true });
fs.copyFileSync(out, path.join(pub, FILE));

// Voorkant voor de website (gligor-ai/src/assets): Astro maakt er kleine AVIF/WebP-versies van.
const [first] = await page.$$(".page");
await first.screenshot({ path: path.join(site, "src", "assets", "whitepaper-cover.png") });

if (process.argv.includes("--preview")) {
  const dir = path.join(root, "pdf", "preview");
  fs.mkdirSync(dir, { recursive: true });
  const pages = await page.$$(".page");
  for (const [i, el] of pages.entries()) await el.screenshot({ path: path.join(dir, `whitepaper-${i + 1}.png`) });
}
await browser.close();
console.log("✓", FILE);
