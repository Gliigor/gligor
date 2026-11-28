/**
 * De clipspeler in "Herken je dit?". Eén regisseur voor kop én speler:
 *
 * - Een clip is een tijdlijn van stappen (s1, s2, …, fin). Het script zet de
 *   klassen, de CSS in Clips.astro doet de beweging. Getypte tekst en tellers
 *   worden per frame uit de verstreken tijd berekend, dus pauzeren en
 *   doorgaan gaat altijd goed.
 * - De speler is nooit leeg of half: niet in beeld, gepauzeerd, op een
 *   achtergrondtabblad of bij reduced motion staat het nette eindbeeld van de
 *   huidige clip. De HTML toont al het eindbeeld van clip 0 (ook zonder JS).
 * - Spelen gebeurt alleen als minstens de helft van de speler (of de helft
 *   van het scherm, bij een speler die hoger is dan het scherm) in beeld is,
 *   en pas na 250 ms, zodat snel langs scrollen niets start.
 * - Tikken of spatie pauzeert en hervat; pijltjestoetsen kiezen een clip.
 * - Reduced motion: dezelfde tijdlijn, rustig (alleen vervagen, zie de CSS).
 */
import { initHeadline } from "./pain-rotator";

type Step = [at: number, step: number | "fin"];

const TIMELINES: Record<number, { duration: number; steps: Step[] }> = {
  0: { duration: 9000, steps: [[0, 1], [1400, 2], [3000, 3], [3350, 4], [3650, 5], [3950, 6], [4350, 7], [5300, 8], [6600, "fin"]] },
  1: { duration: 10200, steps: [[0, 1], [1400, 2], [1900, 3], [2700, 4], [4300, 5], [4600, 6], [5400, 7], [6200, 8], [7000, 9], [7500, 10], [8400, "fin"]] },
  2: { duration: 9200, steps: [[0, 1], [1400, 2], [2600, 3], [3200, 4], [3800, 5], [4400, 6], [5500, 7], [6800, "fin"]] },
  3: { duration: 9200, steps: [[0, 1], [1400, 2], [2300, 3], [3100, 4], [3900, 5], [4800, 6], [6500, "fin"]] },
  4: { duration: 9400, steps: [[0, 1], [1400, 2], [2400, 3], [4800, 4], [5500, 5], [7200, "fin"]] },
  5: { duration: 9400, steps: [[0, 1], [1400, 2], [2700, 3], [5300, 4], [7000, "fin"]] },
};
/** Na het eindbeeld nog even blijven staan voordat de volgende clip begint. */
const HOLD_MS = 900;
const START_DELAY_MS = 250;

const nf = (dec: number) => new Intl.NumberFormat("nl-NL", { minimumFractionDigits: dec, maximumFractionDigits: dec });

