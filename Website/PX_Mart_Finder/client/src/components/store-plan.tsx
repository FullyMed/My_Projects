import { useLanguage } from "@/lib/i18n";
import {
  AISLE_NUMBERS,
  AISLE_SHAPES,
  CHECKOUTS,
  ENTRANCE,
  PLAN_H,
  PLAN_W,
  routePath,
  type AisleInfo,
} from "@/lib/store-layout";
import { zoneStyle } from "@/lib/zones";
import { cn } from "@/lib/utils";
import { motion, useReducedMotion } from "framer-motion";
import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";

type Chevron = { x: number; y: number; angle: number };

type Props = {
  /** The aisles the branch has data for; every other aisle is drawn grey and unnamed. */
  aisles: AisleInfo[];
  /** The aisle to light up and draw the route to. */
  target?: string | null;
  /** Zoom the view in on the target aisle. */
  zoomed?: boolean;
  /** Pointer shortcut; the page also lists the aisles as real buttons for keyboard use. */
  onPick?: (aisle: string) => void;
  /** The accessible description of the whole plan. */
  label: string;
  className?: string;
};

const MAX_ZOOM = 1.4;
const CAMERA_PAD = 24;
const CHEVRON_STEP = 14;
const EASE_IN_OUT: [number, number, number, number] = [0.77, 0, 0.175, 1];

function cameraFor(aisle: string | null | undefined) {
  const shape = aisle ? AISLE_SHAPES[aisle] : undefined;
  if (!shape) return "translate(0px, 0px) scale(1)";
  // Frame the whole walk: the entrance (and its label), the spot you stand and the aisle itself,
  // so the line visibly runs from the door to the aisle. Never zoom past the walls.
  const left = Math.min(ENTRANCE.x - 10, shape.block.x, shape.stand.x) - CAMERA_PAD;
  const right = Math.max(ENTRANCE.x + 70, shape.block.x + shape.block.w, shape.stand.x) + CAMERA_PAD;
  const top = Math.min(shape.block.y, shape.stand.y) - CAMERA_PAD;
  const bottom = PLAN_H;
  const zoom = Math.max(1, Math.min(MAX_ZOOM, PLAN_W / (right - left), PLAN_H / (bottom - top)));
  const cx = (left + right) / 2;
  const cy = (top + bottom) / 2;
  const tx = Math.min(0, Math.max(PLAN_W - PLAN_W * zoom, PLAN_W / 2 - cx * zoom));
  const ty = Math.min(0, Math.max(PLAN_H - PLAN_H * zoom, PLAN_H / 2 - cy * zoom));
  return `translate(${tx.toFixed(1)}px, ${ty.toFixed(1)}px) scale(${zoom.toFixed(3)})`;
}

