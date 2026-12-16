/**
 * The car's paint job: one canvas the body texture is drawn from.
 *
 * Layout (1536 x 512): right side | left side | top. Each side is laid out as
 * you see it from that side of the car, so text reads the right way round on
 * both sides. With "mirror" on, a brush stroke on one side
 * is copied to the other.
 */
export const PAINT_W = 1536;
export const PAINT_H = 512;
export const SIDE = 512;

export const PATTERNS = ["plain", "racing", "side", "checker", "split", "flames"] as const;
export type Pattern = (typeof PATTERNS)[number];

export interface Livery {
  body: string;
  accent: string;
  rims: string;
  pattern: Pattern;
  number: string;
}

export const DEFAULT_LIVERY: Livery = { body: "#3fae5a", accent: "#f5d37a", rims: "#f4f1ea", pattern: "racing", number: "7" };

export const SWATCHES = [
  "#e63946", "#ff7b25", "#f5d37a", "#3fae5a", "#2ec4b6", "#3a86ff",
  "#5e4bdb", "#c77dff", "#ff70a6", "#f4f1ea", "#9aa5b1", "#1d1f24",
];

const LS_LIVERY = "pepe-rally/livery";
const LS_CANVAS = "pepe-rally/paint";

export class PaintJob {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  livery: Livery;
  mirror = true;
  private undo: ImageData[] = [];
  onChange: () => void = () => {};

  constructor() {
    this.canvas = document.createElement("canvas");
    this.canvas.width = PAINT_W;
    this.canvas.height = PAINT_H;
    this.ctx = this.canvas.getContext("2d")!;
    this.livery = { ...DEFAULT_LIVERY };
    try {
      const saved = localStorage.getItem(LS_LIVERY);
      if (saved) this.livery = { ...DEFAULT_LIVERY, ...JSON.parse(saved) };
    } catch {
      /* private mode */
    }
    this.repaint();
  }

  /** Load the last saved paint (brush strokes included). Resolves once drawn. */
  async restore(): Promise<void> {
    let url: string | null = null;
    try {
      url = localStorage.getItem(LS_CANVAS);
    } catch {
      return;
    }
    if (!url) return;
    await new Promise<void>((res) => {
      const img = new Image();
      img.onload = () => {
        this.ctx.drawImage(img, 0, 0, PAINT_W, PAINT_H);
        this.onChange();
        res();
      };
      img.onerror = () => res();
      img.src = url!;
    });
  }

  save() {
    try {
      localStorage.setItem(LS_LIVERY, JSON.stringify(this.livery));
      localStorage.setItem(LS_CANVAS, this.canvas.toDataURL("image/webp", 0.85));
    } catch {
      /* storage full or blocked: the paint still works this visit */
    }
  }

  snapshot() {
    this.undo.push(this.ctx.getImageData(0, 0, PAINT_W, PAINT_H));
    if (this.undo.length > 20) this.undo.shift();
  }

  canUndo() {
    return this.undo.length > 0;
  }

  undoLast() {
    const img = this.undo.pop();
    if (!img) return;
    this.ctx.putImageData(img, 0, 0);
    this.onChange();
  }

  set(patch: Partial<Livery>) {
    this.snapshot();
    this.livery = { ...this.livery, ...patch };
    this.repaint();
  }

