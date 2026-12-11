import { useEffect, useRef, useState } from 'react';
import {
  bitmap,
  buildThemeLedPalette,
  COLS,
  drawLED,
  ERROR_LED_PALETTE,
  free,
  L,
  measureTextCols,
  SCREEN,
  TAU,
  textBitmap,
  type Expr,
} from '../lib/pipLed';
import { cn } from '../lib/utils';

export type PipMood =
  | 'idle'
  | 'wave'
  | 'thinking'
  | 'talking'
  | 'error'
  | 'happy'
  | 'read'
  | 'model';

export type PipSize = 'xs' | 'sm' | 'md' | 'lg';

// Base unit dimensions in CSS are 224 x 248 (centered head + antenna + hands)
const UNIT_W = 224;
const UNIT_H = 248;

const SCALE_MAP: Record<PipSize, number> = {
  xs: 0.2,
  sm: 0.31,
  md: 0.52,
  lg: 0.72,
};

interface PipMascotProps {
  mood?: PipMood;
  ledText?: string;
  accentColor?: string;
  size?: PipSize;
  interactive?: boolean;
  hideHands?: boolean;
  className?: string;
  title?: string;
  onClick?: () => void;
}

const RED_GLOW =
  'radial-gradient(circle at 36% 32%,#fff1ef 0 16%,#ff7a6e 52%,#e5484d 100%)';
const RED_HALO =
  'radial-gradient(circle,rgba(255,110,100,.55),rgba(255,110,100,0) 70%)';

