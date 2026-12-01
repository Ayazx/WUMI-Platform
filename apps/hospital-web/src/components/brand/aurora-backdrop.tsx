"use client";

import { useEffect, useRef } from "react";

const VERT_SOURCE = `#version 300 es
in vec2 aPos;
void main() {
  gl_Position = vec4(aPos, 0.0, 1.0);
}`;

/**
 * Exact FRAG_AURORA domain-warped 5-octave fBM shader ported from wumihealth.com
 * (wumi-health-launchpad/public/assets/wumi.js:25-57).
 */
const FRAG_AURORA_SOURCE = `#version 300 es
precision highp float;
uniform vec2 uRes;
uniform float uTime;
uniform float uSwell;
uniform vec2 uPointer;
uniform float uLight;
out vec4 fragColor;

float hash21(vec2 p) {
  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
}

float vnoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(hash21(i), hash21(i + vec2(1.0, 0.0)), u.x),
    mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), u.x),
    u.y
  );
}

float fbm(vec2 p) {
  float v = 0.0;
  float a = 0.5;
  for (int k = 0; k < 5; k++) {
    v += a * vnoise(p);
    p = p * 2.03 + vec2(1.7, 9.2);
    a *= 0.5;
  }
  return v;
}

void main() {
  float asp = uRes.x / max(uRes.y, 1.0);
  vec2 p = vec2(gl_FragCoord.x / uRes.x, 1.0 - gl_FragCoord.y / uRes.y);
  p.x *= asp;
  float t = uTime * 0.035 + 5.2;
  vec2 w = vec2(fbm(p * 1.35 + t), fbm(p * 1.35 + vec2(5.2, 1.3) - t));
  float f = fbm(p * 2.1 + w * 1.5 + t * 0.4);
  float d = distance(p, vec2(uPointer.x * asp, 1.0 - uPointer.y));
  float breathe = exp(-d * 1.8) * 0.10;

  vec3 base = mix(vec3(0.043, 0.051, 0.055), vec3(0.949, 0.957, 0.941), uLight);
  vec3 lagoon = mix(vec3(0.035, 0.094, 0.106), vec3(0.784, 0.882, 0.867), uLight);
  vec3 tide = vec3(0.0, 0.808, 0.788);

  vec3 col = mix(base, lagoon, smoothstep(0.22, 0.85, f));
  float washAmt = smoothstep(0.60, 0.98, f) * (0.38 + uSwell * 0.62 + breathe);
  vec3 wash = mix(tide * 0.30 + lagoon, tide * 0.42 + vec3(0.575, 0.668, 0.652), uLight);
  col = mix(col, wash, clamp(washAmt, 0.0, 0.92));

  /* permanent color floor — the field never opens on plain black/paper */
  col = mix(col, mix(tide * 0.16 + lagoon, tide * 0.20 + vec3(0.72, 0.80, 0.78), uLight), 0.30);

  float vig = smoothstep(1.25, 0.35, length(vec2(gl_FragCoord.x / uRes.x, gl_FragCoord.y / uRes.y) - vec2(0.5, 0.55)));
  col *= mix(mix(0.6, 1.0, vig), mix(0.94, 1.0, vig), uLight);
  fragColor = vec4(col, 1.0);
}`;

function readTargetLight(): number {
  if (typeof document === "undefined") return 0;
  const theme = document.documentElement.dataset.theme;
  return theme === "light" || theme === "sky" ? 1 : 0;
}

export type AuroraBackdropProps = {
  /** Render the subtle diagonal guilloche hairline layer matching wumihealth.com (default true). */
  guilloche?: boolean;
  /** Optional swell intensity [0..1] modulating the tide wash (default 0.35). */
  swell?: number;
  className?: string;
};

/**
 * Full-bleed WebGL2 Aurora backdrop for Wumi public auth surfaces.
 * Falls back cleanly to CSS `--auth-aurora-fallback` when WebGL2 is unavailable,
 * renders a single static frame under `prefers-reduced-motion: reduce`,
 * pauses when hidden/offscreen, and smoothly interpolates Dark <-> Light themes.
 */