  /** Redraw from scratch: base colour, then the pattern and the number. Clears brush strokes. */
  repaint() {
    const { ctx } = this;
    const L = this.livery;
    ctx.fillStyle = L.body;
    ctx.fillRect(0, 0, PAINT_W, PAINT_H);
    ctx.fillStyle = L.accent;
    const top = 2 * SIDE;
    switch (L.pattern) {
      case "racing":
        // Two stripes over the top, nose to tail, carried down the front and back.
        ctx.fillRect(top, SIDE * 0.33, SIDE, SIDE * 0.12);
        ctx.fillRect(top, SIDE * 0.55, SIDE, SIDE * 0.12);
        break;
      case "side":
        for (let s = 0; s < 2; s++) {
          ctx.fillRect(s * SIDE, SIDE * 0.5, SIDE, SIDE * 0.1);
          ctx.fillRect(s * SIDE, SIDE * 0.64, SIDE, SIDE * 0.04);
        }
        break;
      case "checker": {
        const n = 8;
        for (let i = 0; i < n; i++)
          for (let j = 0; j < n; j++) if ((i + j) % 2) ctx.fillRect(top + (i * SIDE) / n, (j * SIDE) / n, SIDE / n, SIDE / n);
        for (let s = 0; s < 2; s++)
          for (let i = 0; i < 16; i++) if (i % 2) ctx.fillRect(s * SIDE + (i * SIDE) / 16, SIDE * 0.72, SIDE / 16, SIDE * 0.06);
        break;
      }
      case "split":
        // Lower half of the body in the accent colour.
        for (let s = 0; s < 2; s++) ctx.fillRect(s * SIDE, SIDE * 0.62, SIDE, SIDE * 0.38);
        break;
      case "flames":
        for (let s = 0; s < 2; s++) this.flames(s);
        break;
    }
    if (L.number) {
      for (let s = 0; s < 2; s++) this.roundel(s * SIDE + SIDE * 0.5, SIDE * 0.55, SIDE * 0.15, L.number);
      // On the roof, readable from behind the car.
      ctx.save();
      ctx.translate(top + SIDE * 0.38, SIDE * 0.5);
      ctx.rotate(Math.PI / 2);
      this.roundel(0, 0, SIDE * 0.13, L.number);
      ctx.restore();
    }
    this.onChange();
  }

  private flames(s: number) {
    const { ctx } = this;
    // Front of the car is at the right edge of the right side and the left edge of the left side.
    ctx.save();
    if (s === 0) {
      ctx.translate(SIDE, 0);
      ctx.scale(-1, 1);
    } else ctx.translate(SIDE, 0);
    ctx.fillStyle = this.livery.accent;
    ctx.beginPath();
    ctx.moveTo(0, SIDE * 0.42);
    const tips = [0.46, 0.38, 0.5, 0.42, 0.55];
    let x = 0;
    for (let i = 0; i < tips.length; i++) {
      const len = SIDE * (0.55 - i * 0.06);
      x = SIDE * 0.08 * (i + 1);
      ctx.quadraticCurveTo(len * 0.6, SIDE * tips[i] - 30, len, SIDE * tips[i]);
      ctx.quadraticCurveTo(len * 0.55, SIDE * tips[i] + 14, x, SIDE * (0.5 + i * 0.05));
    }
    ctx.lineTo(0, SIDE * 0.85);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  private roundel(cx: number, cy: number, r: number, num: string) {
    const { ctx } = this;
    ctx.fillStyle = "#fbfaf5";
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#1d1f24";
    ctx.font = `900 ${Math.round(r * (num.length > 1 ? 1.15 : 1.4))}px system-ui, sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(num, cx, cy + r * 0.06);
  }

  /** A brush dab at a texture coordinate (u, v from the 3D hit), mirrored if needed. */
  dab(u: number, v: number, color: string, size: number, from?: { u: number; v: number }) {
    const pts: [number, number, number, number][] = [];
    const add = (uu: number, vv: number, fu?: number, fv?: number) => pts.push([uu, vv, fu ?? uu, fv ?? vv]);
    add(u, v, from?.u, from?.v);
    if (this.mirror) {
      const m = (uu: number, vv: number): [number, number] => {
        if (uu < 1 / 3) return [2 / 3 - uu, vv];
        if (uu < 2 / 3) return [2 / 3 - uu, vv];
        return [uu, 1 - vv];
      };
      const [mu, mv] = m(u, v);
      const [fu, fv] = from ? m(from.u, from.v) : [mu, mv];
      add(mu, mv, fu, fv);
    }
    const { ctx } = this;
    ctx.strokeStyle = color;
    ctx.fillStyle = color;
    ctx.lineCap = "round";
    ctx.lineWidth = size * 2;
    for (const [uu, vv, fu, fv] of pts) {
      // Don't drag a stroke across from one region of the texture to another.
      if (Math.floor(uu * 3) !== Math.floor(fu * 3)) continue;
      ctx.beginPath();
      ctx.moveTo(fu * PAINT_W, (1 - fv) * PAINT_H);
      ctx.lineTo(uu * PAINT_W, (1 - vv) * PAINT_H);
      ctx.stroke();
    }
    this.onChange();
  }
}
