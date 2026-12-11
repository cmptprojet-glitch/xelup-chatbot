import { AnimatePresence, motion } from 'motion/react';
import { useCallback, useEffect, useId, useState } from 'react';
import { PipMascot, type PipMood } from './PipMascot';

export interface PipFlightItem {
  id: number;
  fromX: number;
  fromY: number;
  toX: number;
  toY: number;
  mood: PipMood;
  label?: string;
}

const FLIGHT_DURATION_MS = 640;

export function usePipFlight() {
  const [flights, setFlights] = useState<PipFlightItem[]>([]);

  const launchFlight = useCallback(
    (
      fromElOrRect: HTMLElement | DOMRect | null | undefined,
      toElOrRect: HTMLElement | DOMRect | null | undefined,
      options?: { mood?: PipMood; label?: string }
    ) => {
      if (typeof window === 'undefined') return;
      const toRect =
        toElOrRect instanceof DOMRect
          ? toElOrRect
          : toElOrRect?.getBoundingClientRect();
      if (!toRect) return;

      const fromRect =
        fromElOrRect instanceof DOMRect
          ? fromElOrRect
          : fromElOrRect?.getBoundingClientRect();

      const fromX = fromRect
        ? fromRect.left + fromRect.width / 2
        : Math.max(48, toRect.left - 140);
      const fromY = fromRect
        ? fromRect.top + fromRect.height / 2
        : Math.max(48, toRect.top - 90);

      const toX = toRect.left + toRect.width / 2;
      const toY = toRect.top + toRect.height / 2;

      const id = Date.now() + Math.floor(Math.random() * 1000);
      setFlights((prev) => [
        ...prev.slice(-2),
        {
          id,
          fromX,
          fromY,
          toX,
          toY,
          mood: options?.mood ?? 'happy',
          label: options?.label,
        },
      ]);

      window.setTimeout(() => {
        setFlights((prev) => prev.filter((f) => f.id !== id));
      }, FLIGHT_DURATION_MS + 220);
    },
    []
  );

  return { flights, launchFlight };
}

