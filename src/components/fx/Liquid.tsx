"use client";

import { useEffect, useRef } from "react";
import { onFrame } from "@/lib/ticker";

/**
 * A photograph that behaves like the surface of water under a mouse. Placed beside an <img> in a
 * positioned box, it draws that same picture on a canvas laid exactly over it, and wherever the
 * pointer travels it drops rings that spread and bend the picture, with a slight split of the
 * colours along each crest. A click drops a heavier one.
 *
 * The photograph itself is never replaced: the canvas is only shown while there are rings on it,
 * and at rest the page is showing the ordinary <img>. Mouse pointers only. Nothing is drawn under
 * reduced motion, before the picture has loaded, or where WebGL is missing.
 */

const DROPS = 10;
const LIFE = 1.7;

const VERT = `attribute vec2 aPosition;
varying vec2 vUv;
void main(){
  vUv = vec2(aPosition.x * .5 + .5, .5 - aPosition.y * .5);
  gl_Position = vec4(aPosition, 0., 1.);
}`;
const FRAG = `precision highp float;
varying vec2 vUv;
uniform sampler2D uImage;
uniform vec2 uScale;
uniform vec2 uOffset;
uniform float uAspect;
uniform vec4 uDrops[${DROPS}];
void main(){
  vec2 push = vec2(0.);
  for (int i = 0; i < ${DROPS}; i++){
    vec4 d = uDrops[i];
    if (d.w <= 0.) continue;
    vec2 v = vUv - d.xy;
    v.x *= uAspect;
    float dist = length(v);
    float age = d.z;
    float left = (1. - age) * (1. - age);
    float radius = .015 + age * .5;
    float width = .05 + age * .09;
    float ring = exp(-pow((dist - radius) / width, 2.));
    push += (v / (dist + .0001)) * sin((dist - radius) * 30.) * ring * left * d.w;
  }
  push.x /= uAspect;
  // The edges of the frame stay where they are.
  vec2 edge = smoothstep(vec2(0.), vec2(.05), vUv) * smoothstep(vec2(0.), vec2(.05), 1. - vUv);
  push *= edge.x * edge.y * .011;
  vec2 at = vUv * uScale + uOffset;
  vec2 by = push * uScale;
  float r = texture2D(uImage, at + by * 1.22).r;
  float g = texture2D(uImage, at + by).g;
  float b = texture2D(uImage, at + by * .78).b;
  float light = (push.x - push.y) * 7.;
  gl_FragColor = vec4(vec3(r, g, b) * (1. + light), 1.);
}`;

