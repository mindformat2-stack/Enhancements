import { useEffect, useRef } from 'react';

export type WavePageVariant =
  | 'hub'
  | 'student'
  | 'quests'
  | 'gala'
  | 'parents'
  | 'resources'
  | 'admin'
  | 'teacher'
  | 'judge'
  | 'faculty'
  | 'reset';

interface ComputingWavesBackgroundProps {
  variant: WavePageVariant;
}

type MotifMode =
  | 'astrolabe'
  | 'circuit'
  | 'constellation'
  | 'blueprint'
  | 'precision'
  | 'horizon';

interface VariantTheme {
  mode: MotifMode;
  ribbonCount: number;
  ribbonSpeed: number;
  moteCountDesktop: number;
  moteCountCompact: number;
  goldBias: number;
  constellationReach: number;
}

const VARIANT_THEMES: Record<WavePageVariant, VariantTheme> = {
  hub: {
    mode: 'astrolabe',
    ribbonCount: 5,
    ribbonSpeed: 0.24,
    moteCountDesktop: 56,
    moteCountCompact: 28,
    goldBias: 0.68,
    constellationReach: 130,
  },
  gala: {
    mode: 'constellation',
    ribbonCount: 5,
    ribbonSpeed: 0.22,
    moteCountDesktop: 52,
    moteCountCompact: 24,
    goldBias: 0.78,
    constellationReach: 145,
  },
  quests: {
    mode: 'circuit',
    ribbonCount: 4,
    ribbonSpeed: 0.22,
    moteCountDesktop: 50,
    moteCountCompact: 24,
    goldBias: 0.62,
    constellationReach: 118,
  },
  student: {
    mode: 'constellation',
    ribbonCount: 5,
    ribbonSpeed: 0.25,
    moteCountDesktop: 64,
    moteCountCompact: 32,
    goldBias: 0.72,
    constellationReach: 155,
  },
  resources: {
    mode: 'blueprint',
    ribbonCount: 4,
    ribbonSpeed: 0.19,
    moteCountDesktop: 44,
    moteCountCompact: 22,
    goldBias: 0.64,
    constellationReach: 120,
  },
  admin: {
    mode: 'precision',
    ribbonCount: 4,
    ribbonSpeed: 0.18,
    moteCountDesktop: 42,
    moteCountCompact: 20,
    goldBias: 0.56,
    constellationReach: 125,
  },
  teacher: {
    mode: 'precision',
    ribbonCount: 4,
    ribbonSpeed: 0.19,
    moteCountDesktop: 42,
    moteCountCompact: 20,
    goldBias: 0.58,
    constellationReach: 125,
  },
  judge: {
    mode: 'precision',
    ribbonCount: 4,
    ribbonSpeed: 0.18,
    moteCountDesktop: 44,
    moteCountCompact: 20,
    goldBias: 0.64,
    constellationReach: 125,
  },
  faculty: {
    mode: 'precision',
    ribbonCount: 4,
    ribbonSpeed: 0.19,
    moteCountDesktop: 42,
    moteCountCompact: 20,
    goldBias: 0.58,
    constellationReach: 125,
  },
  parents: {
    mode: 'horizon',
    ribbonCount: 5,
    ribbonSpeed: 0.21,
    moteCountDesktop: 48,
    moteCountCompact: 24,
    goldBias: 0.66,
    constellationReach: 128,
  },
  reset: {
    mode: 'horizon',
    ribbonCount: 4,
    ribbonSpeed: 0.18,
    moteCountDesktop: 36,
    moteCountCompact: 18,
    goldBias: 0.65,
    constellationReach: 115,
  },
};

// Official House Style RGB tuples
const NAVY = '15, 29, 58'; // #0F1D3A
const ROYAL_GOLD = '184, 134, 11'; // #B8860B
const BRIGHT_GOLD = '201, 154, 46'; // #C99A2E
const CHAMPAGNE = '234, 215, 164'; // #EAD7A4

interface RibbonDef {
  yRatio: number;
  amplitude: number;
  freq1: number;
  freq2: number;
  phase1: number;
  phase2: number;
  speedMult: number;
  isGold: boolean;
  alpha: number;
  twinOffset: number;
  pulseT: number;
  pulseSpeed: number;
  pulseDir: 1 | -1;
}

interface MoteNode {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  shape: 'diamond' | 'star' | 'ring';
  isGold: boolean;
  alpha: number;
  twinklePhase: number;
  twinkleSpeed: number;
  rotation: number;
  rotSpeed: number;
  marginAnchored: boolean;
}