function SinglePipFlight({
  flight,
  accentColor,
}: {
  flight: PipFlightItem;
  accentColor: string;
}) {
  const rawId = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const gradId = `pip-trail-${rawId}`;
  const glowId = `pip-glow-${rawId}`;

  const dx = flight.toX - flight.fromX;
  const dy = flight.toY - flight.fromY;
  const dist = Math.hypot(dx, dy);
  const arcLift = Math.min(110, Math.max(36, dist * 0.24));
  const midX = (flight.fromX + flight.toX) / 2;
  const midY = Math.min(flight.fromY, flight.toY) - arcLift;
  const pathD = `M ${flight.fromX} ${flight.fromY} Q ${midX} ${midY} ${flight.toX} ${flight.toY}`;
  const tiltDeg = Math.max(-18, Math.min(18, dx * 0.045));

  // Sample points along the quadratic Bezier for the glowing trail orbs
  const trailDots = [0.16, 0.3, 0.44, 0.58, 0.72, 0.85].map((t, idx) => {
    const inv = 1 - t;
    const x = inv * inv * flight.fromX + 2 * inv * t * midX + t * t * flight.toX;
    const y = inv * inv * flight.fromY + 2 * inv * t * midY + t * t * flight.toY;
    return { t, x, y, idx };
  });

  useEffect(() => {
    // No-op hook kept for clean mount timing
  }, []);

  return (
    <div className="pointer-events-none fixed inset-0 z-[70] overflow-hidden">
      {/* Fluid glowing Bezier ribbon trail */}
      <svg className="absolute inset-0 h-full w-full overflow-visible" aria-hidden="true">
        <defs>
          <linearGradient
            id={gradId}
            gradientUnits="userSpaceOnUse"
            x1={flight.fromX}
            y1={flight.fromY}
            x2={flight.toX}
            y2={flight.toY}
          >
            <stop offset="0%" stopColor={accentColor} stopOpacity="0" />
            <stop offset="45%" stopColor={accentColor} stopOpacity="0.6" />
            <stop offset="100%" stopColor="#ffffff" stopOpacity="0.92" />
          </linearGradient>
          <filter id={glowId} x="-30%" y="-30%" width="160%" height="160%">
            <feGaussianBlur stdDeviation="4.5" result="blur" />
            <feMerge>
              <feMergeNode in="blur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
        </defs>

        {/* Soft blurred glow trail */}
        <motion.path
          d={pathD}
          fill="none"
          stroke={accentColor}
          strokeWidth={10}
          strokeLinecap="round"
          style={{ opacity: 0.25 }}
          filter={`url(#${glowId})`}
          initial={{ pathLength: 0, pathOffset: 0, opacity: 0.35 }}
          animate={{
            pathLength: [0, 0.55, 0],
            pathOffset: [0, 0.45, 1],
            opacity: [0.35, 0.28, 0],
          }}
          transition={{ duration: FLIGHT_DURATION_MS / 1000, ease: [0.22, 1, 0.36, 1] }}
        />

        {/* Crisp luminous ribbon trail */}
        <motion.path
          d={pathD}
          fill="none"
          stroke={`url(#${gradId})`}
          strokeWidth={4}
          strokeLinecap="round"
          initial={{ pathLength: 0, pathOffset: 0, opacity: 0.9 }}
          animate={{
            pathLength: [0, 0.48, 0],
            pathOffset: [0, 0.52, 1],
            opacity: [0.95, 0.85, 0],
          }}
          transition={{ duration: FLIGHT_DURATION_MS / 1000, ease: [0.22, 1, 0.36, 1] }}
        />
      </svg>

      {/* Fading luminous trail droplets */}
      {trailDots.map((dot) => (
        <motion.span
          key={dot.idx}
          aria-hidden="true"
          className="absolute rounded-full"
          style={{
            left: dot.x - 5,
            top: dot.y - 5,
            width: 8 + dot.idx * 0.9,
            height: 8 + dot.idx * 0.9,
            background: accentColor,
            boxShadow: `0 0 12px ${accentColor}`,
          }}
          initial={{ opacity: 0, scale: 0.3 }}
          animate={{ opacity: [0, 0.72, 0], scale: [0.4, 1.15, 0.15] }}
          transition={{
            duration: 0.38,
            delay: dot.t * (FLIGHT_DURATION_MS / 1000) * 0.65,
            ease: 'easeOut',
          }}
        />
      ))}

      {/* Flying Pip following the arc and landing on the destination */}
      <motion.div
        className="absolute"
        style={{ left: -24, top: -26 }}
        initial={{
          x: flight.fromX,
          y: flight.fromY,
          scale: 0.92,
          rotate: 0,
          opacity: 0.95,
        }}
        animate={{
          x: [flight.fromX, midX, flight.toX],
          y: [flight.fromY, midY, flight.toY],
          scale: [0.92, 1.18, 1],
          rotate: [0, tiltDeg, 0],
          opacity: [1, 1, 1],
        }}
        transition={{
          duration: FLIGHT_DURATION_MS / 1000,
          ease: [0.22, 1, 0.36, 1],
        }}
      >
        <div className="relative flex flex-col items-center">
          <div
            className="rounded-full p-1"
            style={{
              boxShadow: `0 0 22px ${accentColor}66`,
            }}
          >
            <PipMascot
              size="xs"
              mood={flight.mood}
              accentColor={accentColor}
              interactive={false}
              hideHands
            />
          </div>
          {flight.label && (
            <span className="mt-1 rounded-full border border-[var(--border)] bg-[var(--card)]/95 px-2 py-0.5 text-[10px] font-semibold text-[var(--foreground)] shadow-sm whitespace-nowrap">
              {flight.label}
            </span>
          )}
        </div>
      </motion.div>
    </div>
  );
}

export function PipFlightOverlay({
  flights,
  accentColor = '#1d7347',
}: {
  flights: PipFlightItem[];
  accentColor?: string;
}) {
  return (
    <AnimatePresence>
      {flights.map((flight) => (
        <SinglePipFlight
          key={flight.id}
          flight={flight}
          accentColor={accentColor}
        />
      ))}
    </AnimatePresence>
  );
}
