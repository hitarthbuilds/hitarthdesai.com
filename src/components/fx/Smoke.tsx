"use client";

import { useEffect, useRef } from "react";
import { onFrame } from "@/lib/ticker";

/**
 * Smoke in the dark: a small fluid simulation drawn behind a section's content. It drifts by itself,
 * the pointer stirs it, and a click sends up a puff. The colours are the brass of the page and, now
 * and then, its red, kept low so the type over it stays readable.
 *
 * It is decoration only. It needs WebGL 2 with half-float render targets; without them, under
 * reduced motion, or if the context is lost, the canvas simply stays empty and the section looks as
 * it does without it. The simulation runs only while its section is on screen.
 */

const VERT = `precision highp float;
attribute vec2 aPosition;
varying vec2 vUv; varying vec2 vL; varying vec2 vR; varying vec2 vT; varying vec2 vB;
uniform vec2 texelSize;
void main(){
  vUv = aPosition * .5 + .5;
  vL = vUv - vec2(texelSize.x, 0.); vR = vUv + vec2(texelSize.x, 0.);
  vT = vUv + vec2(0., texelSize.y); vB = vUv - vec2(0., texelSize.y);
  gl_Position = vec4(aPosition, 0., 1.);
}`;
const HEAD = `precision highp float; precision highp sampler2D;
varying vec2 vUv; varying vec2 vL; varying vec2 vR; varying vec2 vT; varying vec2 vB;
`;
const FRAG = {
  clear: `uniform sampler2D uTexture; uniform float value;
void main(){ gl_FragColor = value * texture2D(uTexture, vUv); }`,
  splat: `uniform sampler2D uTarget; uniform float aspectRatio; uniform vec3 color; uniform vec2 point; uniform float radius;
void main(){
  vec2 p = vUv - point; p.x *= aspectRatio;
  vec3 base = texture2D(uTarget, vUv).xyz;
  gl_FragColor = vec4(base + exp(-dot(p, p) / radius) * color, 1.);
}`,
  advection: `uniform sampler2D uVelocity; uniform sampler2D uSource; uniform vec2 texelSize; uniform float dt; uniform float dissipation;
void main(){
  vec2 coord = vUv - dt * texture2D(uVelocity, vUv).xy * texelSize;
  gl_FragColor = texture2D(uSource, coord) / (1. + dissipation * dt);
}`,
  divergence: `uniform sampler2D uVelocity;
void main(){
  float L = texture2D(uVelocity, vL).x; float R = texture2D(uVelocity, vR).x;
  float T = texture2D(uVelocity, vT).y; float B = texture2D(uVelocity, vB).y;
  vec2 C = texture2D(uVelocity, vUv).xy;
  if (vL.x < 0.) L = -C.x; if (vR.x > 1.) R = -C.x; if (vT.y > 1.) T = -C.y; if (vB.y < 0.) B = -C.y;
  gl_FragColor = vec4(.5 * (R - L + T - B), 0., 0., 1.);
}`,
  curl: `uniform sampler2D uVelocity;
void main(){
  float L = texture2D(uVelocity, vL).y; float R = texture2D(uVelocity, vR).y;
  float T = texture2D(uVelocity, vT).x; float B = texture2D(uVelocity, vB).x;
  gl_FragColor = vec4(.5 * (R - L - T + B), 0., 0., 1.);
}`,
  vorticity: `uniform sampler2D uVelocity; uniform sampler2D uCurl; uniform float curl; uniform float dt;
void main(){
  float L = texture2D(uCurl, vL).x; float R = texture2D(uCurl, vR).x;
  float T = texture2D(uCurl, vT).x; float B = texture2D(uCurl, vB).x; float C = texture2D(uCurl, vUv).x;
  vec2 force = .5 * vec2(abs(T) - abs(B), abs(R) - abs(L));
  force /= length(force) + .0001; force *= curl * C; force.y *= -1.;
  vec2 v = texture2D(uVelocity, vUv).xy + force * dt;
  gl_FragColor = vec4(clamp(v, -1000., 1000.), 0., 1.);
}`,
  pressure: `uniform sampler2D uPressure; uniform sampler2D uDivergence;
void main(){
  float L = texture2D(uPressure, vL).x; float R = texture2D(uPressure, vR).x;
  float T = texture2D(uPressure, vT).x; float B = texture2D(uPressure, vB).x;
  gl_FragColor = vec4((L + R + B + T - texture2D(uDivergence, vUv).x) * .25, 0., 0., 1.);
}`,
  gradient: `uniform sampler2D uPressure; uniform sampler2D uVelocity;
void main(){
  float L = texture2D(uPressure, vL).x; float R = texture2D(uPressure, vR).x;
  float T = texture2D(uPressure, vT).x; float B = texture2D(uPressure, vB).x;
  gl_FragColor = vec4(texture2D(uVelocity, vUv).xy - vec2(R - L, T - B), 0., 1.);
}`,
  // The dye, with a little relief from its own slopes so it reads as smoke rather than a flat stain.
  display: `uniform sampler2D uTexture; uniform vec2 texelSize; uniform float gain;
void main(){
  vec3 c = texture2D(uTexture, vUv).rgb;
  float dx = length(texture2D(uTexture, vR).rgb) - length(texture2D(uTexture, vL).rgb);
  float dy = length(texture2D(uTexture, vT).rgb) - length(texture2D(uTexture, vB).rgb);
  vec3 n = normalize(vec3(dx, dy, length(texelSize)));
  c *= clamp(dot(n, vec3(0., 0., 1.)) + .8, .8, 1.);
  c = (1. - exp(-c * 1.5)) * gain;
  gl_FragColor = vec4(c, max(c.r, max(c.g, c.b)));
}`,
};