interface CircuitTrace {
  points: Array<{ x: number; y: number }>;
  totalLen: number;
  pulseProgress: number;
  pulseSpeed: number;
  isGold: boolean;
  edgeSide: 'left' | 'right' | 'top' | 'bottom';
}

interface EdgeBloom {
  x: number;
  y: number;
  age: number;
  maxAge: number;
  maxRadius: number;
  isGold: boolean;
  sparks: Array<{
    angle: number;
    speed: number;
    size: number;
  }>;
}

/**
 * Computes a smooth readability attenuation factor:
 * Vibrant & crisp along the outer margins and corners, softly hushed behind the
 * central reading column so prose and cards remain effortlessly legible.
 */
function corridorAttenuation(x: number, y: number, w: number, h: number): number {
  const nx = Math.abs((x / Math.max(1, w)) * 2 - 1); // 0 at centre, 1 at left/right edges
  const ny = Math.abs((y / Math.max(1, h)) * 2 - 1); // 0 at vertical middle, 1 at top/bottom
  const edgeWeight = Math.min(1, Math.hypot(nx * 1.05, ny * 0.65));
  return 0.42 + 0.58 * edgeWeight * edgeWeight;
}

function drawDiamond(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
  rotation: number,
) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rotation);
  ctx.beginPath();
  ctx.moveTo(0, -r);
  ctx.lineTo(r * 0.72, 0);
  ctx.lineTo(0, r);
  ctx.lineTo(-r * 0.72, 0);
  ctx.closePath();
  ctx.restore();
}

function drawFourPointStar(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  outerR: number,
  rotation: number,
) {
  const innerR = outerR * 0.28;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rotation);
  ctx.beginPath();
  for (let i = 0; i < 8; i++) {
    const angle = (i * Math.PI) / 4;
    const rad = i % 2 === 0 ? outerR : innerR;
    const px = Math.cos(angle) * rad;
    const py = Math.sin(angle) * rad;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.restore();
}

function drawEightPointHeritageStar(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number,
  rotation: number,
  strokeStyle: string,
  lineWidth: number,
) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(rotation);
  ctx.strokeStyle = strokeStyle;
  ctx.lineWidth = lineWidth;

  // Two interlocking rotated squares (Rub el Hizb — classic Qatari architectural motif)
  for (let s = 0; s < 2; s++) {
    ctx.save();
    ctx.rotate((s * Math.PI) / 4);
    const side = radius * Math.SQRT2;
    ctx.strokeRect(-side / 2, -side / 2, side, side);
    ctx.restore();
  }
  ctx.restore();
}

