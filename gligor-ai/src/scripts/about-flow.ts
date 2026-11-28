/**
 * Het groene figuurtje in "Over mij": hupt met een kleine boog langs de lijnen
 * van node naar node, blijft ±1,5 s bij elke node staan en knippert af en toe.
 * Alleen transform en opacity. Speelt alleen als de workflow in beeld is.
 * Bij prefers-reduced-motion blijft het stil bij de eerste node.
 */
const HOLD_MS = 1500;
const HOP_MS = 650;

export function initAboutFlow() {
  const root = document.querySelector<HTMLElement>("[data-about-flow]");
  const mascot = root?.querySelector<HTMLElement>("[data-mascot]");
  if (!root || !mascot) return;
  const nodes = Array.from(root.querySelectorAll<HTMLElement>("[data-flow-node]"));
  const ports = nodes.map((n) => n.querySelector<HTMLElement>("[data-flow-port]")!);
  if (nodes.length === 0) return;

  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  let current = 0;
  let timer = 0;
  let hopTimer = 0;
  let inView = false;

  /** Midden van het aansluitpunt, ten opzichte van de workflow. */
  function spot(i: number): { x: number; y: number } {
    const r = root!.getBoundingClientRect();
    const p = ports[i].getBoundingClientRect();
    const size = mascot!.offsetWidth;
    return { x: p.left - r.left + p.width / 2 - size / 2, y: p.top - r.top + p.height / 2 - size / 2 };
  }

  function place(i: number, instant: boolean) {
    const { x, y } = spot(i);
    if (instant) mascot!.classList.add("no-anim");
    mascot!.style.transform = `translate(${x}px, ${y}px)`;
    if (instant) {
      void mascot!.offsetWidth;
      mascot!.classList.remove("no-anim");
    }
  }

  function setActive(i: number | null) {
    nodes.forEach((n, j) => n.classList.toggle("is-active", j === i));
  }

  function hopTo(i: number) {
    setActive(null);
    mascot!.classList.remove("is-hopping");
    void mascot!.offsetWidth; // animatie opnieuw starten
    mascot!.classList.add("is-hopping");
    place(i, false);
    current = i;
    hopTimer = window.setTimeout(() => {
      mascot!.classList.remove("is-hopping");
      setActive(i);
      schedule();
    }, HOP_MS);
  }

  function schedule() {
    clearTimeout(timer);
    if (!inView || document.hidden || reduced) return;
    timer = window.setTimeout(() => hopTo((current + 1) % nodes.length), HOLD_MS);
  }

  function stop() {
    clearTimeout(timer);
    clearTimeout(hopTimer);
    mascot!.classList.remove("is-hopping", "is-playing");
    place(current, true);
    setActive(current);
  }

  // Begin bij de eerste node.
  place(0, true);
  setActive(0);
  if (reduced) return;

  const io = new IntersectionObserver(
    ([entry]) => {
      inView = entry.isIntersecting;
      if (inView && !document.hidden) {
        mascot.classList.add("is-playing");
        schedule();
      } else stop();
    },
    { threshold: 0.35 },
  );
  io.observe(root);
  document.addEventListener("visibilitychange", () => (document.hidden ? stop() : inView && (mascot.classList.add("is-playing"), schedule())));
  new ResizeObserver(() => place(current, true)).observe(root);

  // Alleen voor screenshots (?about-debug): het figuurtje op een vast moment zetten.
  if (new URLSearchParams(location.search).has("about-debug")) {
    (window as unknown as { __about: object }).__about = {
      at(i: number) {
        stop();
        current = i;
        place(i, true);
        setActive(i);
      },
    };
  }
}
