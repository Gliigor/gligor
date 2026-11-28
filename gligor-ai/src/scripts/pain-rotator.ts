/**
 * De roterende kop in "Herken je dit?" (vraag + getypt antwoord), de bolletjes
 * en de kaarten. Deze module wisselt alleen wat er te zien is; wanneer er
 * gewisseld wordt, bepaalt de clipspeler (clips.ts), zodat kop en clip altijd
 * bij elkaar horen.
 */

const ANSWER_DELAY_MS = 300;
const TYPE_MS = 750;
const LEAVE_MS = 560;

export interface Headline {
  count: number;
  show(index: number): void;
  onSelect(fn: (index: number) => void): void;
}

export function initHeadline(): Headline | null {
  const root = document.querySelector<HTMLElement>("[data-rotator]");
  if (!root) return null;
  const items = Array.from(root.querySelectorAll<HTMLElement>("[data-rot-item]"));
  const dots = Array.from(root.querySelectorAll<HTMLButtonElement>("[data-rot-dot]"));
  const cards = Array.from(document.querySelectorAll<HTMLElement>("[data-pain-card]"));
  if (items.length === 0) return null;

  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  let current = 0;
  let typeFrame = 0;
  let typeDelay = 0;
  const leaveTimers = new Map<HTMLElement, number>();
  const listeners: ((i: number) => void)[] = [];

  function typeAnswer(item: HTMLElement) {
    const el = item.querySelector<HTMLElement>(".rot-answer");
    if (!el) return;
    const text = el.dataset.text ?? "";
    cancelAnimationFrame(typeFrame);
    clearTimeout(typeDelay);
    if (reduced) {
      el.textContent = text;
      return;
    }
    el.textContent = "";
    typeDelay = window.setTimeout(() => {
      el.classList.add("is-typing");
      const start = performance.now();
      const tick = (now: number) => {
        const t = Math.min(1, (now - start) / TYPE_MS);
        el.textContent = text.slice(0, Math.round(text.length * t));
        if (t < 1) typeFrame = requestAnimationFrame(tick);
        else el.classList.remove("is-typing");
      };
      typeFrame = requestAnimationFrame(tick);
    }, ANSWER_DELAY_MS);
  }

  function finishTyping() {
    cancelAnimationFrame(typeFrame);
    clearTimeout(typeDelay);
    items.forEach((item) => {
      const el = item.querySelector<HTMLElement>(".rot-answer");
      if (el) {
        el.textContent = el.dataset.text ?? "";
        el.classList.remove("is-typing");
      }
    });
  }

  function show(index: number) {
    const next = (index + items.length) % items.length;
    if (next === current) return;
    const prev = items[current];
    const incoming = items[next];
    finishTyping();

    const pending = leaveTimers.get(incoming);
    if (pending) {
      clearTimeout(pending);
      leaveTimers.delete(incoming);
    }
    incoming.classList.add("no-anim");
    incoming.classList.remove("is-leaving");
    void incoming.offsetHeight;
    incoming.classList.remove("no-anim");

    prev.classList.remove("is-active");
    if (!reduced) {
      prev.classList.add("is-leaving");
      leaveTimers.set(
        prev,
        window.setTimeout(() => {
          prev.classList.add("no-anim");
          prev.classList.remove("is-leaving");
          void prev.offsetHeight;
          prev.classList.remove("no-anim");
          leaveTimers.delete(prev);
        }, LEAVE_MS),
      );
    }
    incoming.classList.add("is-active");
    current = next;
    typeAnswer(incoming);

    dots.forEach((d, i) => {
      if (i === current) d.setAttribute("aria-current", "true");
      else d.removeAttribute("aria-current");
    });
    cards.forEach((c, i) => c.classList.toggle("is-current", i === current));
  }

  const select = (i: number) => listeners.forEach((fn) => fn(i));
  dots.forEach((dot, i) => dot.addEventListener("click", () => select(i)));
  cards.forEach((card, i) => card.addEventListener("click", () => select(i)));

  return { count: items.length, show, onSelect: (fn) => listeners.push(fn) };
}