function drawAstrolabeMedallion(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number,
  t: number,
  alphaScale: number,
  preciseTicks: boolean,
) {
  ctx.save();
  ctx.translate(cx, cy);

  // Outer fine gold ring
  ctx.beginPath();
  ctx.arc(0, 0, radius, 0, Math.PI * 2);
  ctx.strokeStyle = `rgba(${BRIGHT_GOLD}, ${0.22 * alphaScale})`;
  ctx.lineWidth = 1;
  ctx.stroke();

  // Secondary navy dashed orbital ring (slow counter-rotation)
  ctx.save();
  ctx.rotate(-t * 0.035);
  ctx.setLineDash([4, 8]);
  ctx.beginPath();
  ctx.arc(0, 0, radius * 0.84, 0, Math.PI * 2);
  ctx.strokeStyle = `rgba(${NAVY}, ${0.15 * alphaScale})`;
  ctx.lineWidth = 0.9;
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.restore();

  // Inner golden ring
  ctx.beginPath();
  ctx.arc(0, 0, radius * 0.62, 0, Math.PI * 2);
  ctx.strokeStyle = `rgba(${ROYAL_GOLD}, ${0.18 * alphaScale})`;
  ctx.lineWidth = 0.85;
  ctx.stroke();

  // Calibrated astrolabe compass ticks
  const tickCount = preciseTicks ? 48 : 32;
  ctx.save();
  ctx.rotate(t * 0.022);
  for (let i = 0; i < tickCount; i++) {
    const a = (i / tickCount) * Math.PI * 2;
    const major = i % 4 === 0;
    const r0 = radius * (major ? 0.92 : 0.955);
    const r1 = radius * 1.0;
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * r0, Math.sin(a) * r0);
    ctx.lineTo(Math.cos(a) * r1, Math.sin(a) * r1);
    ctx.strokeStyle = major
      ? `rgba(${ROYAL_GOLD}, ${0.28 * alphaScale})`
      : `rgba(${NAVY}, ${0.13 * alphaScale})`;
    ctx.lineWidth = major ? 1.1 : 0.7;
    ctx.stroke();
  }
  ctx.restore();

  // Delicate Qatari 8-point star filigree at centre
  drawEightPointHeritageStar(
    ctx,
    0,
    0,
    radius * 0.42,
    t * 0.018,
    `rgba(${BRIGHT_GOLD}, ${0.2 * alphaScale})`,
    0.9,
  );
  drawEightPointHeritageStar(
    ctx,
    0,
    0,
    radius * 0.24,
    -t * 0.028,
    `rgba(${NAVY}, ${0.14 * alphaScale})`,
    0.8,
  );

  // Two luminous gold orbital signal packets gliding along the rings
  const orb1Angle = t * 0.16;
  const ox1 = Math.cos(orb1Angle) * radius;
  const oy1 = Math.sin(orb1Angle) * radius;
  const glow1 = ctx.createRadialGradient(ox1, oy1, 0, ox1, oy1, 14);
  glow1.addColorStop(0, `rgba(${BRIGHT_GOLD}, ${0.52 * alphaScale})`);
  glow1.addColorStop(1, `rgba(${BRIGHT_GOLD}, 0)`);
  ctx.fillStyle = glow1;
  ctx.beginPath();
  ctx.arc(ox1, oy1, 14, 0, Math.PI * 2);
  ctx.fill();
  drawDiamond(ctx, ox1, oy1, 3.2, orb1Angle);
  ctx.fillStyle = `rgba(${ROYAL_GOLD}, ${0.85 * alphaScale})`;
  ctx.fill();

  const orb2Angle = -t * 0.11 + 2.1;
  const ox2 = Math.cos(orb2Angle) * (radius * 0.62);
  const oy2 = Math.sin(orb2Angle) * (radius * 0.62);
  const glow2 = ctx.createRadialGradient(ox2, oy2, 0, ox2, oy2, 10);
  glow2.addColorStop(0, `rgba(${NAVY}, ${0.32 * alphaScale})`);
  glow2.addColorStop(1, `rgba(${NAVY}, 0)`);
  ctx.fillStyle = glow2;
  ctx.beginPath();
  ctx.arc(ox2, oy2, 10, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(ox2, oy2, 2.3, 0, Math.PI * 2);
  ctx.fillStyle = `rgba(${NAVY}, ${0.65 * alphaScale})`;
  ctx.fill();

  ctx.restore();
}

function buildCircuitTraces(w: number, h: number): CircuitTrace[] {
  const traces: CircuitTrace[] = [];
  const marginW = Math.max(90, Math.min(260, w * 0.2));
  const rowSteps = 5;

  for (let sideIdx = 0; sideIdx < 2; sideIdx++) {
    const isLeft = sideIdx === 0;
    for (let i = 0; i < rowSteps; i++) {
      const startY = h * (0.1 + (i / Math.max(1, rowSteps - 1)) * 0.8);
      const x0 = isLeft ? 0 : w;
      const dir = isLeft ? 1 : -1;
      const seg1 = marginW * (0.28 + ((i * 37) % 10) * 0.035);
      const diag = 26 + ((i * 19) % 3) * 14;
      const diagSign = i % 2 === 0 ? 1 : -1;
      const seg2 = marginW * (0.24 + ((i * 23) % 7) * 0.03);
      const seg3 = 22 + ((i * 13) % 4) * 10;

      const p0 = { x: x0, y: startY };
      const p1 = { x: x0 + dir * seg1, y: startY };
      const p2 = { x: p1.x + dir * diag, y: startY + diagSign * diag };
      const p3 = { x: p2.x + dir * seg2, y: p2.y };
      const p4 = { x: p3.x + dir * seg3, y: p3.y - diagSign * seg3 };

      const pts = [p0, p1, p2, p3, p4];
      let totalLen = 0;
      for (let k = 1; k < pts.length; k++) {
        totalLen += Math.hypot(pts[k].x - pts[k - 1].x, pts[k].y - pts[k - 1].y);
      }

      traces.push({
        points: pts,
        totalLen,
        pulseProgress: ((i * 0.23 + sideIdx * 0.47) % 1),
        pulseSpeed: 0.055 + ((i * 11 + sideIdx * 7) % 5) * 0.011,
        isGold: (i + sideIdx) % 3 !== 0,
        edgeSide: isLeft ? 'left' : 'right',
      });
    }
  }
  return traces;
}