export function StorePlan({ aisles, target, zoomed = false, onPick, label, className }: Props) {
  const { t } = useLanguage();
  const reduceMotion = useReducedMotion();
  const hatchId = useId();
  const byNumber = new Map(aisles.map((a) => [a.aisle, a]));
  const targetInfo = target ? byNumber.get(target) : undefined;
  const route = targetInfo ? routePath(targetInfo.aisle) : null;
  const end = targetInfo ? AISLE_SHAPES[targetInfo.aisle].stand : null;

  // The camera starts on the whole store and glides to the aisle after the first paint, so you
  // see where in the store you're being taken. A plain CSS transition keeps it off the main thread.
  const [armed, setArmed] = useState(false);
  useEffect(() => {
    const frame = requestAnimationFrame(() => setArmed(true));
    return () => cancelAnimationFrame(frame);
  }, []);
  // Chevrons along the route, pointing the way. Measured from the drawn path once it exists.
  const routeRef = useRef<SVGPathElement>(null);
  const [chevrons, setChevrons] = useState<Chevron[]>([]);
  useLayoutEffect(() => {
    const path = routeRef.current;
    if (!path || !route) {
      setChevrons([]);
      return;
    }
    const total = path.getTotalLength();
    const marks: Chevron[] = [];
    for (let at = CHEVRON_STEP; at < total - CHEVRON_STEP / 2; at += CHEVRON_STEP) {
      const p = path.getPointAtLength(at);
      const q = path.getPointAtLength(Math.min(total, at + 0.5));
      marks.push({ x: p.x, y: p.y, angle: (Math.atan2(q.y - p.y, q.x - p.x) * 180) / Math.PI });
    }
    setChevrons(marks);
  }, [route]);

  const camera = armed && zoomed && targetInfo ? cameraFor(targetInfo.aisle) : cameraFor(null);

  return (
    <svg
      viewBox={`0 0 ${PLAN_W} ${PLAN_H}`}
      role="img"
      aria-label={label}
      className={cn("block w-full h-auto select-none", className)}
      style={zoneStyle(targetInfo?.zone)}
    >
      <defs>
        <pattern id={hatchId} width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
          <rect width="6" height="6" fill="hsl(var(--muted))" />
          <line x1="0" y1="0" x2="0" y2="6" stroke="hsl(var(--border))" strokeWidth="2" />
        </pattern>
      </defs>

      {/* Frame: clips the zoomed view to the plan. */}
      <rect x="0" y="0" width={PLAN_W} height={PLAN_H} rx="14" fill="hsl(var(--card))" />

      <g
        style={{
          transform: camera,
          transformOrigin: "0 0",
          transformBox: "view-box",
          transition: reduceMotion ? undefined : "transform 800ms cubic-bezier(0.77, 0, 0.175, 1) 150ms",
        }}
      >
        {/* Walls, with the entrance gap at the bottom left. */}
        <path
          d={`M 96 ${PLAN_H - 10} H ${PLAN_W - 10} V 10 H 10 V ${PLAN_H - 10} H 24`}
          fill="none"
          stroke="hsl(var(--foreground))"
          strokeWidth="3"
          strokeLinejoin="round"
          strokeLinecap="round"
        />

        {/* Checkouts */}
        {CHECKOUTS.map((c, i) => (
          <rect key={i} x={c.x} y={c.y} width={c.w} height={c.h} rx="3" fill="hsl(var(--muted))" stroke="hsl(var(--border))" strokeWidth="1.5" />
        ))}
        <text x={265} y={442} textAnchor="middle" className="fill-muted-foreground" fontSize="11" fontWeight="600">
          {t("checkout")}
        </text>

        {/* Aisles */}
        {AISLE_NUMBERS.map((n) => {
          const shape = AISLE_SHAPES[n];
          const info = byNumber.get(n);
          const isTarget = info && info.aisle === target;
          const { x, y, w, h } = shape.block;
          const vertical = h > w;
          const discX = x + w / 2;
          const discY = vertical ? y + 14 : y + h / 2;
          return (
            <g
              key={n}
              style={zoneStyle(info?.zone)}
              className={cn(info && onPick && "cursor-pointer")}
              onClick={info && onPick ? () => onPick(n) : undefined}
            >
              <rect
                x={x}
                y={y}
                width={w}
                height={h}
                rx="4"
                fill={info ? (isTarget ? "var(--zone)" : "color-mix(in oklab, var(--zone) 30%, hsl(var(--card)))") : `url(#${hatchId})`}
                stroke={info ? (isTarget ? "hsl(var(--foreground))" : "var(--zone)") : "hsl(var(--border))"}
                strokeWidth={isTarget ? 2.5 : 1.5}
              />
              <circle
                cx={discX}
                cy={discY}
                r="9.5"
                fill="hsl(var(--card))"
                stroke={info ? "hsl(var(--foreground))" : "hsl(var(--border))"}
                strokeWidth="1.5"
              />
              <text
                x={discX}
                y={discY + 3.8}
                textAnchor="middle"
                fontSize="11"
                fontWeight="800"
                className={info ? "fill-foreground" : "fill-muted-foreground"}
              >
                {n}
              </text>
            </g>
          );
        })}

        {/* The route: the one chevron-marked line on the site. */}
        {route && (
          <g key={target} style={zoneStyle(targetInfo?.zone)}>
            <motion.path
              d={route}
              fill="none"
              stroke="hsl(var(--foreground))"
              strokeWidth="9"
              strokeLinecap="round"
              strokeLinejoin="round"
              initial={reduceMotion ? false : { pathLength: 0 }}
              animate={{ pathLength: 1 }}
              transition={{ duration: 0.7, ease: EASE_IN_OUT, delay: 0.1 }}
            />
            <motion.path
              d={route}
              fill="none"
              stroke="var(--zone)"
              strokeWidth="5.5"
              strokeLinecap="round"
              strokeLinejoin="round"
              initial={reduceMotion ? false : { pathLength: 0 }}
              animate={{ pathLength: 1 }}
              transition={{ duration: 0.7, ease: EASE_IN_OUT, delay: 0.1 }}
            />
            <path ref={routeRef} d={route} fill="none" stroke="none" />
            <motion.g
              initial={reduceMotion ? false : { opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ duration: 0.2, delay: 0.8 }}
            >
              {chevrons.map((c, i) => (
                <path
                  key={i}
                  d="M -2.4 -2.4 L 0.8 0 L -2.4 2.4"
                  transform={`translate(${c.x.toFixed(1)} ${c.y.toFixed(1)}) rotate(${c.angle.toFixed(0)})`}
                  fill="none"
                  stroke="hsl(var(--card))"
                  strokeWidth="1.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  className="route-chevron"
                  style={{ animationDelay: `${(i % 6) * 0.12}s` }}
                />
              ))}
            </motion.g>
            {end && (
              <motion.g
                initial={reduceMotion ? false : { opacity: 0, scale: 0.6 }}
                animate={{ opacity: 1, scale: 1 }}
                transition={{ duration: 0.25, ease: [0.23, 1, 0.32, 1], delay: 0.75 }}
                style={{ transformOrigin: `${end.x}px ${end.y}px` }}
              >
                <circle cx={end.x} cy={end.y} r="8" fill="var(--zone)" stroke="hsl(var(--foreground))" strokeWidth="2.5" />
                <circle cx={end.x} cy={end.y} r="2.6" fill="hsl(var(--foreground))" />
              </motion.g>
            )}
          </g>
        )}

        {/* Entrance */}
        <g>
          <path
            d={`M ${ENTRANCE.x} ${PLAN_H - 2} V ${ENTRANCE.y - 22} M ${ENTRANCE.x - 6} ${ENTRANCE.y - 15} L ${ENTRANCE.x} ${ENTRANCE.y - 22} L ${ENTRANCE.x + 6} ${ENTRANCE.y - 15}`}
            fill="none"
            stroke="hsl(var(--foreground))"
            strokeWidth="2.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <text x={ENTRANCE.x + 12} y={PLAN_H - 18} fontSize="12" fontWeight="800" className="fill-foreground">
            {t("entrance")}
          </text>
        </g>
      </g>
    </svg>
  );
}