export function Liquid() {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current!;
    const host = canvas.parentElement;
    const img = host?.querySelector("img");
    if (!host || !img) return;
    if (matchMedia("(prefers-reduced-motion: reduce)").matches || !matchMedia("(hover:hover) and (pointer:fine)").matches) return;

    let gl: WebGLRenderingContext | WebGL2RenderingContext | null = null;
    let program: WebGLProgram | null = null;
    let u: Record<string, WebGLUniformLocation | null> = {};
    let ready = false;
    let failed = false;
    let shown = false;
    let fitted = "";
    const drops = Array.from({ length: DROPS }, () => ({ x: 0, y: 0, age: 1, power: 0 }));
    const data = new Float32Array(DROPS * 4);
    let next = 0;
    let lastX = -1;
    let lastY = -1;

    const show = (v: boolean) => {
      if (v === shown) return;
      shown = v;
      canvas.classList.toggle("is-on", v);
    };

    // Set up on the first move over the picture, so nothing is paid for until it is used.
    const init = () => {
      if (ready || failed) return ready;
      if (!img.complete || !img.naturalWidth) return false;
      try {
        gl = (canvas.getContext("webgl2", { alpha: false, antialias: false }) || canvas.getContext("webgl", { alpha: false, antialias: false })) as typeof gl;
        if (!gl || gl.isContextLost()) throw new Error("no context");
        const make = (type: number, src: string) => {
          const s = gl!.createShader(type)!;
          gl!.shaderSource(s, src);
          gl!.compileShader(s);
          if (!gl!.getShaderParameter(s, gl!.COMPILE_STATUS)) throw new Error("shader");
          return s;
        };
        program = gl.createProgram()!;
        gl.attachShader(program, make(gl.VERTEX_SHADER, VERT));
        gl.attachShader(program, make(gl.FRAGMENT_SHADER, FRAG));
        gl.bindAttribLocation(program, 0, "aPosition");
        gl.linkProgram(program);
        if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error("link");
        gl.useProgram(program);
        u = Object.fromEntries(["uImage", "uScale", "uOffset", "uAspect", "uDrops"].map((n) => [n, gl!.getUniformLocation(program!, n)]));
        gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
        gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, -1, 1, 1, 1, 1, -1]), gl.STATIC_DRAW);
        gl.enableVertexAttribArray(0);
        gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
        gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, img);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
        if (typeof WebGL2RenderingContext !== "undefined" && gl instanceof WebGL2RenderingContext) {
          gl.generateMipmap(gl.TEXTURE_2D);
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
        } else gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
        gl.uniform1i(u.uImage, 0);
        ready = true;
      } catch {
        failed = true;
      }
      return ready;
    };

    // The canvas sits exactly on the picture and crops it the way the picture is cropped.
    const fit = () => {
      if (!gl) return;
      const w = img.offsetWidth;
      const h = img.offsetHeight;
      const ratio = Math.min(devicePixelRatio || 1, 2);
      const css = getComputedStyle(img);
      const key = `${img.offsetLeft},${img.offsetTop},${w},${h},${ratio},${css.objectPosition},${css.objectFit}`;
      if (key === fitted || w < 2 || h < 2) return;
      fitted = key;
      canvas.style.left = `${img.offsetLeft}px`;
      canvas.style.top = `${img.offsetTop}px`;
      canvas.style.width = `${w}px`;
      canvas.style.height = `${h}px`;
      canvas.width = Math.round(w * ratio);
      canvas.height = Math.round(h * ratio);
      gl.viewport(0, 0, canvas.width, canvas.height);
      const [px = "50%", py = "50%"] = css.objectPosition.split(" ");
      const fx = parseFloat(px) / 100;
      const fy = parseFloat(py) / 100;
      const cover = css.objectFit === "cover";
      const scale = cover ? Math.max(w / img.naturalWidth, h / img.naturalHeight) : 1;
      const dw = cover ? img.naturalWidth * scale : w;
      const dh = cover ? img.naturalHeight * scale : h;
      gl.uniform2f(u.uScale, w / dw, h / dh);
      gl.uniform2f(u.uOffset, ((dw - w) * (Number.isFinite(fx) ? fx : 0.5)) / dw, ((dh - h) * (Number.isFinite(fy) ? fy : 0.5)) / dh);
      gl.uniform1f(u.uAspect, w / h);
    };

    const drop = (x: number, y: number, power: number) => {
      const d = drops[next];
      next = (next + 1) % DROPS;
      d.x = x;
      d.y = y;
      d.age = 0;
      d.power = power;
    };
    const where = (e: PointerEvent) => {
      const r = canvas.getBoundingClientRect();
      return r.width > 2 && r.height > 2 ? { x: (e.clientX - r.left) / r.width, y: (e.clientY - r.top) / r.height, aspect: r.width / r.height } : null;
    };
    const onMove = (e: PointerEvent) => {
      if (e.pointerType !== "mouse" || !init()) return;
      fit();
      const at = where(e);
      if (!at) return;
      const moved = lastX < 0 ? 1 : Math.hypot((at.x - lastX) * at.aspect, at.y - lastY);
      if (moved < 0.045) return;
      lastX = at.x;
      lastY = at.y;
      drop(at.x, at.y, Math.min(1, 0.5 + moved * 4));
    };
    const onDown = (e: PointerEvent) => {
      if (e.pointerType !== "mouse" || !init()) return;
      fit();
      const at = where(e);
      if (at) drop(at.x, at.y, 1.8);
    };
    const onLeave = () => {
      lastX = lastY = -1;
    };
    host.addEventListener("pointermove", onMove, { passive: true });
    host.addEventListener("pointerdown", onDown, { passive: true });
    host.addEventListener("pointerleave", onLeave);

    const off = onFrame((_, delta) => {
      if (!ready || !gl) return;
      let live = false;
      drops.forEach((d, i) => {
        if (d.age < 1) d.age = Math.min(1, d.age + delta / LIFE);
        const on = d.age < 1;
        live ||= on;
        data[i * 4] = d.x;
        data[i * 4 + 1] = d.y;
        data[i * 4 + 2] = d.age;
        data[i * 4 + 3] = on ? d.power : 0;
      });
      if (!live) return show(false);
      fit();
      gl.uniform4fv(u.uDrops, data);
      gl.drawArrays(gl.TRIANGLE_FAN, 0, 4);
      show(true);
    }, 95);

    const onLost = (e: Event) => {
      e.preventDefault();
      ready = false;
      failed = true;
      show(false);
    };
    canvas.addEventListener("webglcontextlost", onLost);
    return () => {
      off();
      show(false);
      canvas.removeEventListener("webglcontextlost", onLost);
      host.removeEventListener("pointermove", onMove);
      host.removeEventListener("pointerdown", onDown);
      host.removeEventListener("pointerleave", onLeave);
    };
  }, []);

  return <canvas ref={ref} className="liquid" aria-hidden="true" />;
}