export function PipMascot({
  mood = 'idle',
  ledText,
  accentColor,
  size = 'md',
  interactive = true,
  hideHands = false,
  className,
  title,
  onClick,
}: PipMascotProps) {
  const actorRef = useRef<HTMLDivElement>(null);
  const antennaRef = useRef<HTMLDivElement>(null);
  const glowRef = useRef<HTMLDivElement>(null);
  const haloRef = useRef<HTMLDivElement>(null);
  const earLRef = useRef<HTMLElement>(null);
  const earRRef = useRef<HTMLElement>(null);
  const handLRef = useRef<HTMLDivElement>(null);
  const handRRef = useRef<HTMLDivElement>(null);
  const ledRef = useRef<HTMLCanvasElement>(null);
  const ledGlowRef = useRef<HTMLCanvasElement>(null);

  const [localWaveUntil, setLocalWaveUntil] = useState(0);
  const pointerGazeRef = useRef<{ x: number; y: number; active: boolean }>({
    x: 0,
    y: 0,
    active: false,
  });

  // Live prop refs so the 60fps rAF loop avoids restarting on every prop change
  const moodRef = useRef<PipMood>(mood);
  moodRef.current = localWaveUntil > Date.now() ? 'wave' : mood;
  const ledTextRef = useRef<string | undefined>(ledText);
  ledTextRef.current = ledText;
  const accentRef = useRef<string | undefined>(accentColor);
  accentRef.current = accentColor;
  const hideHandsRef = useRef<boolean>(hideHands);
  hideHandsRef.current = hideHands;

  useEffect(() => {
    if (localWaveUntil <= Date.now()) return;
    const ms = Math.max(10, localWaveUntil - Date.now());
    const id = window.setTimeout(() => setLocalWaveUntil(0), ms);
    return () => window.clearTimeout(id);
  }, [localWaveUntil]);

  useEffect(() => {
    if (!interactive) return;
    const onMove = (e: PointerEvent) => {
      const actor = actorRef.current;
      if (!actor) return;
      const rect = actor.getBoundingClientRect();
      const cx = rect.left + rect.width / 2;
      const cy = rect.top + rect.height / 2;
      const dx = Math.max(-1, Math.min(1, (e.clientX - cx) / 280));
      const dy = Math.max(-1, Math.min(1, (e.clientY - cy) / 240));
      pointerGazeRef.current = { x: dx, y: dy, active: true };
    };
    window.addEventListener('pointermove', onMove, { passive: true });
    return () => window.removeEventListener('pointermove', onMove);
  }, [interactive]);

  useEffect(() => {
    const ledCanvas = ledRef.current;
    const glowCanvas = ledGlowRef.current;
    if (!ledCanvas || !glowCanvas) return;
    const led = ledCanvas.getContext('2d');
    const glow = glowCanvas.getContext('2d');
    if (!led || !glow) return;

    const reduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    let rafId = 0;
    let prevExpr: Expr = 'idle';
    let targetExpr: Expr = 'idle';
    let fadeStart = 0;
    let modelStartTime = performance.now() / 1000;
    let lastLedText = ledTextRef.current;
    let lastMood = moodRef.current;
    let prevMatrix = bitmap('idle', 0, 0, 0);
    let gxSmooth = 0;
    let gySmooth = 0;
    let tySmooth = 0;
    let rotSmooth = 0;
    let sxSmooth = 1;
    let sySmooth = 1;
    let lxSmooth = 18;
    let lySmooth = 182;
    let lrotSmooth = -8;
    let rxSmooth = 158;
    let rySmooth = 182;
    let rrotSmooth = 8;

    const startTime = performance.now() / 1000;

    const step = () => {
      const now = performance.now() / 1000;
      const t = now - startTime;
      const activeMood = moodRef.current;
      const activeText = ledTextRef.current?.trim();

      if (activeText !== lastLedText || activeMood !== lastMood) {
        if (activeText) {
          modelStartTime = now;
        }
        lastLedText = activeText;
        lastMood = activeMood;
      }

      // Resolve target expression
      let desiredExpr: Expr = 'idle';
      if (activeMood === 'error') desiredExpr = 'cross';
      else if (activeMood === 'thinking') desiredExpr = 'load';
      else if (activeMood === 'talking') desiredExpr = 'talk';
      else if (activeMood === 'wave') desiredExpr = 'wave';
      else if (activeMood === 'happy') desiredExpr = 'heart';
      else if (activeMood === 'read') desiredExpr = 'read';
      else {
        const blinkCycle = t % 4.2;
        if (blinkCycle > 3.92 && blinkCycle < 4.06) desiredExpr = 'blink';
        else desiredExpr = 'idle';
      }

      if (desiredExpr !== targetExpr) {
        prevMatrix = bitmap(prevExpr, Math.round(gxSmooth), Math.round(gySmooth), t);
        prevExpr = targetExpr;
        targetExpr = desiredExpr;
        fadeStart = now;
      }

      const fadeDur = targetExpr === 'blink' || prevExpr === 'blink' ? 0.08 : 0.28;
      const fadeK = reduced ? 1 : Math.min(1, (now - fadeStart) / fadeDur);

      // Smooth gaze direction
      const ptr = pointerGazeRef.current;
      const targetGx = free(targetExpr)
        ? ptr.active
          ? ptr.x * 2.1
          : Math.sin((t * TAU) / 5.4) * 1.1
        : 0;
      const targetGy = free(targetExpr)
        ? ptr.active
          ? ptr.y * 1.2
          : targetExpr === 'read'
            ? 1
            : 0
        : 0;
      gxSmooth = L(gxSmooth, targetGx, 0.11);
      gySmooth = L(gySmooth, targetGy, 0.11);

      const palette =
        activeMood === 'error'
          ? ERROR_LED_PALETTE
          : buildThemeLedPalette(accentRef.current);

      // Draw LED face or scrolling model text
      if (activeText && activeMood === 'model') {
        const textCols = measureTextCols(activeText);
        const elapsed = now - modelStartTime;
        let scrollX = 1;
        if (textCols <= COLS - 2) {
          scrollX = Math.floor((COLS - textCols) / 2);
        } else {
          const totalSpan = textCols + COLS + 2;
          const progress = (elapsed * 10.5) % totalSpan;
          scrollX = COLS - progress;
        }
        const txtMat = textBitmap(activeText, scrollX);
        drawLED(led, glow, txtMat, txtMat, 1, palette);
      } else if (targetExpr === 'load' || targetExpr === 'talk') {
        const liveMat = bitmap(targetExpr, 0, 0, t);
        drawLED(led, glow, liveMat, liveMat, 1, palette);
      } else {
        const nextMat = bitmap(
          targetExpr,
          Math.round(gxSmooth),
          Math.round(gySmooth),
          t
        );
        drawLED(led, glow, prevMatrix, nextMat, fadeK, palette);
      }

      // Target body motion (fluid spring-like interpolation)
      let tyTarget = reduced ? 0 : 2.5 * Math.sin((t * TAU) / 2.6);
      let rotTarget = ptr.active ? ptr.x * 4.2 : Math.sin((t * TAU) / 6) * 2.1;
      let sxTarget = 1;
      let syTarget = 1;

      if (activeMood === 'wave') {
        tyTarget = -4 - 3 * Math.abs(Math.sin(t * 5.8));
        rotTarget = 5 * Math.sin(t * 5.8);
      } else if (activeMood === 'thinking') {
        tyTarget = -3 + 1.5 * Math.sin(t * 3.2);
        rotTarget = 3.2 * Math.sin(t * TAU * 0.75);
      } else if (activeMood === 'talking') {
        const hop = Math.abs(Math.sin(t * 7.5));
        tyTarget = -3.2 * hop;
        rotTarget = 2.4 * Math.sin(t * 4.5);
        sxTarget = 1 + 0.02 * hop;
        syTarget = 1 - 0.02 * hop;
      } else if (activeMood === 'error') {
        rotTarget = 7.5 * Math.sin(t * TAU * 2.1);
        tyTarget = 3;
      } else if (activeMood === 'happy') {
        const j = Math.abs(Math.sin(t * 4.8));
        tyTarget = -7 * j;
        sxTarget = 1 + 0.025 * (1 - j);
        syTarget = 1 - 0.025 * (1 - j);
      } else if (activeMood === 'model') {
        tyTarget = -3.5 * Math.abs(Math.sin(t * 3.8));
      }

      tySmooth = L(tySmooth, tyTarget, 0.14);
      rotSmooth = L(rotSmooth, rotTarget, 0.14);
      sxSmooth = L(sxSmooth, sxTarget, 0.14);
      sySmooth = L(sySmooth, syTarget, 0.14);

      if (actorRef.current) {
        actorRef.current.style.transform = `translate3d(0,${tySmooth.toFixed(2)}px,0) rotate(${rotSmooth.toFixed(2)}deg) scale(${sxSmooth.toFixed(3)},${sySmooth.toFixed(3)})`;
      }

      // Antenna sway + glow + ear lights
      const antRot = Math.sin(t * TAU * 0.85) * 4 - rotSmooth * 0.45;
      if (antennaRef.current) {
        antennaRef.current.style.transform = `rotate(${antRot.toFixed(2)}deg)`;
      }

      const isErr = activeMood === 'error';
      const glowPulse =
        activeMood === 'thinking'
          ? 0.45 + 0.55 * (0.5 + 0.5 * Math.sin(t * 6.5))
          : activeMood === 'talking' ||
              activeMood === 'wave' ||
              activeMood === 'happy' ||
              activeMood === 'model'
            ? 0.85
            : isErr
              ? 0.95
              : 0.28 + 0.14 * Math.sin(t * 2);

      const themeHex = accentRef.current || '#8ff0c2';
      const themeGlowBg = `radial-gradient(circle at 36% 32%, #ffffff 0 18%, ${themeHex} 64%, ${themeHex} 100%)`;
      const themeHaloBg = `radial-gradient(circle, ${themeHex}88, transparent 70%)`;

      if (glowRef.current) {
        glowRef.current.style.opacity = String(glowPulse);
        glowRef.current.style.background = isErr ? RED_GLOW : themeGlowBg;
      }
      if (haloRef.current) {
        haloRef.current.style.opacity = String(glowPulse * 0.8);
        haloRef.current.style.background = isErr ? RED_HALO : themeHaloBg;
      }
      [earLRef.current, earRRef.current].forEach((ear) => {
        if (!ear) return;
        ear.style.opacity = String(Math.min(1, glowPulse + 0.1));
        ear.style.background = isErr ? '#ff6b61' : themeHex;
      });

      // Hands pose (inside 224x248 unit: actor sits at (12, 50))
      if (!hideHandsRef.current && handLRef.current && handRRef.current) {
        let lxTarget = 18;
        let lyTarget = 184 + tySmooth * 0.5;
        let lrotTarget = -8;
        let rxTarget = 158;
        let ryTarget = 184 + tySmooth * 0.5;
        let rrotTarget = 8;

        if (activeMood === 'wave') {
          rxTarget = 166 + Math.sin(t * 9.5) * 9;
          ryTarget = 104 + Math.cos(t * 9.5) * 7;
          rrotTarget = -26 + Math.sin(t * 9.5) * 22;
          lxTarget = 18;
          lyTarget = 182;
        } else if (activeMood === 'talking') {
          lyTarget = 172 + Math.sin(t * 8) * 5;
          ryTarget = 172 + Math.cos(t * 8) * 5;
          lrotTarget = -12 + Math.sin(t * 8) * 8;
          rrotTarget = 12 - Math.cos(t * 8) * 8;
        } else if (activeMood === 'thinking') {
          rxTarget = 132;
          ryTarget = 164 + Math.sin(t * 3) * 2;
          rrotTarget = -18;
        } else if (activeMood === 'happy') {
          lyTarget = 160 + tySmooth * 0.7;
          ryTarget = 160 + tySmooth * 0.7;
          lrotTarget = -22;
          rrotTarget = 22;
        } else if (activeMood === 'error') {
          lxTarget = 24;
          rxTarget = 152;
          lyTarget = 188;
          ryTarget = 188;
          lrotTarget = 12;
          rrotTarget = -12;
        }

        lxSmooth = L(lxSmooth, lxTarget, 0.16);
        lySmooth = L(lySmooth, lyTarget, 0.16);
        lrotSmooth = L(lrotSmooth, lrotTarget, 0.16);
        rxSmooth = L(rxSmooth, rxTarget, 0.16);
        rySmooth = L(rySmooth, ryTarget, 0.16);
        rrotSmooth = L(rrotSmooth, rrotTarget, 0.16);

        handLRef.current.style.transform = `translate3d(${lxSmooth.toFixed(1)}px,${lySmooth.toFixed(1)}px,0) rotate(${lrotSmooth.toFixed(1)}deg)`;
        handRRef.current.style.transform = `translate3d(${rxSmooth.toFixed(1)}px,${rySmooth.toFixed(1)}px,0) rotate(${rrotSmooth.toFixed(1)}deg)`;
      }

      rafId = requestAnimationFrame(step);
    };

    rafId = requestAnimationFrame(step);
    return () => cancelAnimationFrame(rafId);
  }, []);

  const scale = SCALE_MAP[size];
  const boxWidth = Math.round(UNIT_W * scale);
  const boxHeight = Math.round(UNIT_H * scale);

  const handleClick = () => {
    if (interactive) {
      setLocalWaveUntil(Date.now() + 2200);
    }
    onClick?.();
  };

  return (
    <div
      className={cn(
        'pip-box',
        interactive &&
          'cursor-pointer transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] hover:scale-[1.06] active:scale-[0.95]',
        className
      )}
      style={{ width: boxWidth, height: boxHeight }}
      onClick={handleClick}
      role={interactive || onClick ? 'button' : 'img'}
      tabIndex={interactive || onClick ? 0 : undefined}
      onKeyDown={(e) => {
        if ((interactive || onClick) && (e.key === 'Enter' || e.key === ' ')) {
          e.preventDefault();
          handleClick();
        }
      }}
      aria-label={title || 'Pip, mascotte Nova AI'}
      title={title || (interactive ? 'Cliquer pour faire coucou à Pip' : undefined)}
    >
      <div
        className="pip-unit"
        style={{ transform: `scale(${scale})` }}
      >
        <div className="pip-actor" ref={actorRef}>
          <div className="pip-ear pip-ear-left">
            <i className="pip-ear-slot" />
            <b className="pip-ear-light" ref={earLRef} />
          </div>
          <div className="pip-ear pip-ear-right">
            <i className="pip-ear-slot" />
            <b className="pip-ear-light" ref={earRRef} />
          </div>
          <div className="pip-antenna" ref={antennaRef}>
            <div className="pip-stem" />
            <div className="pip-halo" ref={haloRef} />
            <div className="pip-ball" />
            <div className="pip-glow" ref={glowRef} />
          </div>
          <div className="pip-head">
            <div className="pip-spec" />
            <div className="pip-bezel" />
            <div className="pip-screen">
              <canvas
                className="pip-led-glow"
                ref={ledGlowRef}
                width={SCREEN.w * SCREEN.dpr}
                height={SCREEN.h * SCREEN.dpr}
              />
              <canvas
                className="pip-led"
                ref={ledRef}
                width={SCREEN.w * SCREEN.dpr}
                height={SCREEN.h * SCREEN.dpr}
              />
              <div className="pip-glass" />
              <div className="pip-arc" />
            </div>
          </div>
        </div>

        {!hideHands && (
          <>
            <div className="pip-hand" ref={handLRef}>
              <div className="pip-palm" />
              <div className="pip-finger" style={{ left: 16 }} />
              <div className="pip-finger" style={{ left: 24 }} />
              <div className="pip-finger" style={{ left: 32 }} />
            </div>
            <div className="pip-hand" ref={handRRef}>
              <div className="pip-palm" />
              <div className="pip-finger" style={{ left: 16 }} />
              <div className="pip-finger" style={{ left: 24 }} />
              <div className="pip-finger" style={{ left: 32 }} />
            </div>
          </>
        )}
      </div>
    </div>
  );
}
