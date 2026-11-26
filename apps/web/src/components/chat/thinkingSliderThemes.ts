import type { ThinkingSliderStyle } from "@t3tools/contracts/settings";
import { msg } from "gt-react";

export const THINKING_SLIDER_LABELS = {
  starship: msg("Starship"),
  aurora: msg("Aurora"),
  solar: msg("Solar corona"),
  cyber: msg("Cyber neural"),
  cryo: msg("Ice crystal"),
  horology: msg("Clockwork"),
  sonar: msg("Deep-sea sonar"),
  sakura: msg("Cherry blossom"),
} satisfies Record<ThinkingSliderStyle, string>;

export interface ThinkingSliderMetrics {
  width: number;
  height: number;
  thumbSize: number;
  inset: number;
  minX: number;
  maxX: number;
  dpr: number;
  stopCount: number;
  tickCenters: number[];
  tickWidths: number[];
}

export interface ThinkingSliderAnimState {
  activeIndex: number;
  previewIndex: number | null;
  progress: number;
  targetProgress: number;
  velocity: number;
  isDragging: boolean;
  dragPointerId: number | null;
  dragGrabOffsetPx: number;
  dragStartX: number;
  dragMoved: boolean;
  dragEnergy: number;
  pulseStrength: number;
  time: number;
  craftAngle: number;
  reducedMotion: boolean;
}

interface StarshipStreak {
  nx: number;
  ny: number;
  depth: number;
  lengthFactor: number;
  thickness: number;
  threshold: number;
  color: readonly [number, number, number];
  hasFlare: boolean;
  twinklePhase: number;
}

interface StarshipSpark {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  decay: number;
  size: number;
  gold: boolean;
}

interface AuroraMote {
  x: number;
  y: number;
  r: number;
  speedY: number;
  phase: number;
  violet: boolean;
}

interface SolarEmber {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  phase: number;
}

interface CyberPacket {
  x: number;
  lane: number;
  speed: number;
}

interface CryoShard {
  x: number;
  y: number;
  size: number;
  rot: number;
  vRot: number;
  vx: number;
  phase: number;
}

interface HorologyGear {
  readonly nx: number;
  readonly ny: number;
  readonly r: number;
  readonly dir: 1 | -1;
}

interface HorologyDust {
  x: number;
  y: number;
  r: number;
  vx: number;
  phase: number;
}

interface SonarPlankton {
  x: number;
  y: number;
  r: number;
  phase: number;
  speed: number;
}

interface SakuraPetal {
  x: number;
  y: number;
  size: number;
  rot: number;
  vRot: number;
  vx: number;
  vy: number;
  phase: number;
  goldFleck: boolean;
}

export type ThemeCanvasData =
  | { kind: "starship"; streaks: StarshipStreak[]; sparks: StarshipSpark[]; sparkAccum: number }
  | { kind: "aurora"; motes: AuroraMote[] }
  | { kind: "solar"; embers: SolarEmber[] }
  | { kind: "cyber"; packets: CyberPacket[] }
  | { kind: "cryo"; shards: CryoShard[] }
  | { kind: "horology"; gears: readonly HorologyGear[]; dust: HorologyDust[] }
  | { kind: "sonar"; plankton: SonarPlankton[] }
  | { kind: "sakura"; petals: SakuraPetal[] };

export interface ThinkingSliderTheme {
  readonly id: ThinkingSliderStyle;
  readonly initialIndex: number;
  readonly createData: () => ThemeCanvasData;
  readonly animateCraft: (
    svg: SVGSVGElement,
    state: ThinkingSliderAnimState,
    progress: number,
    dt: number,
  ) => void;
  readonly render: (
    ctx: CanvasRenderingContext2D,
    data: ThemeCanvasData,
    state: ThinkingSliderAnimState,
    metrics: ThinkingSliderMetrics,
    dt: number,
    getThumbCenterX: (p: number) => number,
  ) => void;
}

export const clamp = (value: number, min: number, max: number): number =>
  Math.max(min, Math.min(max, value));

export const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;

const smoothstep = (e0: number, e1: number, x: number): number => {
  const t = clamp((x - e0) / (e1 - e0), 0, 1);
  return t * t * (3 - 2 * t);
};

function roundRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  if (typeof ctx.roundRect === "function") {
    ctx.roundRect(x, y, w, h, r);
    return;
  }
  const radius = Math.min(r, w * 0.5, h * 0.5);
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