type Target = { tex: WebGLTexture; fbo: WebGLFramebuffer; w: number; h: number };
type Pair = { read: Target; write: Target; swap: () => void };
type Program = { id: WebGLProgram; u: Record<string, WebGLUniformLocation | null> };

const BRASS = [0.7, 0.58, 0.4];
const EMBER = [0.74, 0.16, 0.13];

export function Smoke({ gain = 0.46, className = "" }: { gain?: number; className?: string }) {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current!;
    const host = canvas.parentElement;
    if (!host || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const gl = canvas.getContext("webgl2", { alpha: true, depth: false, stencil: false, antialias: false });
    if (!gl || gl.isContextLost()) return;
    gl.getExtension("EXT_color_buffer_float");
    gl.getExtension("EXT_color_buffer_half_float");

    // On a phone it is drawn smaller and at half the rate: it is only there for atmosphere.
    const small = matchMedia("(pointer:coarse)").matches || innerWidth < 700;
    let skip = false;
    let dead = false;
    let programs: Record<keyof typeof FRAG, Program> | null = null;
    let velocity: Pair, dye: Pair, pressure: Pair, divergence: Target, curl: Target;
    let aspect = 1;

    const shader = (type: number, src: string) => {
      const s = gl.createShader(type)!;
      gl.shaderSource(s, src);
      gl.compileShader(s);
      return gl.getShaderParameter(s, gl.COMPILE_STATUS) ? s : null;
    };
    const program = (frag: string): Program | null => {
      const v = shader(gl.VERTEX_SHADER, VERT);
      const f = shader(gl.FRAGMENT_SHADER, HEAD + frag);
      if (!v || !f) return null;
      const id = gl.createProgram()!;
      gl.attachShader(id, v);
      gl.attachShader(id, f);
      gl.bindAttribLocation(id, 0, "aPosition");
      gl.linkProgram(id);
      if (!gl.getProgramParameter(id, gl.LINK_STATUS)) return null;
      const u: Program["u"] = {};
      const n = gl.getProgramParameter(id, gl.ACTIVE_UNIFORMS) as number;
      for (let i = 0; i < n; i++) {
        const name = gl.getActiveUniform(id, i)!.name;
        u[name] = gl.getUniformLocation(id, name);
      }
      return { id, u };
    };
    const target = (w: number, h: number, filter: number): Target | null => {
      const tex = gl.createTexture()!;
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, w, h, 0, gl.RGBA, gl.HALF_FLOAT, null);
      const fbo = gl.createFramebuffer()!;
      gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
      if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) return null;
      gl.viewport(0, 0, w, h);
      gl.clearColor(0, 0, 0, 1);
      gl.clear(gl.COLOR_BUFFER_BIT);
      return { tex, fbo, w, h };
    };
    const pair = (w: number, h: number, filter: number): Pair | null => {
      const a = target(w, h, filter);
      const b = target(w, h, filter);
      if (!a || !b) return null;
      const p: Pair = {
        read: a,
        write: b,
        swap: () => {
          const t = p.read;
          p.read = p.write;
          p.write = t;
        },
      };
      return p;
    };
    const free = (...ts: (Target | undefined)[]) =>
      ts.forEach((t) => {
        if (!t) return;
        gl.deleteTexture(t.tex);
        gl.deleteFramebuffer(t.fbo);
      });

    // Simulation on a coarse grid, dye on a finer one; both follow the shape of the section.
    const size = (res: number) => {
      const a = Math.max(aspect, 1 / aspect);
      const long = Math.round(res * Math.min(a, 2.6));
      return aspect >= 1 ? [long, res] : [res, long];
    };
    const build = () => {
      const w = Math.max(2, Math.round(canvas.clientWidth));
      const h = Math.max(2, Math.round(canvas.clientHeight));
      canvas.width = w;
      canvas.height = h;
      aspect = w / h;
      if (programs) free(velocity?.read, velocity?.write, dye?.read, dye?.write, pressure?.read, pressure?.write, divergence, curl);
      const [sw, sh] = size(small ? 80 : 112);
      const [dw, dh] = size(small ? 256 : 512);
      const v = pair(sw, sh, gl.LINEAR);
      const d = pair(dw, dh, gl.LINEAR);
      const p = pair(sw, sh, gl.NEAREST);
      const dv = target(sw, sh, gl.NEAREST);
      const c = target(sw, sh, gl.NEAREST);
      if (!v || !d || !p || !dv || !c) return false;
      velocity = v;
      dye = d;
      pressure = p;
      divergence = dv;
      curl = c;
      return true;
    };
    const init = () => {
      const made = Object.fromEntries((Object.keys(FRAG) as (keyof typeof FRAG)[]).map((k) => [k, program(FRAG[k])])) as Record<keyof typeof FRAG, Program | null>;
      if (Object.values(made).some((p) => !p)) return false;
      const quad = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, quad);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, -1, 1, 1, 1, 1, -1]), gl.STATIC_DRAW);
      gl.enableVertexAttribArray(0);
      gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
      gl.disable(gl.BLEND);
      if (!build()) return false;
      programs = made as Record<keyof typeof FRAG, Program>;
      return true;
    };

    const use = (p: Program, to: Target | null, uniforms: Record<string, number | number[] | Target>) => {
      gl.useProgram(p.id);
      let unit = 0;
      for (const k in uniforms) {
        const loc = p.u[k];
        const v = uniforms[k];
        if (loc == null) continue;
        if (typeof v === "number") gl.uniform1f(loc, v);
        else if (Array.isArray(v)) v.length === 2 ? gl.uniform2f(loc, v[0], v[1]) : gl.uniform3f(loc, v[0], v[1], v[2]);
        else {
          gl.activeTexture(gl.TEXTURE0 + unit);
          gl.bindTexture(gl.TEXTURE_2D, v.tex);
          gl.uniform1i(loc, unit++);
        }
      }
      gl.bindFramebuffer(gl.FRAMEBUFFER, to ? to.fbo : null);
      gl.viewport(0, 0, to ? to.w : canvas.width, to ? to.h : canvas.height);
      gl.drawArrays(gl.TRIANGLE_FAN, 0, 4);
    };

    const splat = (x: number, y: number, dx: number, dy: number, tint: number[], amount: number, radius = 0.0034) => {
      if (!programs) return;
      const r = radius * (aspect > 1 ? aspect : 1);
      use(programs.splat, velocity.write, { uTarget: velocity.read, aspectRatio: aspect, point: [x, y], color: [dx, dy, 0], radius: r });
      velocity.swap();
      use(programs.splat, dye.write, { uTarget: dye.read, aspectRatio: aspect, point: [x, y], color: tint.map((c) => c * amount), radius: r });
      dye.swap();
    };
    const step = (dt: number) => {
      if (!programs) return;
      const t = [1 / velocity.read.w, 1 / velocity.read.h];
      use(programs.curl, curl, { texelSize: t, uVelocity: velocity.read });
      use(programs.vorticity, velocity.write, { texelSize: t, uVelocity: velocity.read, uCurl: curl, curl: 9, dt });
      velocity.swap();
      use(programs.divergence, divergence, { texelSize: t, uVelocity: velocity.read });
      use(programs.clear, pressure.write, { texelSize: t, uTexture: pressure.read, value: 0.8 });
      pressure.swap();
      for (let i = 0; i < 14; i++) {
        use(programs.pressure, pressure.write, { texelSize: t, uDivergence: divergence, uPressure: pressure.read });
        pressure.swap();
      }
      use(programs.gradient, velocity.write, { texelSize: t, uPressure: pressure.read, uVelocity: velocity.read });
      velocity.swap();
      use(programs.advection, velocity.write, { texelSize: t, uVelocity: velocity.read, uSource: velocity.read, dt, dissipation: 0.32 });
      velocity.swap();
      use(programs.advection, dye.write, { texelSize: t, uVelocity: velocity.read, uSource: dye.read, dt, dissipation: 1.25 });
      dye.swap();
      use(programs.display, null, { texelSize: [1 / dye.read.w, 1 / dye.read.h], uTexture: dye.read, gain });
    };

    try {
      if (!init()) return;
    } catch {
      return;
    }

    const rand = (a: number, b: number) => a + Math.random() * (b - a);
    const tint = () => (Math.random() < 0.12 ? EMBER : BRASS);
    // A slow plume now and then, so the section is never quite still.
    const drift = () => splat(rand(0.08, 0.92), rand(0, 0.55), rand(-110, 110), rand(70, 230), tint(), rand(0.07, 0.15), rand(0.005, 0.012));

    let seen = false;
    let wait = 0.2;
    let px = -1;
    let py = -1;
    const onMove = (e: PointerEvent) => {
      if (!seen || !programs) return;
      const r = canvas.getBoundingClientRect();
      const x = (e.clientX - r.left) / r.width;
      const y = 1 - (e.clientY - r.top) / r.height;
      if (px >= 0) {
        let dx = x - px;
        let dy = y - py;
        if (aspect < 1) dx *= aspect;
        else dy /= aspect;
        const speed = Math.hypot(dx, dy);
        // The pointer mostly stirs what is already there; it adds only a thin trail of its own.
        if (speed > 0.0004) splat(x, y, dx * 5600, dy * 5600, BRASS, Math.min(0.11, speed * 4.5), 0.0028);
      }
      px = x;
      py = y;
    };
    const onLeave = () => {
      px = py = -1;
    };
    const onDown = (e: PointerEvent) => {
      if (!seen || !programs) return;
      const r = canvas.getBoundingClientRect();
      const x = (e.clientX - r.left) / r.width;
      const y = 1 - (e.clientY - r.top) / r.height;
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2 + rand(0, 0.6);
        splat(x, y, Math.cos(a) * 560, Math.sin(a) * 560, i % 3 ? BRASS : EMBER, 0.12, 0.003);
      }
    };
    host.addEventListener("pointermove", onMove, { passive: true });
    host.addEventListener("pointerleave", onLeave);
    host.addEventListener("pointerdown", onDown, { passive: true });

    const io = new IntersectionObserver((entries) => {
      seen = entries.some((e) => e.isIntersecting);
    });
    io.observe(canvas);
    const ro = new ResizeObserver(() => {
      if (dead || !programs) return;
      if (Math.abs(canvas.clientWidth - canvas.width) < 2 && Math.abs(canvas.clientHeight - canvas.height) < 2) return;
      if (!build()) stop();
    });
    ro.observe(canvas);

    let started = false;
    const off = onFrame((_, delta) => {
      if (dead || !programs || !seen || document.hidden) return;
      if (small && (skip = !skip)) return;
      if (!started) {
        started = true;
        canvas.classList.add("is-on");
        for (let i = 0; i < 4; i++) drift();
      }
      const dt = small ? delta * 2 : delta;
      wait -= dt;
      if (wait <= 0) {
        wait = rand(0.9, 2.1);
        drift();
      }
      step(Math.min(dt, 1 / 28));
    }, 90);

    function stop() {
      dead = true;
      canvas.classList.remove("is-on");
    }
    const onLost = (e: Event) => {
      e.preventDefault();
      stop();
    };
    canvas.addEventListener("webglcontextlost", onLost);

    return () => {
      stop();
      off();
      io.disconnect();
      ro.disconnect();
      canvas.removeEventListener("webglcontextlost", onLost);
      host.removeEventListener("pointermove", onMove);
      host.removeEventListener("pointerleave", onLeave);
      host.removeEventListener("pointerdown", onDown);
      // The context is left alone: the canvas goes with the page, and a remount of the same element
      // (as React does in development) needs it alive.
      if (programs) free(velocity?.read, velocity?.write, dye?.read, dye?.write, pressure?.read, pressure?.write, divergence, curl);
      programs = null;
    };
  }, [gain]);

  return <canvas ref={ref} className={`smoke ${className}`.trim()} aria-hidden="true" />;
}