function pointAlongPolyline(
  pts: Array<{ x: number; y: number }>,
  totalLen: number,
  t: number,
): { x: number; y: number; angle: number } {
  const target = Math.max(0, Math.min(1, t)) * totalLen;
  let walked = 0;
  for (let i = 1; i < pts.length; i++) {
    const dx = pts[i].x - pts[i - 1].x;
    const dy = pts[i].y - pts[i - 1].y;
    const seg = Math.hypot(dx, dy);
    if (walked + seg >= target || i === pts.length - 1) {
      const local = seg > 0 ? (target - walked) / seg : 0;
      return {
        x: pts[i - 1].x + dx * local,
        y: pts[i - 1].y + dy * local,
        angle: Math.atan2(dy, dx),
      };
    }
    walked += seg;
  }
  return { x: pts[0].x, y: pts[0].y, angle: 0 };
}

export function ComputingWavesBackground({ variant }: ComputingWavesBackgroundProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const theme = VARIANT_THEMES[variant] || VARIANT_THEMES.hub;
    const reducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    let width = window.innerWidth;
    let height = window.innerHeight;
    let dpr = Math.min(window.devicePixelRatio || 1, 2);

    const pointer = { x: width * 0.5, y: height * 0.5, tx: width * 0.5, ty: height * 0.5, active: false };

    let ribbons: RibbonDef[] = [];
    let motes: MoteNode[] = [];
    let circuits: CircuitTrace[] = [];
    const blooms: EdgeBloom[] = [];

    const spawnEdgeBloom = (x: number, y: number, isGold: boolean) => {
      if (blooms.length > 14) return;
      const sparks = Array.from({ length: 4 }, (_, i) => ({
        angle: (i / 4) * Math.PI * 2 + Math.random() * 0.8,
        speed: 0.35 + Math.random() * 0.55,
        size: 2 + Math.random() * 1.8,
      }));
      blooms.push({
        x: Math.max(4, Math.min(width - 4, x)),
        y: Math.max(4, Math.min(height - 4, y)),
        age: 0,
        maxAge: 2.4 + Math.random() * 1.0,
        maxRadius: 34 + Math.random() * 24,
        isGold,
        sparks,
      });
    };

    const seedScene = () => {
      const compact = width < 768;

      // 1. Desert Rose Silk Signal Ribbons
      ribbons = Array.from({ length: theme.ribbonCount }, (_, idx) => {
        const spread = theme.ribbonCount > 1 ? idx / (theme.ribbonCount - 1) : 0.5;
        const yRatio =
          theme.mode === 'horizon'
            ? 0.52 + spread * 0.4
            : 0.14 + spread * 0.72;
        return {
          yRatio,
          amplitude: (compact ? 22 : 38) + (idx % 3) * 14,
          freq1: 0.00145 + idx * 0.00028,
          freq2: 0.0031 + (idx % 2) * 0.00065,
          phase1: idx * 1.45,
          phase2: idx * 2.1 + 0.7,
          speedMult: 0.75 + (idx % 3) * 0.22,
          isGold: idx % 2 === 0 || theme.goldBias > 0.68,
          alpha: idx % 2 === 0 ? 0.25 : 0.16,
          twinOffset: (idx % 2 === 0 ? 1 : -1) * (compact ? 7 : 12),
          pulseT: (idx * 0.21) % 1,
          pulseSpeed: 0.022 + (idx % 3) * 0.007,
          pulseDir: idx % 2 === 0 ? 1 : -1,
        };
      });

      // 2. Geometric Gold & Navy Constellation Motes
      const count = compact ? theme.moteCountCompact : theme.moteCountDesktop;
      motes = Array.from({ length: count }, (_, i) => {
        const marginAnchored = i < count * 0.65;
        let x: number;
        if (marginAnchored) {
          const leftSide = i % 2 === 0;
          x = leftSide
            ? Math.random() * width * 0.28
            : width - Math.random() * width * 0.28;
        } else {
          x = Math.random() * width;
        }
        const y = Math.random() * height;
        const angle = Math.random() * Math.PI * 2;
        const speed = 0.08 + Math.random() * 0.22;
        const rShape = Math.random();
        const shape: MoteNode['shape'] =
          rShape < 0.55 ? 'diamond' : rShape < 0.85 ? 'star' : 'ring';

        return {
          x,
          y,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed - 0.04,
          size: shape === 'star' ? 3.2 + Math.random() * 3.0 : 2.0 + Math.random() * 2.6,
          shape,
          isGold: Math.random() < theme.goldBias,
          alpha: 0.26 + Math.random() * 0.34,
          twinklePhase: Math.random() * Math.PI * 2,
          twinkleSpeed: 0.55 + Math.random() * 0.9,
          rotation: Math.random() * Math.PI,
          rotSpeed: (Math.random() - 0.5) * 0.008,
          marginAnchored,
        };
      });

      // 3. Heritage Circuit Traces (used on Quests & Blueprint modes)
      circuits = buildCircuitTraces(width, height);
    };

    const resize = () => {
      width = window.innerWidth;
      height = window.innerHeight;
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      seedScene();
    };

    resize();

    const onPointerMove = (e: PointerEvent) => {
      pointer.tx = e.clientX;
      pointer.ty = e.clientY;
      pointer.active = true;
    };

    window.addEventListener('resize', resize);
    window.addEventListener('pointermove', onPointerMove, { passive: true });

    let rafId = 0;
    let lastTs = performance.now();
    let elapsed = 0;

    const evalRibbonY = (r: RibbonDef, x: number, t: number): number => {
      const base = r.yRatio * height;
      const w1 = Math.sin(x * r.freq1 + t * theme.ribbonSpeed * r.speedMult + r.phase1);
      const w2 = Math.cos(x * r.freq2 - t * theme.ribbonSpeed * 0.68 * r.speedMult + r.phase2);
      const envelope = 0.72 + 0.28 * Math.sin(x * 0.0009 + t * 0.14);
      return base + (w1 * r.amplitude + w2 * r.amplitude * 0.42) * envelope;
    };

    const drawFrame = (ts: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (ts - lastTs) / 1000));
      lastTs = ts;
      if (!reducedMotion) {
        elapsed += dt;
      }

      // Smooth pointer parallax easing
      pointer.x += (pointer.tx - pointer.x) * 0.04;
      pointer.y += (pointer.ty - pointer.y) * 0.04;
      const pxShift = pointer.active ? (pointer.x / Math.max(1, width) - 0.5) * 18 : 0;
      const pyShift = pointer.active ? (pointer.y / Math.max(1, height) - 0.5) * 14 : 0;

      ctx.clearRect(0, 0, width, height);

      // ===== LAYER 1: Museum Gallery Atmospheric Light Veil =====
      const g1x = width * 0.86 + Math.sin(elapsed * 0.11) * 32 - pxShift * 0.5;
      const g1y = height * 0.14 + Math.cos(elapsed * 0.09) * 24 - pyShift * 0.5;
      const rad1 = Math.max(width, height) * 0.48;
      const veil1 = ctx.createRadialGradient(g1x, g1y, 0, g1x, g1y, rad1);
      veil1.addColorStop(0, `rgba(${CHAMPAGNE}, 0.22)`);
      veil1.addColorStop(0.55, `rgba(${CHAMPAGNE}, 0.07)`);
      veil1.addColorStop(1, `rgba(${CHAMPAGNE}, 0)`);
      ctx.fillStyle = veil1;
      ctx.fillRect(0, 0, width, height);

      const g2x = width * 0.12 + Math.cos(elapsed * 0.08) * 28 + pxShift * 0.4;
      const g2y = height * 0.84 + Math.sin(elapsed * 0.1) * 24 + pyShift * 0.4;
      const rad2 = Math.max(width, height) * 0.44;
      const veil2 = ctx.createRadialGradient(g2x, g2y, 0, g2x, g2y, rad2);
      veil2.addColorStop(0, `rgba(${NAVY}, 0.065)`);
      veil2.addColorStop(0.55, `rgba(${BRIGHT_GOLD}, 0.045)`);
      veil2.addColorStop(1, `rgba(${NAVY}, 0)`);
      ctx.fillStyle = veil2;
      ctx.fillRect(0, 0, width, height);

      // ===== LAYER 2: Desert Rose Silk Signal Ribbons =====
      const stepX = width < 768 ? 22 : 16;
      for (const r of ribbons) {
        const colorRgb = r.isGold ? BRIGHT_GOLD : NAVY;

        // Soft translucent silk wash beneath primary ribbon
        ctx.beginPath();
        let first = true;
        for (let x = 0; x <= width + stepX; x += stepX) {
          const cx = Math.min(width, x);
          const cy = evalRibbonY(r, cx, elapsed);
          if (first) {
            ctx.moveTo(cx, cy);
            first = false;
          } else {
            ctx.lineTo(cx, cy);
          }
        }
        ctx.strokeStyle = `rgba(${colorRgb}, ${r.alpha})`;
        ctx.lineWidth = r.isGold ? 1.25 : 1.0;
        ctx.stroke();

        // Delicate parallel twin echo contour (evoking architectural Desert Rose layers)
        ctx.beginPath();
        first = true;
        for (let x = 0; x <= width + stepX; x += stepX) {
          const cx = Math.min(width, x);
          const cy = evalRibbonY(r, cx, elapsed) + r.twinOffset * (0.85 + 0.15 * Math.sin(cx * 0.004 + elapsed * 0.4));
          if (first) {
            ctx.moveTo(cx, cy);
            first = false;
          } else {
            ctx.lineTo(cx, cy);
          }
        }
        ctx.strokeStyle = `rgba(${colorRgb}, ${r.alpha * 0.42})`;
        ctx.lineWidth = 0.7;
        ctx.stroke();

        // Luminous data packet gliding smoothly along the ribbon; triggers edge star-bloom when reaching viewport border!
        if (!reducedMotion) {
          r.pulseT += r.pulseSpeed * r.pulseDir * dt;
          if (r.pulseT >= 1) {
            r.pulseT = 0.999;
            r.pulseDir = -1;
            const ey = evalRibbonY(r, width - 2, elapsed);
            spawnEdgeBloom(width - 4, ey, r.isGold);
          } else if (r.pulseT <= 0) {
            r.pulseT = 0.001;
            r.pulseDir = 1;
            const ey = evalRibbonY(r, 2, elapsed);
            spawnEdgeBloom(4, ey, r.isGold);
          }
        }

        const px = r.pulseT * width;
        const py = evalRibbonY(r, px, elapsed);
        const atten = corridorAttenuation(px, py, width, height);

        // Luminous comet trail along the ribbon
        const trailLen = 36;
        const trailGrad = ctx.createRadialGradient(px, py, 0, px, py, trailLen * 0.55);
        trailGrad.addColorStop(0, `rgba(${r.isGold ? BRIGHT_GOLD : NAVY}, ${0.42 * atten})`);
        trailGrad.addColorStop(1, `rgba(${r.isGold ? BRIGHT_GOLD : NAVY}, 0)`);
        ctx.fillStyle = trailGrad;
        ctx.beginPath();
        ctx.arc(px, py, trailLen * 0.55, 0, Math.PI * 2);
        ctx.fill();

        drawDiamond(ctx, px, py, 3.0, elapsed * 0.8);
        ctx.fillStyle = `rgba(${r.isGold ? ROYAL_GOLD : NAVY}, ${0.8 * atten})`;
        ctx.fill();
      }

      // ===== LAYER 3: Page-Specific Heritage & Computing Architectural Motif =====
      const compact = width < 768;
      if (theme.mode === 'astrolabe') {
        const rMain = compact ? 115 : Math.min(220, width * 0.16);
        drawAstrolabeMedallion(
          ctx,
          width - rMain * 0.35 - pxShift * 0.7,
          rMain * 0.55 - pyShift * 0.6,
          rMain,
          elapsed,
          compact ? 0.65 : 1.0,
          false,
        );
        drawAstrolabeMedallion(
          ctx,
          rMain * 0.25 + pxShift * 0.5,
          height - rMain * 0.32 + pyShift * 0.5,
          rMain * 0.74,
          -elapsed * 0.85,
          compact ? 0.55 : 0.85,
          false,
        );
      } else if (theme.mode === 'precision') {
        const rMain = compact ? 105 : Math.min(195, width * 0.145);
        drawAstrolabeMedallion(
          ctx,
          width - rMain * 0.28 - pxShift * 0.5,
          height * 0.24 - pyShift * 0.5,
          rMain,
          elapsed * 0.7,
          compact ? 0.55 : 0.9,
          true,
        );
        drawAstrolabeMedallion(
          ctx,
          rMain * 0.2 + pxShift * 0.4,
          height * 0.78 + pyShift * 0.4,
          rMain * 0.68,
          -elapsed * 0.6,
          compact ? 0.45 : 0.75,
          true,
        );
      } else if (theme.mode === 'circuit' || theme.mode === 'blueprint') {
        for (const tr of circuits) {
          const rgb = tr.isGold ? BRIGHT_GOLD : NAVY;
          ctx.beginPath();
          tr.points.forEach((pt, idx) => {
            if (idx === 0) ctx.moveTo(pt.x, pt.y);
            else ctx.lineTo(pt.x, pt.y);
          });
          ctx.strokeStyle = `rgba(${rgb}, ${tr.isGold ? 0.22 : 0.14})`;
          ctx.lineWidth = 1.0;
          ctx.stroke();

          // Tiny heritage diamond terminal node at trace end
          const endPt = tr.points[tr.points.length - 1];
          drawDiamond(ctx, endPt.x, endPt.y, 3.6, 0);
          ctx.fillStyle = `rgba(${CHAMPAGNE}, 0.65)`;
          ctx.fill();
          ctx.strokeStyle = `rgba(${rgb}, 0.42)`;
          ctx.lineWidth = 0.9;
          ctx.stroke();

          // Corner bend micro-dots
          for (let k = 1; k < tr.points.length - 1; k++) {
            ctx.beginPath();
            ctx.arc(tr.points[k].x, tr.points[k].y, 1.5, 0, Math.PI * 2);
            ctx.fillStyle = `rgba(${rgb}, 0.28)`;
            ctx.fill();
          }

          // Smooth golden pulse travelling along the circuit trace
          if (!reducedMotion) {
            tr.pulseProgress += tr.pulseSpeed * dt;
            if (tr.pulseProgress >= 1) {
              tr.pulseProgress = 0;
              // Soft bloom where trace connects to the viewport edge
              spawnEdgeBloom(tr.points[0].x, tr.points[0].y, tr.isGold);
            }
          }
          const pos = pointAlongPolyline(tr.points, tr.totalLen, tr.pulseProgress);
          const pGlow = ctx.createRadialGradient(pos.x, pos.y, 0, pos.x, pos.y, 11);
          pGlow.addColorStop(0, `rgba(${tr.isGold ? BRIGHT_GOLD : NAVY}, 0.55)`);
          pGlow.addColorStop(1, `rgba(${tr.isGold ? BRIGHT_GOLD : NAVY}, 0)`);
          ctx.fillStyle = pGlow;
          ctx.beginPath();
          ctx.arc(pos.x, pos.y, 11, 0, Math.PI * 2);
          ctx.fill();

          drawDiamond(ctx, pos.x, pos.y, 2.5, pos.angle);
          ctx.fillStyle = `rgba(${tr.isGold ? ROYAL_GOLD : NAVY}, 0.82)`;
          ctx.fill();
        }

        // Blueprint mode also includes subtle architectural compass arcs in upper-right
        if (theme.mode === 'blueprint') {
          const arcR = compact ? 130 : 240;
          ctx.save();
          ctx.translate(width - 20, 20);
          for (let k = 1; k <= 3; k++) {
            ctx.beginPath();
            ctx.arc(0, 0, arcR * (k * 0.34), Math.PI * 0.52, Math.PI * 0.98);
            ctx.strokeStyle = `rgba(${k === 2 ? BRIGHT_GOLD : NAVY}, ${0.18 - k * 0.03})`;
            ctx.lineWidth = k === 2 ? 1.1 : 0.8;
            ctx.stroke();
          }
          ctx.restore();
        }
      }

      // ===== LAYER 4: Constellation Filaments & Floating Heritage Diamond Motes =====
      const reach = compact ? theme.constellationReach * 0.72 : theme.constellationReach;
      const reachSq = reach * reach;

      // Update positions & edge bounce blooms
      for (const m of motes) {
        if (!reducedMotion) {
          // Gentle multi-octave curl drift
          const curl =
            Math.sin(m.y * 0.004 + elapsed * 0.28) * 0.04 +
            Math.cos(m.x * 0.0035 - elapsed * 0.22) * 0.04;
          m.x += m.vx + curl;
          m.y += m.vy + Math.sin(m.x * 0.004 + elapsed * 0.25) * 0.035;
          m.rotation += m.rotSpeed;

          // Gentle bounce & golden edge bloom when motes kiss the viewport edges
          let hitEdge = false;
          if (m.x <= 3) {
            m.x = 4;
            m.vx = Math.abs(m.vx);
            hitEdge = true;
          } else if (m.x >= width - 3) {
            m.x = width - 4;
            m.vx = -Math.abs(m.vx);
            hitEdge = true;
          }
          if (m.y <= 3) {
            m.y = 4;
            m.vy = Math.abs(m.vy);
            hitEdge = true;
          } else if (m.y >= height - 3) {
            m.y = height - 4;
            m.vy = -Math.abs(m.vy);
            hitEdge = true;
          }

          if (hitEdge && Math.random() < 0.35) {
            spawnEdgeBloom(m.x, m.y, m.isGold);
          }
        }
      }

      // Draw fleeting constellation links between nearby motes (especially luminous on Student Hub)
      const linkAlphaBase = theme.mode === 'constellation' ? 0.22 : 0.12;
      for (let i = 0; i < motes.length; i++) {
        const a = motes[i];
        for (let j = i + 1; j < motes.length; j++) {
          const b = motes[j];
          const dx = a.x - b.x;
          const dy = a.y - b.y;
          const distSq = dx * dx + dy * dy;
          if (distSq < reachSq) {
            const dist = Math.sqrt(distSq);
            const strength = 1 - dist / reach;
            const midAtten = corridorAttenuation((a.x + b.x) * 0.5, (a.y + b.y) * 0.5, width, height);
            const lineAlpha = strength * strength * linkAlphaBase * midAtten;
            if (lineAlpha > 0.008) {
              ctx.beginPath();
              ctx.moveTo(a.x, a.y);
              ctx.lineTo(b.x, b.y);
              ctx.strokeStyle =
                a.isGold || b.isGold
                  ? `rgba(${BRIGHT_GOLD}, ${lineAlpha})`
                  : `rgba(${NAVY}, ${lineAlpha * 0.85})`;
              ctx.lineWidth = 0.75;
              ctx.stroke();
            }
          }
        }
      }

      // Render each geometric diamond / 4-point star / ring mote
      for (const m of motes) {
        const twinkle = 0.65 + 0.35 * Math.sin(elapsed * m.twinkleSpeed + m.twinklePhase);
        const atten = corridorAttenuation(m.x, m.y, width, height);
        const finalAlpha = m.alpha * twinkle * atten;
        if (finalAlpha < 0.02) continue;

        const rgb = m.isGold ? ROYAL_GOLD : NAVY;
        if (m.shape === 'diamond') {
          drawDiamond(ctx, m.x, m.y, m.size, m.rotation);
          ctx.fillStyle = `rgba(${rgb}, ${finalAlpha})`;
          ctx.fill();
        } else if (m.shape === 'star') {
          drawFourPointStar(ctx, m.x, m.y, m.size * 1.15, m.rotation);
          ctx.fillStyle = `rgba(${m.isGold ? BRIGHT_GOLD : NAVY}, ${finalAlpha * 1.05})`;
          ctx.fill();
        } else {
          ctx.beginPath();
          ctx.arc(m.x, m.y, m.size * 0.9, 0, Math.PI * 2);
          ctx.strokeStyle = `rgba(${rgb}, ${finalAlpha * 0.9})`;
          ctx.lineWidth = 0.9;
          ctx.stroke();
        }
      }

      // ===== LAYER 5: Edge-Touch Heritage Star-Bloom Ripples =====
      for (let i = blooms.length - 1; i >= 0; i--) {
        const b = blooms[i];
        if (!reducedMotion) {
          b.age += dt;
        }
        if (b.age >= b.maxAge) {
          blooms.splice(i, 1);
          continue;
        }
        const p = b.age / b.maxAge;
        const easeOut = 1 - Math.pow(1 - p, 3);
        const fade = Math.sin(p * Math.PI) * (1 - p * 0.35);
        const radius = 6 + easeOut * b.maxRadius;
        const rgb = b.isGold ? BRIGHT_GOLD : NAVY;

        // Expanding soft ring
        ctx.beginPath();
        ctx.arc(b.x, b.y, radius, 0, Math.PI * 2);
        ctx.strokeStyle = `rgba(${rgb}, ${fade * 0.34})`;
        ctx.lineWidth = 1.1 * (1 - p * 0.5);
        ctx.stroke();

        // Delicate 8-point Qatari geometric star bloom inside the ripple
        drawEightPointHeritageStar(
          ctx,
          b.x,
          b.y,
          radius * 0.52,
          p * 0.6,
          `rgba(${b.isGold ? ROYAL_GOLD : NAVY}, ${fade * 0.32})`,
          0.85,
        );

        // Micro diamond sparks drifting gently inward from the edge
        for (const sp of b.sparks) {
          const sx = b.x + Math.cos(sp.angle) * radius * 0.72 * sp.speed;
          const sy = b.y + Math.sin(sp.angle) * radius * 0.72 * sp.speed;
          drawDiamond(ctx, sx, sy, sp.size * (1 - p * 0.55), sp.angle);
          ctx.fillStyle = `rgba(${BRIGHT_GOLD}, ${fade * 0.55})`;
          ctx.fill();
        }
      }

      if (!reducedMotion && !document.hidden) {
        rafId = window.requestAnimationFrame(drawFrame);
      } else {
        rafId = 0;
      }
    };

    const handleVisibilityChange = () => {
      if (document.hidden) {
        if (rafId) {
          window.cancelAnimationFrame(rafId);
          rafId = 0;
        }
      } else if (!reducedMotion && !rafId) {
        lastTs = performance.now();
        rafId = window.requestAnimationFrame(drawFrame);
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);

    if (!document.hidden || reducedMotion) {
      rafId = window.requestAnimationFrame(drawFrame);
    }

    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('resize', resize);
      window.removeEventListener('pointermove', onPointerMove);
    };
  }, [variant]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="no-print fixed inset-0 pointer-events-none z-0"
    />
  );
}