export function initClips() {
  const player = document.querySelector<HTMLElement>("[data-clips]");
  if (!player) return;
  const bar = player.querySelector<HTMLElement>(".clips-bar i");
  const clips = new Map<number, HTMLElement>();
  player.querySelectorAll<HTMLElement>("[data-clip]").forEach((c) => clips.set(Number(c.dataset.clip), c));
  const names = (player.dataset.names ?? "").split("|");
  const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const headline = initHeadline();
  const count = clips.size;

  // Volledige teksten bewaren (de HTML bevat het eindbeeld).
  player.querySelectorAll<HTMLElement>("[data-type]").forEach((el) => (el.dataset.full ??= el.textContent ?? ""));

  let current = 0;
  let elapsed = 0;
  let applied = -1; // index van de laatst toegepaste stap
  let frame = 0;
  let last = 0;
  let mode: "end" | "playing" = "end";
  let userPaused = false;
  let inView = false;
  let startTimer = 0;
  let holdTimer = 0;

  const clipEl = () => clips.get(current)!;
  const tl = () => TIMELINES[current];

  function setStepClasses(clip: HTMLElement, upto: number, withFin: boolean) {
    const max = Number(clip.dataset.steps ?? 0);
    for (let i = 1; i <= max; i++) clip.classList.toggle(`s${i}`, i <= upto);
    clip.classList.toggle("fin", withFin);
  }

  /** Getypte tekst en tellers op basis van de verstreken tijd. */
  function renderDerived(clip: HTMLElement, t: number) {
    clip.querySelectorAll<HTMLElement>("[data-type]").forEach((el) => {
      const full = el.dataset.full ?? "";
      const t0 = Number(el.dataset.t0), t1 = Number(el.dataset.t1);
      const clear = el.dataset.clear ? Number(el.dataset.clear) : Infinity;
      let p = t <= t0 ? 0 : t >= t1 ? 1 : (t - t0) / (t1 - t0);
      if (calm) p = t >= t0 ? 1 : 0;
      const text = t >= clear ? "" : full.slice(0, Math.round(full.length * p));
      if (el.textContent !== text) el.textContent = text;
    });
    clip.querySelectorAll<HTMLElement>("[data-count]").forEach((el) => {
      const from = Number(el.dataset.from ?? 0), to = Number(el.dataset.to), dec = Number(el.dataset.dec ?? 0);
      const t0 = Number(el.dataset.t0), t1 = Number(el.dataset.t1);
      let p = t <= t0 ? 0 : t >= t1 ? 1 : (t - t0) / (t1 - t0);
      if (calm) p = t >= t1 ? 1 : 0;
      const eased = 1 - Math.pow(1 - p, 3);
      const text = `${el.dataset.pre ?? ""}${nf(dec).format(from + (to - from) * eased)}${el.dataset.suf ?? ""}`;
      if (el.textContent !== text) el.textContent = text;
    });
  }

  /** Chatberichten: de lijst schuift omhoog zodat het nieuwste bericht onderaan staat. */
  function layoutChat(clip: HTMLElement, step: number) {
    const list = clip.querySelector<HTMLElement>("[data-chat]");
    if (!list) return;
    const box = list.parentElement!;
    const shown = [...list.querySelectorAll<HTMLElement>("[data-at]")].filter((m) => Number(m.dataset.at) <= step);
    const lastMsg = shown[shown.length - 1];
    const bottom = lastMsg ? lastMsg.offsetTop + lastMsg.offsetHeight + 10 : 0;
    const y = lastMsg ? Math.min(0, box.clientHeight - bottom) : box.clientHeight;
    list.style.translate = `0 ${y}px`;
  }

  function stepAt(t: number): { step: number; fin: boolean; idx: number } {
    let step = 0, fin = false, idx = -1;
    tl().steps.forEach(([at, s], i) => {
      if (t >= at) {
        idx = i;
        if (s === "fin") fin = true;
        else step = Math.max(step, s);
      }
    });
    return { step, fin, idx };
  }

  /** Zet de clip in de toestand van tijdstip t (zonder animatie als instant). */
  function render(t: number, instant = false) {
    const clip = clipEl();
    if (instant) clip.classList.add("no-anim");
    const { step, fin, idx } = stepAt(t);
    if (idx !== applied || instant) {
      setStepClasses(clip, step, fin);
      applied = idx;
      layoutChat(clip, step);
    }
    renderDerived(clip, t);
    if (bar) bar.style.transform = `scaleX(${Math.min(1, t / tl().duration)})`;
    if (instant) {
      void clip.offsetHeight;
      clip.classList.remove("no-anim");
    }
  }

  function showClip(index: number) {
    clips.forEach((c, i) => c.classList.toggle("is-on", i === index));
    current = index;
    applied = -1;
    headline?.show(index);
    const name = names[index] ?? "";
    player!.setAttribute("aria-label", `Animatie over ${name}. ${userPaused ? "Gepauzeerd. Druk op spatie om verder te gaan." : "Druk op spatie om te pauzeren."} Pijltjestoetsen kiezen een andere animatie.`);
  }

  /** Netjes eindbeeld van de huidige clip, en stoppen. */
  function toEnd() {
    cancelAnimationFrame(frame);
    clearTimeout(startTimer);
    clearTimeout(holdTimer);
    mode = "end";
    elapsed = tl().duration;
    render(elapsed, true);
  }

  function tick() {
    const now = performance.now();
    elapsed += now - last;
    last = now;
    render(elapsed);
    if (elapsed >= tl().duration) {
      mode = "end";
      holdTimer = window.setTimeout(() => {
        if (canPlay()) play((current + 1) % count);
      }, HOLD_MS);
      return;
    }
    frame = requestAnimationFrame(tick);
  }

  const canPlay = () => inView && !userPaused && !document.hidden;

  /** Speel clip `index` vanaf het begin (of toon het eindbeeld als spelen nu niet kan). */
  function play(index: number) {
    cancelAnimationFrame(frame);
    clearTimeout(holdTimer);
    if (index !== current || clipEl().classList.contains("is-on") === false) showClip(index);
    else applied = -1;
    if (!canPlay()) {
      toEnd();
      return;
    }
    elapsed = 0;
    render(0, true);
    mode = "playing";
    last = performance.now();
    frame = requestAnimationFrame(tick);
  }

  function setPaused(p: boolean) {
    userPaused = p;
    player!.classList.toggle("is-paused", p);
    showClip(current);
    if (p) toEnd();
    else play(current);
  }

  // Bediening: tikken/klikken, spatie of enter pauzeert of hervat; pijltjes kiezen.
  player.addEventListener("click", () => setPaused(!userPaused));
  player.addEventListener("keydown", (e) => {
    if (e.key === " " || e.key === "Enter") {
      e.preventDefault();
      setPaused(!userPaused);
    } else if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
      e.preventDefault();
      play((current + (e.key === "ArrowRight" ? 1 : count - 1)) % count);
    }
  });
  headline?.onSelect((i) => {
    if (userPaused) {
      showClip(i);
      toEnd();
    } else play(i);
  });

  // Zichtbaarheid: helft van de speler, of de helft van het scherm als de speler hoger is.
  const io = new IntersectionObserver(
    ([entry]) => {
      const needed = Math.min(entry.boundingClientRect.height, window.innerHeight) * 0.5;
      const visible = entry.isIntersecting && entry.intersectionRect.height >= needed;
      if (visible === inView) return;
      inView = visible;
      clearTimeout(startTimer);
      if (visible) startTimer = window.setTimeout(() => canPlay() && play(current), START_DELAY_MS);
      else if (mode === "playing") toEnd();
    },
    { threshold: [0, 0.1, 0.25, 0.4, 0.5, 0.6, 0.75, 0.9, 1] },
  );
  io.observe(player);
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) {
      if (mode === "playing") toEnd();
    } else if (inView && !userPaused) play(current);
  });
  // Bij draaien of een ander formaat: chat opnieuw uitlijnen.
  new ResizeObserver(() => layoutChat(clipEl(), stepAt(elapsed).step)).observe(player);

  // Begin: eindbeeld van clip 0, tot de speler in beeld is.
  showClip(0);
  toEnd();

  // Alleen voor screenshots/tests (?clips-debug): een clip stilzetten op tijdstip t.
  if (new URLSearchParams(location.search).has("clips-debug")) {
    (window as unknown as { __clips: object }).__clips = {
      seek(index: number, t: number) {
        cancelAnimationFrame(frame);
        clearTimeout(startTimer);
        clearTimeout(holdTimer);
        mode = "end";
        showClip(index);
        elapsed = Math.min(t, TIMELINES[index].duration);
        render(elapsed, true);
      },
    };
  }
}