export function AuroraBackdrop({
  guilloche = true,
  swell = 0.35,
  className = "",
}: AuroraBackdropProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const container = containerRef.current;
    const canvas = canvasRef.current;
    if (!container || !canvas) return;

    const gl = canvas.getContext("webgl2", {
      alpha: false,
      antialias: false,
      depth: false,
      stencil: false,
      powerPreference: "low-power",
      preserveDrawingBuffer: false,
    });

    if (!gl) {
      canvas.style.display = "none";
      return;
    }

    const compile = (type: number, source: string): WebGLShader | null => {
      const shader = gl.createShader(type);
      if (!shader) return null;
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
        gl.deleteShader(shader);
        return null;
      }
      return shader;
    };

    const vs = compile(gl.VERTEX_SHADER, VERT_SOURCE);
    const fs = compile(gl.FRAGMENT_SHADER, FRAG_AURORA_SOURCE);
    if (!vs || !fs) {
      if (vs) gl.deleteShader(vs);
      if (fs) gl.deleteShader(fs);
      canvas.style.display = "none";
      return;
    }

    const program = gl.createProgram();
    if (!program) {
      gl.deleteShader(vs);
      gl.deleteShader(fs);
      canvas.style.display = "none";
      return;
    }

    gl.attachShader(program, vs);
    gl.attachShader(program, fs);
    gl.linkProgram(program);

    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      gl.deleteProgram(program);
      gl.deleteShader(vs);
      gl.deleteShader(fs);
      canvas.style.display = "none";
      return;
    }

    gl.useProgram(program);

    const buffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);

    const posLoc = gl.getAttribLocation(program, "aPos");
    gl.enableVertexAttribArray(posLoc);
    gl.vertexAttribPointer(posLoc, 2, gl.FLOAT, false, 0, 0);

    const uRes = gl.getUniformLocation(program, "uRes");
    const uTime = gl.getUniformLocation(program, "uTime");
    const uSwell = gl.getUniformLocation(program, "uSwell");
    const uPointer = gl.getUniformLocation(program, "uPointer");
    const uLight = gl.getUniformLocation(program, "uLight");

    const motionQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
    let reducedMotion = motionQuery.matches;

    let targetLight = readTargetLight();
    let currentLight = targetLight;
    let targetPx = 0.5;
    let targetPy = 0.45;
    let px = targetPx;
    let py = targetPy;

    let rafId = 0;
    let running = false;
    let isVisible = true;
    const tStart = performance.now();
    let lastFrameMs = tStart;

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      const w = Math.max(1, Math.round(rect.width * dpr));
      const h = Math.max(1, Math.round(rect.height * dpr));
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }
      gl.viewport(0, 0, canvas.width, canvas.height);
    };

    const drawFrame = (elapsedSec: number) => {
      if (canvas.width <= 0 || canvas.height <= 0) return;
      gl.useProgram(program);
      if (uRes) gl.uniform2f(uRes, canvas.width, canvas.height);
      if (uTime) gl.uniform1f(uTime, elapsedSec);
      if (uSwell) gl.uniform1f(uSwell, swell);
      if (uPointer) gl.uniform2f(uPointer, px, py);
      if (uLight) gl.uniform1f(uLight, currentLight);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    };

    const stop = () => {
      if (!running) return;
      running = false;
      window.cancelAnimationFrame(rafId);
    };

    const tick = (now: number) => {
      if (!running) return;
      const dt = Math.min(0.1, Math.max(0.001, (now - lastFrameMs) / 1000));
      lastFrameMs = now;

      const lightRate = Math.min(1, dt * 6);
      currentLight += (targetLight - currentLight) * lightRate;
      const pointerRate = Math.min(1, dt * 5);
      px += (targetPx - px) * pointerRate;
      py += (targetPy - py) * pointerRate;

      drawFrame((now - tStart) / 1000);
      rafId = window.requestAnimationFrame(tick);
    };

    const start = () => {
      if (reducedMotion) {
        currentLight = targetLight;
        drawFrame(0);
        return;
      }
      if (running || document.hidden || !isVisible) return;
      running = true;
      lastFrameMs = performance.now();
      rafId = window.requestAnimationFrame(tick);
    };

    resize();
    if (reducedMotion) {
      drawFrame(0);
    } else {
      start();
    }

    let resizeTimer: ReturnType<typeof setTimeout> | null = null;
    const resizeObserver = new ResizeObserver(() => {
      if (resizeTimer) clearTimeout(resizeTimer);
      resizeTimer = setTimeout(() => {
        resize();
        if (reducedMotion) drawFrame(0);
      }, 100);
    });
    resizeObserver.observe(canvas);

    const intersectionObserver = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        if (!entry) return;
        isVisible = entry.isIntersecting;
        if (isVisible) start();
        else stop();
      },
      { rootMargin: "80px" },
    );
    intersectionObserver.observe(canvas);

    const themeObserver = new MutationObserver(() => {
      targetLight = readTargetLight();
      if (reducedMotion) {
        currentLight = targetLight;
        drawFrame(0);
      }
    });
    themeObserver.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["data-theme"],
    });

    const handleVisibility = () => {
      if (document.hidden) stop();
      else start();
    };
    document.addEventListener("visibilitychange", handleVisibility);

    const handleMotionChange = (event: MediaQueryListEvent) => {
      reducedMotion = event.matches;
      if (reducedMotion) {
        stop();
        currentLight = targetLight;
        drawFrame(0);
      } else {
        start();
      }
    };
    motionQuery.addEventListener("change", handleMotionChange);

    const parent = container.parentElement ?? container;
    const handlePointerMove = (event: PointerEvent) => {
      if (reducedMotion) return;
      const rect = parent.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      targetPx = Math.min(1, Math.max(0, (event.clientX - rect.left) / rect.width));
      targetPy = Math.min(1, Math.max(0, (event.clientY - rect.top) / rect.height));
    };
    const handlePointerLeave = () => {
      targetPx = 0.5;
      targetPy = 0.45;
    };
    parent.addEventListener("pointermove", handlePointerMove, { passive: true });
    parent.addEventListener("pointerleave", handlePointerLeave, { passive: true });

    return () => {
      stop();
      if (resizeTimer) clearTimeout(resizeTimer);
      resizeObserver.disconnect();
      intersectionObserver.disconnect();
      themeObserver.disconnect();
      document.removeEventListener("visibilitychange", handleVisibility);
      motionQuery.removeEventListener("change", handleMotionChange);
      parent.removeEventListener("pointermove", handlePointerMove);
      parent.removeEventListener("pointerleave", handlePointerLeave);
      gl.deleteBuffer(buffer);
      gl.deleteProgram(program);
      gl.deleteShader(vs);
      gl.deleteShader(fs);
    };
  }, [swell]);

  return (
    <div
      ref={containerRef}
      aria-hidden="true"
      className={`auth-aurora-fallback pointer-events-none absolute inset-0 overflow-hidden ${className}`.trim()}
    >
      <canvas ref={canvasRef} className="block h-full w-full" />
      {guilloche && <div className="auth-guilloche pointer-events-none absolute inset-0 opacity-80" />}
    </div>
  );
}
