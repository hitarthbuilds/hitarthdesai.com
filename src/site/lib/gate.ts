import { clamp, ease, lerp, seg } from "./motion";

/*
  A gate is a full-screen field of colour with one letter cut out of it.
  The next world shows through the letter. As you scroll, the camera falls into the letter's thickest stroke
  until the hole is the whole screen and you are inside.

  It is drawn on a 2D canvas so the edge stays sharp at any zoom, in the client's real typeface.
*/

export type Face = { family: string; weight: string; style: string; stretch: string };
export type GateOptions = { letter: string; color: string; stroke: string; fitH?: number; fitW?: number };

const STRETCH: [number, string][] = [
  [50, "ultra-condensed"], [62.5, "extra-condensed"], [75, "condensed"], [87.5, "semi-condensed"], [100, "normal"],
  [112.5, "semi-expanded"], [125, "expanded"], [150, "extra-expanded"], [200, "ultra-expanded"],
];

function stretchKeyword(value: string): string {
  const n = parseFloat(value);
  if (Number.isNaN(n)) return value || "normal";
  return STRETCH.reduce((best, s) => (Math.abs(s[0] - n) < Math.abs(best[0] - n) ? s : best))[1];
}

/* Read the typeface an element is set in, so the canvas can draw with the same one. */
export function faceOf(el: Element): Face {
  const cs = getComputedStyle(el);
  return { family: cs.fontFamily, weight: cs.fontWeight, style: cs.fontStyle, stretch: stretchKeyword(cs.fontStretch) };
}

type Metrics = { l: number; r: number; a: number; d: number; ox: number; oy: number; rr: number };

export class Gate {
  private ctx: CanvasRenderingContext2D;
  private m: Metrics | null = null;
  private W = 0;
  private H = 0;
  private dpr = 1;
  private size = 0;
  private x0 = 0;
  private y0 = 0;
  private px = 0;
  private py = 0;
  private S = 1;
  private drawn = -1;

  constructor(private canvas: HTMLCanvasElement, private face: Face, private o: GateOptions) {
    this.ctx = canvas.getContext("2d")!;
  }

  private setFont(ctx: CanvasRenderingContext2D, size: number) {
    ctx.font = `${this.face.style} ${this.face.weight} ${size}px ${this.face.family}`;
    try {
      (ctx as unknown as { fontStretch: string }).fontStretch = this.face.stretch;
    } catch {
      /* Browsers without canvas font-stretch draw the normal width. */
    }
  }

  async load() {
    try {
      await document.fonts.load(`${this.face.style} ${this.face.weight} 100px ${this.face.family}`, this.o.letter);
    } catch {
      /* Fall through and draw with whatever the browser has. */
    }
    this.analyse();
    this.resize();
  }