function drawFourPointStar(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  radius: number,
  alpha: number,
  rgb: readonly [number, number, number],
) {
  if (alpha <= 0.01) return;
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = `rgba(${rgb[0]}, ${rgb[1]}, ${rgb[2]}, ${alpha})`;
  ctx.beginPath();
  const inner = radius * 0.24;
  ctx.moveTo(0, -radius);
  ctx.lineTo(inner, -inner);
  ctx.lineTo(radius, 0);
  ctx.lineTo(inner, inner);
  ctx.lineTo(0, radius);
  ctx.lineTo(-inner, inner);
  ctx.lineTo(-radius, 0);
  ctx.lineTo(-inner, -inner);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawCenterConstellationTicks(
  ctx: CanvasRenderingContext2D,
  h: number,
  p: number,
  stopCount: number,
  getThumbCenterX: (progress: number) => number,
  rgbaBase: readonly [number, number, number],
) {
  const cy = h * 0.5;
  const scale = Math.max(0.75, h / 60);
  const count = Math.max(1, stopCount);
  for (let i = 0; i < count; i++) {
    const tickP = count === 1 ? 0.5 : i / (count - 1);
    const tx = getThumbCenterX(tickP);
    const near = Math.max(0, 1 - Math.abs(p - tickP) * Math.max(count, 4));
    ctx.fillStyle = `rgba(${rgbaBase[0]}, ${rgbaBase[1]}, ${rgbaBase[2]}, ${0.14 + near * 0.38})`;
    ctx.beginPath();
    ctx.arc(tx, cy, (1.5 + near * 1.1) * scale, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawPulseRing(
  ctx: CanvasRenderingContext2D,
  thumbX: number,
  cy: number,
  thumbRadius: number,
  pulseStrength: number,
  scale: number,
  rgb: readonly [number, number, number],
) {
  if (pulseStrength <= 0.01) return;
  const prog = 1 - pulseStrength;
  const ringR = thumbRadius * (0.95 + prog * 1.15);
  ctx.strokeStyle = `rgba(${rgb[0]}, ${rgb[1]}, ${rgb[2]}, ${pulseStrength * 0.65})`;
  ctx.lineWidth = 2 * pulseStrength * Math.max(0.75, scale);
  ctx.beginPath();
  ctx.arc(thumbX, cy, ringR, 0, Math.PI * 2);
  ctx.stroke();
}

export const CRAFT_COLORS = {
  starship: {
    hull0: "#bae6fd",
    hull1: "#f8fafc",
    hull2: "#e0f2fe",
    fin0: "#67e8f9",
    fin1: "#e0f2fe",
    noz0: "#22d3ee",
    noz1: "#67e8f9",
    noz2: "#ffffff",
    canopy: "rgba(224,242,254,0.72)",
    cockpit: "rgba(56,189,248,0.55)",
    stripe: "#1e2433",
    beacon: "#22e6ff",
    glint: "#ffffff",
  },
  aurora: {
    core0: "#ffffff",
    core1: "#6ee7b7",
    core2: "#059669",
    ring0: "#a7f3d0",
    ring1: "#5eead4",
    ring2: "#c4b5fd",
    center: "#ffffff",
    star: "#ecfdf5",
  },
  solar: {
    wing0: "#fed7aa",
    wing1: "#fffbeb",
    wing2: "#fb923c",
    body: "#ffffff",
    coreOuter: "#fb923c",
    coreInner: "#ffffff",
    glint: "#fef3c7",
  },
  cyber: {
    prism0: "#f5d0fe",
    prism1: "#ffffff",
    prism2: "#f472b6",
    hexStroke: "rgba(244,114,182,0.75)",
    hexFill: "rgba(232,121,249,0.12)",
    inner: "#1e1b4b",
    center: "#ffffff",
    cross: "#f0abfc",
  },
  cryo: {
    ice0: "#ffffff",
    ice1: "#bae6fd",
    ice2: "#c7d2fe",
    innerFill: "rgba(14,165,233,0.45)",
    innerStroke: "#ffffff",
    center: "#ffffff",
  },
  horology: {
    gold0: "#fef3c7",
    gold1: "#f5c451",
    gold2: "#b45309",
    ring: "#fde68a",
    spokes: "rgba(253,230,138,0.65)",
    hubFill: "#1c150c",
    hubStroke: "#fef08a",
    diamond: "#fffbeb",
  },
  sonar: {
    manta0: "#22d3ee",
    manta1: "#ecfeff",
    manta2: "#67e8f9",
    spine: "#ffffff",
    eye: "#083344",
    nose: "#a5f3fc",
  },
  sakura: {
    petal0: "#fff1f2",
    petal1: "#fda4af",
    petal2: "#f43f5e",
    centerFill: "#fffbeb",
    centerStroke: "#fbbf24",
  },
} as const;

const STARSHIP_PALETTE: ReadonlyArray<readonly [number, number, number]> = [
  [255, 255, 255],
  [110, 238, 255],
  [253, 218, 108],
  [186, 164, 255],
];

export const THINKING_SLIDER_THEMES: Record<ThinkingSliderStyle, ThinkingSliderTheme> = {
  starship: {
    id: "starship",
    initialIndex: 4,
    createData: () => ({
      kind: "starship",
      streaks: Array.from({ length: 84 }, (_, i) => ({
        nx: (i * 0.6180339887) % 1,
        ny: 0.08 + ((i * 0.3819660113) % 0.84),
        depth: 0.35 + (((i * 17) % 100) / 100) * 0.95,
        lengthFactor: 0.62 + (((i * 29) % 100) / 100) * 1.15,
        thickness: i % 5 === 0 ? 1.85 : i % 2 === 0 ? 1.3 : 0.95,
        threshold: (i / 84) * 0.72,
        color: STARSHIP_PALETTE[i % 8 === 0 ? 3 : i % 3 === 0 ? 2 : i % 2 === 0 ? 1 : 0]!,
        hasFlare: i % 9 === 0,
        twinklePhase: i * 1.37,
      })),
      sparks: [],
      sparkAccum: 0,
    }),
    animateCraft(svg, state, p) {
      const velNorm = clamp(state.velocity, -2.5, 2.5);
      const stretchX = 1.07 + Math.abs(velNorm) * 0.032;
      const stretchY = 1.07 - Math.abs(velNorm) * 0.016;
      const tiltDeg = clamp(velNorm * -2.2, -5, 5);
      svg.style.transform = `rotate(${tiltDeg.toFixed(2)}deg) scale(${stretchX.toFixed(3)}, ${stretchY.toFixed(3)})`;
      const glint = svg.querySelector<SVGElement>('[data-thinking-slider-craft-part="glint"]');
      if (glint) {
        const s = 0.74 + p * 0.34 + state.dragEnergy * 0.18;
        glint.setAttribute(
          "transform",
          `translate(54 32) scale(${s.toFixed(3)}) translate(-54 -32)`,
        );
      }
    },
    render(ctx, data, state, metrics, dt, getThumbCenterX) {
      if (data.kind !== "starship") return;
      const { width: w, height: h, thumbSize, minX, maxX, stopCount } = metrics;
      const p = state.progress;
      const cy = h * 0.5;
      const scale = h / 60;
      const thumbX = getThumbCenterX(p);
      const thumbRadius = thumbSize * 0.5;
      const nozzleX = thumbX - thumbRadius * 0.54;

      ctx.fillStyle = "#05070e";
      ctx.fillRect(0, 0, w, h);

      const nebulaOpacity = lerp(0.16, 0.78, smoothstep(0.05, 1.0, p));
      const nebulaGrad = ctx.createLinearGradient(w * 0.12, 0, w, 0);
      nebulaGrad.addColorStop(0, "rgba(6,10,24,0)");
      nebulaGrad.addColorStop(0.32, `rgba(48,22,92,${nebulaOpacity * 0.52})`);
      nebulaGrad.addColorStop(0.68, `rgba(98,30,118,${nebulaOpacity * 0.72})`);
      nebulaGrad.addColorStop(0.88, `rgba(56,78,178,${nebulaOpacity * 0.88})`);
      nebulaGrad.addColorStop(1, `rgba(34,211,238,${nebulaOpacity * 0.48})`);
      ctx.fillStyle = nebulaGrad;
      ctx.fillRect(0, 0, w, h);

      const aura = ctx.createRadialGradient(thumbX, cy, 4 * scale, thumbX, cy, h * 1.9);
      aura.addColorStop(0, `rgba(34,211,238,${0.22 + p * 0.24})`);
      aura.addColorStop(0.45, `rgba(109,40,217,${0.12 + p * 0.16})`);
      aura.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = aura;
      ctx.fillRect(0, 0, w, h);

      const orbX = minX - 2;
      const orbY = h * 0.78;
      const orbPulse = state.reducedMotion ? 1 : 0.94 + Math.sin(state.time * 2.1) * 0.06;
      const orbR = h * 0.42 * orbPulse;
      const blueOrb = ctx.createRadialGradient(orbX, orbY, 0, orbX, orbY, orbR);
      blueOrb.addColorStop(0, "rgba(186,242,255,0.96)");
      blueOrb.addColorStop(0.24, "rgba(56,189,248,0.85)");
      blueOrb.addColorStop(0.55, "rgba(37,99,235,0.35)");
      blueOrb.addColorStop(1, "rgba(37,99,235,0)");
      ctx.fillStyle = blueOrb;
      ctx.beginPath();
      ctx.arc(orbX, orbY, orbR, 0, Math.PI * 2);
      ctx.fill();

      drawCenterConstellationTicks(ctx, h, p, stopCount, getThumbCenterX, [186, 230, 253]);

      const motionScale = state.reducedMotion ? 0.12 : 1;
      const baseWarpSpeed = lerp(16, 215, Math.pow(p, 1.3)) + state.dragEnergy * 185;

      ctx.save();
      ctx.globalCompositeOperation = "lighter";

      for (const s of data.streaks) {
        const wakeAlpha = smoothstep(
          s.threshold - 0.18,
          s.threshold + 0.15,
          p + state.dragEnergy * 0.25,
        );
        if (wakeAlpha <= 0.01) continue;

        const speed = baseWarpSpeed * s.depth * motionScale;
        s.nx -= (speed * dt) / Math.max(w, 260);
        if (s.nx < -0.25) s.nx += 1.3;

        const x = s.nx * w;
        const y = s.ny * h;
        const streakLen = (3.5 + (speed / 215) * 58) * s.lengthFactor * scale;
        const twinkle = state.reducedMotion
          ? 1
          : 0.74 + 0.26 * Math.sin(state.time * 3.5 + s.twinklePhase);
        const alpha = wakeAlpha * twinkle * (0.38 + s.depth * 0.45);
        const [r, g, b] = s.color;

        const lineGrad = ctx.createLinearGradient(x, y, x + streakLen, y);
        lineGrad.addColorStop(0, `rgba(${r},${g},${b},${alpha})`);
        lineGrad.addColorStop(0.55, `rgba(${r},${g},${b},${alpha * 0.7})`);
        lineGrad.addColorStop(1, `rgba(${r},${g},${b},0)`);
        ctx.fillStyle = lineGrad;
        const thick = s.thickness * scale;
        ctx.fillRect(x, y - thick * 0.5, streakLen, thick);

        if (s.hasFlare) {
          drawFourPointStar(ctx, x, y, (2.3 + p * 1.9) * scale, alpha * 0.95, [255, 255, 255]);
        }
      }

      const span = maxX - minX;
      const tailAnchor = minX - 6 * scale + span * 0.13 * smoothstep(0.28, 1.0, p);
      const beamStart = Math.min(tailAnchor, nozzleX - 4 * scale);
      const beamLen = nozzleX - beamStart;

      if (beamLen > 2) {
        const intensity = clamp(0.45 + p * 0.55 + state.dragEnergy * 0.28, 0.45, 1.25);
        const outerH = (10 + p * 10 + state.dragEnergy * 5) * scale;
        const outerG = ctx.createLinearGradient(beamStart, 0, nozzleX + 10 * scale, 0);
        outerG.addColorStop(0, "rgba(34,211,238,0)");
        outerG.addColorStop(0.14, `rgba(34,211,238,${0.28 * intensity})`);
        outerG.addColorStop(0.85, `rgba(56,224,255,${0.52 * intensity})`);
        outerG.addColorStop(1, `rgba(165,243,252,${0.75 * intensity})`);
        ctx.fillStyle = outerG;
        ctx.beginPath();
        roundRectPath(
          ctx,
          beamStart,
          cy - outerH * 0.5,
          beamLen + 10 * scale,
          outerH,
          outerH * 0.5,
        );
        ctx.fill();

        const midH = (5.5 + p * 3.5 + state.dragEnergy * 2.2) * scale;
        const midG = ctx.createLinearGradient(beamStart, 0, nozzleX + 8 * scale, 0);
        midG.addColorStop(0, "rgba(103,232,249,0.15)");
        midG.addColorStop(0.1, `rgba(103,232,249,${0.72 * intensity})`);
        midG.addColorStop(1, `rgba(224,242,254,${0.95 * intensity})`);
        ctx.fillStyle = midG;
        ctx.beginPath();
        roundRectPath(ctx, beamStart, cy - midH * 0.5, beamLen + 8 * scale, midH, midH * 0.5);
        ctx.fill();

        const coreH = (3.2 + p * 1.4 + state.dragEnergy * 0.9) * scale;
        const coreG = ctx.createLinearGradient(beamStart, 0, nozzleX + 6 * scale, 0);
        coreG.addColorStop(0, "rgba(255,255,255,0.25)");
        coreG.addColorStop(0.06, "rgba(255,255,255,0.96)");
        coreG.addColorStop(1, "#ffffff");
        ctx.fillStyle = coreG;
        ctx.beginPath();
        roundRectPath(ctx, beamStart, cy - coreH * 0.5, beamLen + 6 * scale, coreH, coreH * 0.5);
        ctx.fill();

        const coneScale = clamp(smoothstep(0.02, 0.28, p) + state.dragEnergy * 0.45, 0, 1);
        if (coneScale > 0.02) {
          const flareW = (18 + p * 26) * coneScale * scale;
          const flareH = (5 + p * 6 + state.dragEnergy * 3) * coneScale * scale;
          const coneG = ctx.createLinearGradient(nozzleX - flareW, 0, nozzleX + 6 * scale, 0);
          coneG.addColorStop(0, "rgba(34,211,238,0)");
          coneG.addColorStop(1, `rgba(165,243,252,${0.85 * coneScale})`);
          ctx.fillStyle = coneG;
          ctx.beginPath();
          ctx.moveTo(nozzleX - flareW, cy - 1.5 * scale);
          ctx.lineTo(nozzleX + 6 * scale, cy - flareH);
          ctx.lineTo(nozzleX + 6 * scale, cy + flareH);
          ctx.lineTo(nozzleX - flareW, cy + 1.5 * scale);
          ctx.closePath();
          ctx.fill();
        }
      }

      if (!state.reducedMotion) {
        data.sparkAccum += (p * 14 + state.dragEnergy * 34) * dt;
        while (data.sparkAccum >= 1) {
          data.sparkAccum -= 1;
          if (data.sparks.length > 48) data.sparks.shift();
          data.sparks.push({
            x: nozzleX - Math.random() * 6 * scale,
            y: cy + (Math.random() - 0.5) * (6 + (p + state.dragEnergy) * 5) * scale,
            vx: -(65 + Math.random() * 145 + (p + state.dragEnergy) * 115) * scale,
            vy: (Math.random() - 0.5) * 26 * scale,
            life: 1,
            decay: 1.8 + Math.random() * 1.5,
            size: (1.1 + Math.random() * 1.5) * scale,
            gold: Math.random() > 0.72,
          });
        }
      }
      for (let i = data.sparks.length - 1; i >= 0; i--) {
        const sp = data.sparks[i]!;
        sp.x += sp.vx * dt;
        sp.y += sp.vy * dt;
        sp.life -= sp.decay * dt;
        if (sp.life <= 0) {
          data.sparks.splice(i, 1);
          continue;
        }
        ctx.fillStyle = sp.gold
          ? `rgba(253,224,71,${sp.life * 0.85})`
          : `rgba(125,243,255,${sp.life * 0.9})`;
        ctx.beginPath();
        ctx.arc(sp.x, sp.y, sp.size * sp.life, 0, Math.PI * 2);
        ctx.fill();
      }

      drawPulseRing(ctx, thumbX, cy, thumbRadius, state.pulseStrength, scale, [125, 243, 255]);
      ctx.restore();
    },
  },

  aurora: {
    id: "aurora",
    initialIndex: 3,
    createData: () => ({
      kind: "aurora",
      motes: Array.from({ length: 48 }, (_, i) => ({
        x: (i * 0.6180339) % 1,
        y: 0.12 + ((i * 0.381966) % 0.76),
        r: 0.8 + (i % 4) * 0.45,
        speedY: 0.08 + (i % 5) * 0.04,
        phase: i * 0.91,
        violet: i % 5 === 0,
      })),
    }),
    animateCraft(svg, state, p, dt) {
      const rotor = svg.querySelector<SVGElement>('[data-thinking-slider-craft-part="rotor"]');
      if (rotor) {
        const speed = state.reducedMotion ? 8 : 32 + p * 110 + state.dragEnergy * 180;
        state.craftAngle = (state.craftAngle + speed * dt) % 360;
        rotor.setAttribute("transform", `rotate(${state.craftAngle.toFixed(1)} 32 32)`);
      }
      const s = 1 + state.dragEnergy * 0.06;
      svg.style.transform = `scale(${s.toFixed(3)})`;
    },
    render(ctx, data, state, metrics, dt, getThumbCenterX) {
      if (data.kind !== "aurora") return;
      const { width: w, height: h, thumbSize, minX, stopCount } = metrics;
      const p = state.progress;
      const cy = h * 0.5;
      const scale = h / 60;
      const thumbX = getThumbCenterX(p);
      const thumbRadius = thumbSize * 0.5;
      const t = state.time * (state.reducedMotion ? 0.2 : 1);

      const sky = ctx.createLinearGradient(0, 0, w, h);
      sky.addColorStop(0, "#03080d");
      sky.addColorStop(0.55, "#06151c");
      sky.addColorStop(1, "#0d1124");
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, w, h);

      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      const auroraStrength = 0.22 + p * 0.55 + state.dragEnergy * 0.2;

      for (let layer = 0; layer < 2; layer++) {
        const grad = ctx.createLinearGradient(0, 0, w, 0);
        if (layer === 0) {
          grad.addColorStop(0, `rgba(16,185,129,${0.12 * auroraStrength})`);
          grad.addColorStop(0.45, `rgba(45,212,191,${0.34 * auroraStrength})`);
          grad.addColorStop(0.85, `rgba(139,92,246,${0.26 * auroraStrength})`);
          grad.addColorStop(1, `rgba(52,211,153,${0.18 * auroraStrength})`);
        } else {
          grad.addColorStop(0, "rgba(6,182,212,0)");
          grad.addColorStop(0.35, `rgba(110,231,183,${0.24 * auroraStrength})`);
          grad.addColorStop(0.75, `rgba(167,139,250,${0.28 * auroraStrength})`);
          grad.addColorStop(1, `rgba(45,212,191,${0.22 * auroraStrength})`);
        }

        ctx.beginPath();
        ctx.moveTo(0, h);
        const steps = 28;
        for (let i = 0; i <= steps; i++) {
          const x = (i / steps) * w;
          const wave =
            Math.sin(x * 0.015 + t * (1.2 + layer * 0.5) + layer * 2) * (9 + p * 7) * scale +
            Math.cos(x * 0.031 - t * 0.9) * 5 * scale;
          const y = h * (0.36 + layer * 0.14) + wave;
          ctx.lineTo(x, y);
        }
        ctx.lineTo(w, h);
        ctx.closePath();
        ctx.fillStyle = grad;
        ctx.fill();
      }

      for (const m of data.motes) {
        m.y -= m.speedY * dt * (0.4 + p * 0.8 + state.dragEnergy * 0.9);
        m.x += Math.sin(t * 1.4 + m.phase) * 0.015 * dt;
        if (m.y < -0.1) m.y += 1.2;
        if (m.x > 1.05) m.x -= 1.1;
        if (m.x < -0.05) m.x += 1.1;

        const mx = m.x * w;
        const my = m.y * h;
        const pulse = 0.45 + 0.55 * Math.sin(t * 2.5 + m.phase);
        const alpha = (0.2 + p * 0.55) * pulse;
        ctx.fillStyle = m.violet ? `rgba(196,181,253,${alpha})` : `rgba(167,243,208,${alpha})`;
        ctx.beginPath();
        ctx.arc(mx, my, m.r * scale, 0, Math.PI * 2);
        ctx.fill();
      }

      drawCenterConstellationTicks(ctx, h, p, stopCount, getThumbCenterX, [167, 243, 208]);

      const startX = minX - 8 * scale;
      const endX = thumbX - thumbRadius * 0.72;
      const len = endX - startX;
      if (len > 4) {
        const amp = (4.5 + p * 8.5 + state.dragEnergy * 5) * scale;
        const freq = 0.048 + p * 0.025;
        const phaseSpeed = t * (4.2 + p * 4.5);

        for (let sIdx = 0; sIdx < 2; sIdx++) {
          ctx.beginPath();
          const segs = Math.max(18, Math.floor(len / 5));
          for (let i = 0; i <= segs; i++) {
            const u = i / segs;
            const x = lerp(startX, endX, u);
            const env = Math.sin(u * Math.PI * 0.88) * (0.35 + 0.65 * u);
            const offset = Math.sin(x * freq - phaseSpeed + sIdx * Math.PI) * amp * env;
            const y = cy + offset;
            if (i === 0) ctx.moveTo(x, y);
            else ctx.lineTo(x, y);
          }
          ctx.strokeStyle =
            sIdx === 0
              ? `rgba(110,231,183,${0.65 + p * 0.3})`
              : `rgba(167,139,250,${0.55 + p * 0.3})`;
          ctx.lineWidth = (2.4 + p * 1.1) * scale;
          ctx.stroke();

          ctx.strokeStyle = "rgba(255,255,255,0.45)";
          ctx.lineWidth = 0.9 * scale;
          ctx.stroke();
        }

        const carrierG = ctx.createLinearGradient(startX, 0, endX + 8 * scale, 0);
        carrierG.addColorStop(0, "rgba(52,211,153,0)");
        carrierG.addColorStop(0.2, "rgba(52,211,153,0.42)");
        carrierG.addColorStop(1, "rgba(236,253,245,0.92)");
        ctx.fillStyle = carrierG;
        ctx.fillRect(startX, cy - 1.2 * scale, len + 8 * scale, 2.4 * scale);
      }

      drawPulseRing(ctx, thumbX, cy, thumbRadius, state.pulseStrength, scale, [110, 231, 183]);
      ctx.restore();
    },
  },

  solar: {
    id: "solar",
    initialIndex: 2,
    createData: () => ({
      kind: "solar",
      embers: Array.from({ length: 58 }, (_, i) => ({
        x: (i * 0.6180339) % 1,
        y: 0.1 + ((i * 0.381966) % 0.8),
        vx: -(0.06 + (i % 6) * 0.03),
        vy: (i % 2 === 0 ? -1 : 1) * (0.04 + (i % 4) * 0.025),
        size: 0.9 + (i % 4) * 0.55,
        phase: i * 1.17,
      })),
    }),
    animateCraft(svg, state, p) {
      const velNorm = clamp(state.velocity, -2.5, 2.5);
      const tiltDeg = clamp(velNorm * -2.6, -6, 6);
      const pulse = state.reducedMotion ? 1 : 1 + Math.sin(state.time * 4) * (0.015 + p * 0.02);
      svg.style.transform = `rotate(${tiltDeg.toFixed(2)}deg) scale(${(pulse + state.dragEnergy * 0.05).toFixed(3)})`;
    },
    render(ctx, data, state, metrics, dt, getThumbCenterX) {
      if (data.kind !== "solar") return;
      const { width: w, height: h, thumbSize, minX, stopCount } = metrics;
      const p = state.progress;
      const cy = h * 0.5;
      const scale = h / 60;
      const thumbX = getThumbCenterX(p);
      const thumbRadius = thumbSize * 0.5;
      const nozzleX = thumbX - thumbRadius * 0.52;
      const t = state.time * (state.reducedMotion ? 0.2 : 1);

      const bg = ctx.createLinearGradient(0, 0, w, 0);
      bg.addColorStop(0, "#140804");
      bg.addColorStop(0.45, `rgba(68,18,8,${0.35 + p * 0.45})`);
      bg.addColorStop(0.85, `rgba(124,45,18,${0.25 + p * 0.48})`);
      bg.addColorStop(1, `rgba(217,119,6,${0.18 + p * 0.35})`);
      ctx.fillStyle = "#0b0504";
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, w, h);

      ctx.save();
      ctx.globalCompositeOperation = "lighter";

      const sunX = minX - 8 * scale;
      const sunPulse = 0.94 + Math.sin(t * 2.6) * 0.06;
      const sunR = h * (0.55 + p * 0.22) * sunPulse;
      const sunG = ctx.createRadialGradient(sunX, cy, 0, sunX, cy, sunR);
      sunG.addColorStop(0, "rgba(255,251,235,0.95)");
      sunG.addColorStop(0.24, "rgba(251,191,36,0.82)");
      sunG.addColorStop(0.55, "rgba(234,88,12,0.34)");
      sunG.addColorStop(1, "rgba(234,88,12,0)");
      ctx.fillStyle = sunG;
      ctx.beginPath();
      ctx.arc(sunX, cy, sunR, 0, Math.PI * 2);
      ctx.fill();

      const speedMul = 0.45 + p * 1.45 + state.dragEnergy * 1.8;
      for (let i = 0; i < data.embers.length; i++) {
        const e = data.embers[i]!;
        e.x += e.vx * dt * speedMul;
        e.y += (e.vy + Math.sin(t * 2.4 + e.phase) * 0.04) * dt;
        if (e.x < -0.05) e.x += 1.1;
        if (e.y < 0.04 || e.y > 0.96) e.vy *= -1;

        const alpha = (0.22 + p * 0.65) * (0.65 + 0.35 * Math.sin(t * 5 + e.phase));
        ctx.fillStyle = i % 3 === 0 ? `rgba(254,240,138,${alpha})` : `rgba(251,146,60,${alpha})`;
        ctx.beginPath();
        ctx.arc(e.x * w, e.y * h, e.size * scale, 0, Math.PI * 2);
        ctx.fill();
      }

      drawCenterConstellationTicks(ctx, h, p, stopCount, getThumbCenterX, [253, 186, 116]);

      const beamStart = minX - 4 * scale;
      const beamLen = nozzleX - beamStart;
      if (beamLen > 3) {
        const waveAmp = (2.5 + p * 4.5 + state.dragEnergy * 3) * scale;
        ctx.beginPath();
        const segs = Math.max(16, Math.floor(beamLen / 6));
        for (let i = 0; i <= segs; i++) {
          const u = i / segs;
          const x = lerp(beamStart, nozzleX + 6 * scale, u);
          const wY = cy + Math.sin(x * 0.08 - t * 9) * waveAmp * u;
          if (i === 0) ctx.moveTo(x, wY);
          else ctx.lineTo(x, wY);
        }
        ctx.strokeStyle = `rgba(249,115,22,${0.48 + p * 0.38})`;
        ctx.lineWidth = (8 + p * 6) * scale;
        ctx.lineCap = "round";
        ctx.stroke();

        const goldG = ctx.createLinearGradient(beamStart, 0, nozzleX + 6 * scale, 0);
        goldG.addColorStop(0, "rgba(251,191,36,0.2)");
        goldG.addColorStop(0.3, "rgba(251,146,60,0.88)");
        goldG.addColorStop(1, "#fffbeb");
        ctx.fillStyle = goldG;
        const coreH = (3.5 + p * 2.2 + state.dragEnergy) * scale;
        ctx.beginPath();
        roundRectPath(ctx, beamStart, cy - coreH * 0.5, beamLen + 6 * scale, coreH, coreH * 0.5);
        ctx.fill();
      }

      drawPulseRing(ctx, thumbX, cy, thumbRadius, state.pulseStrength, scale, [253, 224, 71]);
      ctx.restore();
    },
  },

  cyber: {
    id: "cyber",
    initialIndex: 1,
    createData: () => ({
      kind: "cyber",
      packets: Array.from({ length: 18 }, (_, i) => ({
        x: (i * 0.618) % 1,
        lane: i % 5,
        speed: 0.25 + (i % 4) * 0.12,
      })),
    }),
    animateCraft(svg, state, p, dt) {
      const hex = svg.querySelector<SVGElement>('[data-thinking-slider-craft-part="hex"]');
      if (hex) {
        const speed = state.reducedMotion ? 4 : 18 + p * 65 + state.dragEnergy * 120;
        state.craftAngle = (state.craftAngle + speed * dt) % 360;
        hex.setAttribute("transform", `rotate(${state.craftAngle.toFixed(1)} 32 32)`);
      }
      const velNorm = clamp(state.velocity, -2.5, 2.5);
      svg.style.transform = `scale(${(1 + Math.abs(velNorm) * 0.04).toFixed(3)})`;
    },
    render(ctx, data, state, metrics, dt, getThumbCenterX) {
      if (data.kind !== "cyber") return;
      const { width: w, height: h, thumbSize, minX, stopCount } = metrics;
      const p = state.progress;
      const cy = h * 0.5;
      const scale = h / 60;
      const thumbX = getThumbCenterX(p);
      const thumbRadius = thumbSize * 0.5;
      const nozzleX = thumbX - thumbRadius * 0.55;
      const t = state.time * (state.reducedMotion ? 0.2 : 1);

      const bg = ctx.createLinearGradient(0, 0, w, 0);
      bg.addColorStop(0, "#070812");
      bg.addColorStop(0.55, `rgba(46,16,101,${0.32 + p * 0.42})`);
      bg.addColorStop(1, `rgba(131,24,67,${0.25 + p * 0.46})`);
      ctx.fillStyle = "#070812";
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, w, h);

      ctx.strokeStyle = `rgba(168,85,247,${0.12 + p * 0.14})`;
      ctx.lineWidth = 1;
      const gridRows = 4;
      for (let r = 1; r <= gridRows; r++) {
        const y = (h / (gridRows + 1)) * r;
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(w, y);
        ctx.stroke();
      }
      const gridCols = 14;
      const colStep = w / gridCols;
      const driftX = (t * (12 + p * 28)) % colStep;
      for (let c = 0; c <= gridCols; c++) {
        const x = c * colStep - driftX;
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, h);
        ctx.stroke();

        for (let r = 1; r <= gridRows; r++) {
          const y = (h / (gridRows + 1)) * r;
          const pulse = 0.3 + 0.7 * Math.max(0, Math.sin(t * 2.4 + c * 0.7 + r * 1.3));
          ctx.fillStyle = `rgba(232,121,249,${(0.1 + p * 0.16) * pulse})`;
          ctx.beginPath();
          ctx.arc(x, y, 1.35 * Math.max(0.8, scale), 0, Math.PI * 2);
          ctx.fill();
        }
      }

      ctx.save();
      ctx.globalCompositeOperation = "lighter";

      for (const pk of data.packets) {
        pk.x -= pk.speed * dt * (0.5 + p * 1.4 + state.dragEnergy * 1.8);
        if (pk.x < -0.1) pk.x += 1.15;
        const px = pk.x * w;
        const py = (h / 5) * (pk.lane + 0.5);
        const len = (10 + p * 24 + state.dragEnergy * 18) * scale;
        const g = ctx.createLinearGradient(px, py, px + len, py);
        g.addColorStop(0, `rgba(244,114,182,${0.35 + p * 0.5})`);
        g.addColorStop(1, "rgba(139,92,246,0)");
        ctx.fillStyle = g;
        ctx.fillRect(px, py - 1 * scale, len, 2 * scale);
      }

      drawCenterConstellationTicks(ctx, h, p, stopCount, getThumbCenterX, [244, 114, 182]);

      const startX = minX - 4 * scale;
      const beamLen = nozzleX - startX;
      if (beamLen > 4) {
        const condH = 4 * scale;
        const condG = ctx.createLinearGradient(startX, 0, nozzleX + 8 * scale, 0);
        condG.addColorStop(0, "rgba(139,92,246,0.12)");
        condG.addColorStop(0.5, `rgba(232,121,249,${0.48 + p * 0.35})`);
        condG.addColorStop(1, "rgba(255,255,255,0.92)");
        ctx.fillStyle = condG;
        ctx.beginPath();
        roundRectPath(ctx, startX, cy - condH * 0.5, beamLen + 8 * scale, condH, condH * 0.5);
        ctx.fill();

        for (let a = 0; a < 2; a++) {
          ctx.beginPath();
          const segs = Math.max(16, Math.floor(beamLen / 7));
          const amp = (4 + p * 7 + state.dragEnergy * 6) * (a === 0 ? 1 : 0.7) * scale;
          for (let i = 0; i <= segs; i++) {
            const u = i / segs;
            const x = lerp(startX, nozzleX + 4 * scale, u);
            const env = Math.sin(u * Math.PI);
            const noise =
              Math.sin(u * 18 - t * 14 + a * 3.1) * 0.55 +
              Math.sin(u * 33 + t * 22 + a * 1.7) * 0.45;
            const y = cy + noise * amp * env;
            if (i === 0) ctx.moveTo(x, y);
            else ctx.lineTo(x, y);
          }
          ctx.strokeStyle =
            a === 0
              ? `rgba(244,114,182,${0.75 + p * 0.25})`
              : `rgba(196,181,253,${0.65 + p * 0.25})`;
          ctx.lineWidth = (a === 0 ? 1.8 : 1.2) * scale;
          ctx.stroke();
        }
      }

      drawPulseRing(ctx, thumbX, cy, thumbRadius, state.pulseStrength, scale, [244, 114, 182]);
      ctx.restore();
    },
  },

  cryo: {
    id: "cryo",
    initialIndex: 4,
    createData: () => ({
      kind: "cryo",
      shards: Array.from({ length: 34 }, (_, i) => ({
        x: (i * 0.6180339) % 1,
        y: 0.1 + ((i * 0.381966) % 0.8),
        size: 2.2 + (i % 4) * 1.4,
        rot: i * 0.5,
        vRot: (i % 2 === 0 ? 1 : -1) * (0.4 + (i % 3) * 0.3),
        vx: -(0.04 + (i % 5) * 0.025),
        phase: i * 1.13,
      })),
    }),
    animateCraft(svg, state, p, dt) {
      const crystal = svg.querySelector<SVGElement>('[data-thinking-slider-craft-part="crystal"]');
      if (crystal) {
        const speed = state.reducedMotion ? 5 : 14 + p * 42 + state.dragEnergy * 110;
        state.craftAngle = (state.craftAngle + speed * dt) % 360;
        crystal.setAttribute("transform", `rotate(${state.craftAngle.toFixed(1)} 32 32)`);
      }
      svg.style.transform = `scale(${(1 + state.dragEnergy * 0.055).toFixed(3)})`;
    },
    render(ctx, data, state, metrics, dt, getThumbCenterX) {
      if (data.kind !== "cryo") return;
      const { width: w, height: h, thumbSize, minX, stopCount } = metrics;
      const p = state.progress;
      const cy = h * 0.5;
      const scale = h / 60;
      const thumbX = getThumbCenterX(p);
      const thumbRadius = thumbSize * 0.5;
      const nozzleX = thumbX - thumbRadius * 0.52;
      const t = state.time * (state.reducedMotion ? 0.2 : 1);

      const bg = ctx.createLinearGradient(0, 0, w, h);
      bg.addColorStop(0, "#040914");
      bg.addColorStop(0.5, `rgba(12,42,74,${0.48 + p * 0.42})`);
      bg.addColorStop(1, `rgba(30,58,138,${0.38 + p * 0.48})`);
      ctx.fillStyle = "#040914";
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, w, h);

      ctx.save();
      ctx.globalCompositeOperation = "lighter";

      for (let s = 0; s < 4; s++) {
        const sx = (((s * 0.27 + t * 0.03) % 1.2) - 0.1) * w;
        const rayG = ctx.createLinearGradient(sx, 0, sx + 75 * scale, h);
        rayG.addColorStop(0, "rgba(186,230,253,0)");
        rayG.addColorStop(0.5, `rgba(186,230,253,${0.06 + p * 0.1})`);
        rayG.addColorStop(1, "rgba(199,210,254,0)");
        ctx.fillStyle = rayG;
        ctx.beginPath();
        ctx.moveTo(sx, 0);
        ctx.lineTo(sx + 48 * scale, 0);
        ctx.lineTo(sx + 115 * scale, h);
        ctx.lineTo(sx + 67 * scale, h);
        ctx.closePath();
        ctx.fill();
      }

      const speedMul = 0.5 + p * 1.4 + state.dragEnergy * 1.8;
      for (let i = 0; i < data.shards.length; i++) {
        const sh = data.shards[i]!;
        sh.x += sh.vx * dt * speedMul;
        sh.rot += sh.vRot * dt;
        if (sh.x < -0.06) sh.x += 1.12;

        const sx = sh.x * w;
        const sy = sh.y * h;
        const alpha = (0.18 + p * 0.58) * (0.65 + 0.35 * Math.sin(t * 2.8 + sh.phase));
        const sz = sh.size * scale;

        ctx.save();
        ctx.translate(sx, sy);
        ctx.rotate(sh.rot);
        ctx.fillStyle = i % 3 === 0 ? `rgba(224,231,255,${alpha})` : `rgba(186,230,253,${alpha})`;
        ctx.beginPath();
        ctx.moveTo(0, -sz);
        ctx.lineTo(sz * 0.65, 0);
        ctx.lineTo(0, sz);
        ctx.lineTo(-sz * 0.65, 0);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }

      drawCenterConstellationTicks(ctx, h, p, stopCount, getThumbCenterX, [224, 242, 254]);

      const startX = minX - 4 * scale;
      const beamLen = nozzleX - startX;
      if (beamLen > 3) {
        const dispG1 = ctx.createLinearGradient(startX, 0, nozzleX + 6 * scale, 0);
        dispG1.addColorStop(0, "rgba(56,189,248,0)");
        dispG1.addColorStop(1, `rgba(125,211,252,${0.48 + p * 0.36})`);
        ctx.fillStyle = dispG1;
        ctx.fillRect(startX, cy - 5.5 * scale, beamLen + 6 * scale, 2.2 * scale);

        const dispG2 = ctx.createLinearGradient(startX, 0, nozzleX + 6 * scale, 0);
        dispG2.addColorStop(0, "rgba(165,180,252,0)");
        dispG2.addColorStop(1, `rgba(199,210,254,${0.44 + p * 0.34})`);
        ctx.fillStyle = dispG2;
        ctx.fillRect(startX, cy + 3.3 * scale, beamLen + 6 * scale, 2.2 * scale);

        const coreG = ctx.createLinearGradient(startX, 0, nozzleX + 8 * scale, 0);
        coreG.addColorStop(0, "rgba(224,242,254,0.18)");
        coreG.addColorStop(0.25, `rgba(240,249,255,${0.78 + p * 0.2})`);
        coreG.addColorStop(1, "#ffffff");
        ctx.fillStyle = coreG;
        const coreH = (3.6 + p * 1.4 + state.dragEnergy * 0.8) * scale;
        ctx.beginPath();
        roundRectPath(ctx, startX, cy - coreH * 0.5, beamLen + 8 * scale, coreH, coreH * 0.5);
        ctx.fill();
      }

      drawPulseRing(ctx, thumbX, cy, thumbRadius, state.pulseStrength, scale, [224, 242, 254]);
      ctx.restore();
    },
  },

  horology: {
    id: "horology",
    initialIndex: 3,
    createData: () => ({
      kind: "horology",
      gears: [
        { nx: 0.18, ny: 0.5, r: 30, dir: 1 },
        { nx: 0.52, ny: 0.72, r: 22, dir: -1 },
        { nx: 0.82, ny: 0.34, r: 26, dir: 1 },
      ],
      dust: Array.from({ length: 42 }, (_, i) => ({
        x: (i * 0.6180339) % 1,
        y: 0.12 + ((i * 0.381966) % 0.76),
        r: 0.7 + (i % 3) * 0.45,
        vx: -(0.025 + (i % 5) * 0.015),
        phase: i * 1.21,
      })),
    }),
    animateCraft(svg, state, p, dt) {
      const gear = svg.querySelector<SVGElement>('[data-thinking-slider-craft-part="gear"]');
      if (gear) {
        const speed = state.reducedMotion ? 6 : 22 + p * 75 + state.velocity * 140;
        state.craftAngle = (state.craftAngle + speed * dt) % 360;
        gear.setAttribute("transform", `rotate(${state.craftAngle.toFixed(1)} 32 32)`);
      }
      svg.style.transform = `scale(${(1 + state.dragEnergy * 0.05).toFixed(3)})`;
    },
    render(ctx, data, state, metrics, dt, getThumbCenterX) {
      if (data.kind !== "horology") return;
      const { width: w, height: h, thumbSize, minX, stopCount } = metrics;
      const p = state.progress;
      const cy = h * 0.5;
      const scale = h / 60;
      const thumbX = getThumbCenterX(p);
      const thumbRadius = thumbSize * 0.5;
      const nozzleX = thumbX - thumbRadius * 0.55;
      const t = state.time * (state.reducedMotion ? 0.2 : 1);

      const bg = ctx.createLinearGradient(0, 0, w, 0);
      bg.addColorStop(0, "#0a0806");
      bg.addColorStop(0.55, `rgba(48,34,16,${0.45 + p * 0.42})`);
      bg.addColorStop(1, `rgba(92,62,22,${0.32 + p * 0.48})`);
      ctx.fillStyle = "#090705";
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, w, h);

      ctx.strokeStyle = `rgba(253,230,138,${0.14 + p * 0.14})`;
      ctx.lineWidth = 1;
      const stepPx = Math.max(8, 14 * scale);
      for (let x = stepPx, idx = 1; x < w - stepPx; x += stepPx, idx++) {
        const major = idx % 5 === 0;
        const len = (major ? 6.5 : 3.2) * scale;
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, len);
        ctx.moveTo(x, h);
        ctx.lineTo(x, h - len);
        ctx.stroke();
      }

      ctx.save();
      for (const g of data.gears) {
        const gx = g.nx * w;
        const gy = g.ny * h;
        const gr = g.r * scale;
        const rot = t * (0.25 + p * 0.55 + state.dragEnergy * 0.8) * g.dir;
        ctx.save();
        ctx.translate(gx, gy);
        ctx.rotate(rot);
        ctx.strokeStyle = `rgba(245,196,81,${0.08 + p * 0.08})`;
        ctx.lineWidth = 1.1;
        ctx.beginPath();
        ctx.arc(0, 0, gr, 0, Math.PI * 2);
        ctx.stroke();
        ctx.beginPath();
        ctx.setLineDash([3 * scale, 4 * scale]);
        ctx.arc(0, 0, gr * 0.68, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);
        for (let k = 0; k < 4; k++) {
          const a = (k * Math.PI) / 2;
          ctx.beginPath();
          ctx.moveTo(Math.cos(a) * 4 * scale, Math.sin(a) * 4 * scale);
          ctx.lineTo(Math.cos(a) * gr, Math.sin(a) * gr);
          ctx.stroke();
        }
        ctx.restore();
      }
      ctx.restore();

      ctx.save();
      ctx.globalCompositeOperation = "lighter";

      const speedMul = 0.5 + p * 1.2 + state.dragEnergy * 1.6;
      for (const d of data.dust) {
        d.x += d.vx * dt * speedMul;
        if (d.x < -0.05) d.x += 1.1;
        const alpha = (0.2 + p * 0.52) * (0.55 + 0.45 * Math.sin(t * 3.2 + d.phase));
        ctx.fillStyle = `rgba(253,230,138,${alpha})`;
        ctx.beginPath();
        ctx.arc(d.x * w, d.y * h, d.r * scale, 0, Math.PI * 2);
        ctx.fill();
      }

      drawCenterConstellationTicks(ctx, h, p, stopCount, getThumbCenterX, [253, 230, 138]);

      const startX = minX - 4 * scale;
      const beamLen = nozzleX - startX;
      if (beamLen > 3) {
        const railG = ctx.createLinearGradient(startX, 0, nozzleX + 6 * scale, 0);
        railG.addColorStop(0, "rgba(245,196,81,0)");
        railG.addColorStop(0.25, `rgba(245,196,81,${0.48 + p * 0.36})`);
        railG.addColorStop(1, "rgba(254,243,199,0.92)");

        ctx.fillStyle = railG;
        ctx.fillRect(startX, cy - 4.8 * scale, beamLen + 6 * scale, 1.5 * scale);
        ctx.fillRect(startX, cy + 3.3 * scale, beamLen + 6 * scale, 1.5 * scale);

        const coreG = ctx.createLinearGradient(startX, 0, nozzleX + 8 * scale, 0);
        coreG.addColorStop(0, "rgba(251,191,36,0.18)");
        coreG.addColorStop(0.2, `rgba(253,224,71,${0.75 + p * 0.22})`);
        coreG.addColorStop(1, "#fffbeb");
        ctx.fillStyle = coreG;
        const coreH = (2.6 + p * 1.4 + state.dragEnergy * 0.7) * scale;
        ctx.beginPath();
        roundRectPath(ctx, startX, cy - coreH * 0.5, beamLen + 8 * scale, coreH, coreH * 0.5);
        ctx.fill();
      }

      drawPulseRing(ctx, thumbX, cy, thumbRadius, state.pulseStrength, scale, [253, 224, 71]);
      ctx.restore();
    },
  },

  sonar: {
    id: "sonar",
    initialIndex: 2,
    createData: () => ({
      kind: "sonar",
      plankton: Array.from({ length: 48 }, (_, i) => ({
        x: (i * 0.6180339) % 1,
        y: 0.1 + ((i * 0.381966) % 0.8),
        r: 0.9 + (i % 4) * 0.55,
        phase: i * 0.89,
        speed: 0.015 + (i % 4) * 0.01,
      })),
    }),
    animateCraft(svg, state) {
      const velNorm = clamp(state.velocity, -2.5, 2.5);
      const glideTilt = clamp(velNorm * -2.2 + Math.sin(state.time * 2.4) * 1.4, -6, 6);
      svg.style.transform = `rotate(${glideTilt.toFixed(2)}deg) scale(${(1 + state.dragEnergy * 0.05).toFixed(3)})`;
    },
    render(ctx, data, state, metrics, dt, getThumbCenterX) {
      if (data.kind !== "sonar") return;
      const { width: w, height: h, thumbSize, minX, stopCount } = metrics;
      const p = state.progress;
      const cy = h * 0.5;
      const scale = h / 60;
      const thumbX = getThumbCenterX(p);
      const thumbRadius = thumbSize * 0.5;
      const nozzleX = thumbX - thumbRadius * 0.55;
      const t = state.time * (state.reducedMotion ? 0.2 : 1);

      const bg = ctx.createLinearGradient(0, 0, w, h);
      bg.addColorStop(0, "#02090f");
      bg.addColorStop(0.5, `rgba(6,36,52,${0.6 + p * 0.35})`);
      bg.addColorStop(1, `rgba(10,64,82,${0.45 + p * 0.45})`);
      ctx.fillStyle = "#02080d";
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, w, h);

      ctx.save();
      ctx.globalCompositeOperation = "lighter";

      for (let c = 0; c < 5; c++) {
        const cx = (0.12 + c * 0.2 + Math.sin(t * 0.8 + c) * 0.04) * w;
        const caustic = ctx.createLinearGradient(cx, 0, cx + 24 * scale, h);
        caustic.addColorStop(0, `rgba(103,232,249,${0.09 + p * 0.09})`);
        caustic.addColorStop(1, "rgba(6,182,212,0)");
        ctx.fillStyle = caustic;
        ctx.beginPath();
        ctx.moveTo(cx - 12 * scale, 0);
        ctx.lineTo(cx + 18 * scale, 0);
        ctx.lineTo(cx + 46 * scale, h);
        ctx.lineTo(cx + 4 * scale, h);
        ctx.closePath();
        ctx.fill();
      }

      for (let i = 0; i < data.plankton.length; i++) {
        const pl = data.plankton[i]!;
        pl.x -= pl.speed * dt * (0.6 + p + state.dragEnergy * 1.4);
        if (pl.x < -0.04) pl.x += 1.08;
        const py = pl.y * h + Math.sin(t * 1.8 + pl.phase) * 3 * scale;
        const alpha = (0.2 + p * 0.55) * (0.5 + 0.5 * Math.sin(t * 3 + pl.phase));
        ctx.fillStyle = i % 3 === 0 ? `rgba(153,246,228,${alpha})` : `rgba(56,189,248,${alpha})`;
        ctx.beginPath();
        ctx.arc(pl.x * w, py, pl.r * scale, 0, Math.PI * 2);
        ctx.fill();
      }

      drawCenterConstellationTicks(ctx, h, p, stopCount, getThumbCenterX, [103, 232, 249]);

      const waveCount = 5;
      const maxSpan = Math.max(40, nozzleX - minX + 20 * scale);
      for (let k = 0; k < waveCount; k++) {
        const phase = (t * (0.65 + p * 0.5 + state.dragEnergy * 0.8) + k / waveCount) % 1;
        const arcX = nozzleX - phase * maxSpan;
        const arcRadius = (10 + phase * 26) * scale;
        const alpha = (1 - phase) * (0.45 + p * 0.4);
        ctx.strokeStyle = `rgba(103,232,249,${alpha})`;
        ctx.lineWidth = 1.6 * (1 - phase * 0.4) * scale;
        ctx.beginPath();
        ctx.arc(arcX + arcRadius * 0.65, cy, arcRadius, Math.PI * 0.72, Math.PI * 1.28);
        ctx.stroke();
      }

      const startX = minX - 4 * scale;
      const beamLen = nozzleX - startX;
      if (beamLen > 3) {
        const wakeG = ctx.createLinearGradient(startX, 0, nozzleX + 8 * scale, 0);
        wakeG.addColorStop(0, "rgba(6,182,212,0)");
        wakeG.addColorStop(0.35, `rgba(34,211,238,${0.36 + p * 0.34})`);
        wakeG.addColorStop(1, "rgba(236,254,255,0.92)");
        ctx.fillStyle = wakeG;
        const wakeH = (4.2 + p * 2.2 + state.dragEnergy * 1.2) * scale;
        ctx.beginPath();
        roundRectPath(ctx, startX, cy - wakeH * 0.5, beamLen + 8 * scale, wakeH, wakeH * 0.5);
        ctx.fill();
      }

      drawPulseRing(ctx, thumbX, cy, thumbRadius, state.pulseStrength, scale, [103, 232, 249]);
      ctx.restore();
    },
  },

  sakura: {
    id: "sakura",
    initialIndex: 4,
    createData: () => ({
      kind: "sakura",
      petals: Array.from({ length: 30 }, (_, i) => ({
        x: (i * 0.6180339) % 1,
        y: 0.08 + ((i * 0.381966) % 0.84),
        size: 2.6 + (i % 4) * 1.1,
        rot: i * 0.7,
        vRot: (i % 2 === 0 ? 1 : -1) * (0.7 + (i % 3) * 0.45),
        vx: -(0.04 + (i % 5) * 0.02),
        vy: 0.015 + (i % 3) * 0.015,
        phase: i * 1.1,
        goldFleck: i % 5 === 0,
      })),
    }),
    animateCraft(svg, state, p, dt) {
      const blossom = svg.querySelector<SVGElement>('[data-thinking-slider-craft-part="blossom"]');
      if (blossom) {
        const speed = state.reducedMotion ? 4 : 12 + p * 35 + state.dragEnergy * 95;
        state.craftAngle = (state.craftAngle + speed * dt) % 360;
        blossom.setAttribute("transform", `rotate(${state.craftAngle.toFixed(1)} 32 32)`);
      }
      svg.style.transform = `scale(${(1 + state.dragEnergy * 0.055).toFixed(3)})`;
    },
    render(ctx, data, state, metrics, dt, getThumbCenterX) {
      if (data.kind !== "sakura") return;
      const { width: w, height: h, thumbSize, minX, stopCount } = metrics;
      const p = state.progress;
      const cy = h * 0.5;
      const scale = h / 60;
      const thumbX = getThumbCenterX(p);
      const thumbRadius = thumbSize * 0.5;
      const nozzleX = thumbX - thumbRadius * 0.52;
      const t = state.time * (state.reducedMotion ? 0.2 : 1);

      const bg = ctx.createLinearGradient(0, 0, w, 0);
      bg.addColorStop(0, "#0c070a");
      bg.addColorStop(0.5, `rgba(56,18,34,${0.48 + p * 0.38})`);
      bg.addColorStop(1, `rgba(110,24,52,${0.38 + p * 0.46})`);
      ctx.fillStyle = "#0a0608";
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, w, h);

      ctx.save();
      ctx.globalCompositeOperation = "lighter";

      for (let layer = 0; layer < 2; layer++) {
        ctx.beginPath();
        ctx.moveTo(0, h);
        for (let i = 0; i <= 24; i++) {
          const x = (i / 24) * w;
          const y =
            h * (0.42 + layer * 0.18) +
            Math.sin(x * 0.014 + t * (0.9 + layer * 0.4) + layer * 1.8) * (7 + p * 5) * scale;
          ctx.lineTo(x, y);
        }
        ctx.lineTo(w, h);
        ctx.closePath();
        ctx.fillStyle =
          layer === 0
            ? `rgba(244,63,94,${0.09 + p * 0.14})`
            : `rgba(251,191,36,${0.04 + p * 0.06})`;
        ctx.fill();
      }

      const speedMul = 0.55 + p * 1.3 + state.dragEnergy * 1.9;
      for (const pt of data.petals) {
        pt.x += pt.vx * dt * speedMul;
        pt.y += (pt.vy + Math.sin(t * 1.6 + pt.phase) * 0.03) * dt;
        pt.rot += pt.vRot * dt * (1 + state.dragEnergy * 1.5);
        if (pt.x < -0.06) pt.x += 1.12;
        if (pt.y > 1.06) pt.y -= 1.12;

        const px = pt.x * w;
        const py = pt.y * h;
        const alpha = (0.25 + p * 0.58) * (0.7 + 0.3 * Math.sin(t * 2.4 + pt.phase));

        ctx.save();
        ctx.translate(px, py);
        ctx.rotate(pt.rot);
        if (pt.goldFleck) {
          ctx.fillStyle = `rgba(253,230,138,${alpha})`;
          const sz = 2.8 * scale;
          ctx.fillRect(-sz * 0.5, -sz * 0.5, sz, sz);
        } else {
          ctx.fillStyle = `rgba(254,205,211,${alpha})`;
          ctx.beginPath();
          ctx.ellipse(0, 0, pt.size * scale, pt.size * 0.52 * scale, 0, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }

      drawCenterConstellationTicks(ctx, h, p, stopCount, getThumbCenterX, [254, 205, 211]);

      const startX = minX - 4 * scale;
      const beamLen = nozzleX - startX;
      if (beamLen > 3) {
        const waveAmp = (2 + p * 3.8 + state.dragEnergy * 3.5) * scale;
        ctx.beginPath();
        const segs = Math.max(16, Math.floor(beamLen / 6));
        for (let i = 0; i <= segs; i++) {
          const u = i / segs;
          const x = lerp(startX, nozzleX + 6 * scale, u);
          const y = cy + Math.sin(u * Math.PI * 2.5 - t * 4.5) * waveAmp * Math.sin(u * Math.PI);
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.strokeStyle = `rgba(251,113,133,${0.48 + p * 0.38})`;
        ctx.lineWidth = (6 + p * 4) * scale;
        ctx.lineCap = "round";
        ctx.stroke();

        const silkG = ctx.createLinearGradient(startX, 0, nozzleX + 8 * scale, 0);
        silkG.addColorStop(0, "rgba(254,205,211,0.18)");
        silkG.addColorStop(0.3, `rgba(255,228,230,${0.78 + p * 0.2})`);
        silkG.addColorStop(1, "#fff1f2");
        ctx.fillStyle = silkG;
        const coreH = (3.0 + p * 1.4 + state.dragEnergy * 0.7) * scale;
        ctx.beginPath();
        roundRectPath(ctx, startX, cy - coreH * 0.5, beamLen + 8 * scale, coreH, coreH * 0.5);
        ctx.fill();
      }

      drawPulseRing(ctx, thumbX, cy, thumbRadius, state.pulseStrength, scale, [254, 205, 211]);
      ctx.restore();
    },
  },
};