  /*
    Find where to dive. Draw the glyph small, run a distance transform over its ink, and take the point
    deepest inside a stroke (nearest the middle when several tie). That point is the zoom target,
    and its depth says how far to zoom before the hole covers the screen.
  */
  private analyse() {
    const F = 300;
    const pad = 20;
    const c = document.createElement("canvas");
    const x = c.getContext("2d", { willReadFrequently: true })!;
    this.setFont(x, F);
    const t = x.measureText(this.o.letter);
    const l = t.actualBoundingBoxLeft;
    const r = t.actualBoundingBoxRight;
    const a = t.actualBoundingBoxAscent;
    const d = t.actualBoundingBoxDescent;
    const w = Math.max(8, Math.ceil(l + r) + pad * 2);
    const h = Math.max(8, Math.ceil(a + d) + pad * 2);
    c.width = w;
    c.height = h;
    this.setFont(x, F);
    x.fillStyle = "#000";
    x.fillText(this.o.letter, pad + l, pad + a);

    const px = x.getImageData(0, 0, w, h).data;
    const dt = new Float32Array(w * h);
    for (let i = 0; i < w * h; i++) dt[i] = px[i * 4 + 3] > 127 ? 1e6 : 0;
    for (let y = 1; y < h - 1; y++) {
      for (let xx = 1; xx < w - 1; xx++) {
        const i = y * w + xx;
        if (dt[i]) dt[i] = Math.min(dt[i], dt[i - 1] + 1, dt[i - w] + 1, dt[i - w - 1] + 1.414, dt[i - w + 1] + 1.414);
      }
    }
    let max = 0;
    for (let y = h - 2; y > 0; y--) {
      for (let xx = w - 2; xx > 0; xx--) {
        const i = y * w + xx;
        if (dt[i]) dt[i] = Math.min(dt[i], dt[i + 1] + 1, dt[i + w] + 1, dt[i + w + 1] + 1.414, dt[i + w - 1] + 1.414);
        if (dt[i] < 1e5 && dt[i] > max) max = dt[i];
      }
    }
    let bx = w / 2;
    let by = h / 2;
    let nearest = Infinity;
    for (let y = 1; y < h - 1; y++) {
      for (let xx = 1; xx < w - 1; xx++) {
        const v = dt[y * w + xx];
        if (v < max * 0.9 || v > 1e5) continue;
        const dist = (xx - w / 2) ** 2 + (y - h / 2) ** 2;
        if (dist < nearest) {
          nearest = dist;
          bx = xx;
          by = y;
        }
      }
    }
    this.m = { l: l / F, r: r / F, a: a / F, d: d / F, ox: (bx - (pad + l)) / F, oy: (by - (pad + a)) / F, rr: Math.max(max, 1) / F };
  }

  resize() {
    const m = this.m;
    if (!m) return;
    this.W = this.canvas.clientWidth;
    this.H = this.canvas.clientHeight;
    if (!this.W || !this.H) return;
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.canvas.width = Math.round(this.W * this.dpr);
    this.canvas.height = Math.round(this.H * this.dpr);

    this.size = Math.min(((this.o.fitH ?? 0.6) * this.H) / (m.a + m.d), ((this.o.fitW ?? 0.78) * this.W) / (m.l + m.r));
    const inkW = (m.l + m.r) * this.size;
    const inkH = (m.a + m.d) * this.size;
    this.x0 = this.W / 2 - inkW / 2 + m.l * this.size;
    this.y0 = this.H / 2 - inkH / 2 + m.a * this.size;
    this.px = this.x0 + m.ox * this.size;
    this.py = this.y0 + m.oy * this.size;
    this.S = Math.min(700, (Math.hypot(this.W, this.H) / 2 / (m.rr * this.size)) * 1.25);
    this.setFont(this.ctx, this.size);
    this.drawn = -1;
  }

  /* p: 0 = the letter at rest, 1 = through it. */
  draw(p: number) {
    if (!this.m || !this.W) return;
    p = clamp(p);
    if (p === this.drawn) return;
    this.drawn = p;

    const { ctx, W, H, dpr } = this;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.globalCompositeOperation = "source-over";
    ctx.globalAlpha = 1;
    ctx.clearRect(0, 0, W, H);

    const fade = 1 - seg(p, 0.88, 1);
    if (fade <= 0) return;
    ctx.globalAlpha = fade;
    ctx.fillStyle = this.o.color;
    ctx.fillRect(0, 0, W, H);

    // Zoom geometrically, so the fall feels like one constant acceleration, and drift the target to the centre.
    const s = Math.exp(Math.log(this.S) * Math.pow(p, 1.55));
    const k = ease.outCubic(clamp(p / 0.75));
    const tx = lerp(this.px, W / 2, k);
    const ty = lerp(this.py, H / 2, k);

    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = "destination-out";
    ctx.translate(tx, ty);
    ctx.scale(s, s);
    ctx.translate(-this.px, -this.py);
    ctx.fillText(this.o.letter, this.x0, this.y0);

    if (p < 0.4) {
      ctx.globalCompositeOperation = "source-over";
      ctx.globalAlpha = (1 - p / 0.4) * 0.42;
      ctx.strokeStyle = this.o.stroke;
      ctx.lineWidth = 1 / s;
      ctx.strokeText(this.o.letter, this.x0, this.y0);
    }
  }
}
