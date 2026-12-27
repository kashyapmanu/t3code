import { cn } from "~/lib/utils";
import { observeVisibleAnimation } from "~/lib/visibleAnimation";
import { busyLight, type TracePattern } from "./TraceSignal.logic";

export const failedToolIconClassName = "text-tool-error-icon";

// `live` is each cell's phase in a cycle, in reading order; null leaves a quiet cell.
// `rest` marks the cells that stay lit once the work is done.
const patterns: Record<
  Exclude<TracePattern, "command"> | "busy",
  { live: ReadonlyArray<number | null>; rest: ReadonlyArray<0 | 1> }
> = {
  think: { live: [0, 1, 2, 7, null, 3, 6, 5, 4], rest: [1, 0, 1, 0, 1, 0, 1, 0, 1] },
  look: { live: [0, 3, 6, 0, 3, 6, 0, 3, 6], rest: [0, 1, 0, 0, 1, 0, 0, 1, 0] },
  work: { live: [6, 6, 6, 3, 3, 3, 0, 0, 0], rest: [0, 1, 0, 1, 1, 1, 0, 1, 0] },
  group: { live: [], rest: [1, 0, 0, 1, 1, 0, 1, 1, 1] },
  stop: { live: [], rest: [0, 0, 0, 1, 1, 1, 0, 0, 0] },
  // A check mark.
  done: { live: [], rest: [0, 0, 1, 1, 0, 1, 0, 1, 0] },
  // A cross.
  fail: { live: [], rest: [1, 0, 1, 0, 1, 0, 1, 0, 1] },
  // A question mark.
  ask: { live: [], rest: [1, 1, 0, 0, 1, 1, 0, 1, 0] },
  goal: { live: [], rest: [0, 1, 0, 1, 0, 1, 0, 1, 0] },
  // One line splitting in two, and two joining.
  fork: { live: [], rest: [1, 0, 1, 0, 1, 0, 0, 1, 0] },
  merge: { live: [], rest: [0, 1, 0, 0, 1, 0, 1, 0, 1] },
  fresh: { live: [], rest: [1, 1, 1, 1, 0, 1, 1, 1, 1] },
  // An arrow head.
  move: { live: [], rest: [0, 1, 0, 0, 0, 1, 0, 1, 0] },
  link: { live: [], rest: [0, 0, 1, 0, 1, 0, 1, 0, 0] },
  // Its light comes from busyLight; this is how it stands without motion.
  busy: { live: [], rest: [0, 1, 0, 1, 1, 1, 0, 1, 0] },
  wait: { live: [5, 3, 5, 3, 0, 3, 5, 3, 5], rest: [0, 0, 0, 0, 1, 0, 0, 0, 0] },
};

const cells = Array.from({ length: 9 }, (_, i) => ({
  x: 2.25 + (i % 3) * 4.25,
  y: 2.25 + Math.floor(i / 3) * 4.25,
}));

// A finished row usually replaces its live row in the same commit, so the light is handed over.
let handoff: { pattern: string | undefined; at: number; levels: string[] } | null = null;

const LIVE_MS = 1440;
const LIVE_PHASE_MS = 160;
const LIVE_EASING = "cubic-bezier(0.45, 0, 0.55, 1)";
const LIVE_LIGHT: Keyframe[] = [
  { opacity: 0.18, easing: LIVE_EASING },
  { opacity: 1, offset: 0.18, easing: LIVE_EASING },
  { opacity: 0.34, offset: 0.52, easing: LIVE_EASING },
  { opacity: 0.18, offset: 0.76 },
  { opacity: 0.18 },
];

/**
 * Loops each cell's light in steps, to rest the GPU between them. It runs from script because CSS
 * can only step between two keyframes, not through the whole curve.
 */
function loopLight(
  svg: SVGSVGElement,
  light: (
    index: number,
  ) => { keyframes: Keyframe[] | PropertyIndexedKeyframes; delay?: number } | null,
  { duration, steps }: { duration: number; steps: number },
) {
  if (matchMedia("(prefers-reduced-motion: reduce), (forced-colors: active)").matches) return;
  const animations = Array.from(svg.children).flatMap((cell, index) => {
    const lit = light(index);
    if (lit === null) return [];
    const animation = cell.animate(lit.keyframes, {
      duration,
      delay: lit.delay ?? 0,
      iterations: Infinity,
      easing: `steps(${steps})`,
    });
    // Every grid shares one clock, so replacing one does not restart its light.
    animation.startTime = 0;
    return [animation];
  });
  const release = observeVisibleAnimation(svg, (running) => {
    for (const animation of animations) {
      if (running) animation.startTime = 0;
      else animation.pause();
    }
  });
  return () => {
    release?.();
    for (const animation of animations) animation.cancel();
  };
}

function playLive(svg: SVGSVGElement | null) {
  if (!svg) return;
  const pattern = svg.dataset.traceSignal as TracePattern;
  const phases = pattern === "command" ? [null, 0] : patterns[pattern].live;
  const stop = loopLight(
    svg,
    (index) => {
      const phase = phases[index] ?? null;
      return phase === null
        ? null
        : { keyframes: LIVE_LIGHT, delay: phase * LIVE_PHASE_MS - LIVE_MS };
    },
    // Two steps to a phase, so cells a phase apart change on the same frames.
    { duration: LIVE_MS, steps: (LIVE_MS / LIVE_PHASE_MS) * 2 },
  );
  return () => {
    handoff = {
      pattern,
      at: performance.now(),
      levels: Array.from(svg.children, (cell) => getComputedStyle(cell).opacity),
    };
    stop?.();
  };
}

function settle(svg: SVGSVGElement | null) {
  const from = handoff;
  if (!svg || !from || from.pattern !== svg.dataset.traceSignal) return;
  handoff = null;
  if (performance.now() - from.at > 100) return;
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  for (const [index, cell] of Array.from(svg.children).entries()) {
    const to = getComputedStyle(cell).opacity;
    cell.animate(
      { opacity: [from.levels[index] ?? to, to] },
      { duration: 320, easing: "cubic-bezier(0.22, 1, 0.36, 1)" },
    );
  }
}

let busy: ReturnType<typeof busyLight> | null = null;

/** Many moves in one long loop, so a long wait does not repeat the same one. */
function playBusy(svg: SVGSVGElement | null) {
  if (!svg) return;
  const { durationMs, levels } = (busy ??= busyLight());
  return loopLight(svg, (index) => ({ keyframes: { opacity: levels[index]! } }), {
    duration: durationMs,
    steps: levels[0]!.length - 1,
  });
}

/** The one mark for agent activity: light moves through it while live, then settles. */
export function TraceSignal({
  pattern,
  live = false,
  className,
}: {
  pattern: TracePattern | "busy";
  live?: boolean;
  className?: string | undefined;
}) {
  return (
    <svg
      key={live ? pattern : "rest"}
      ref={pattern === "busy" ? playBusy : live ? playLive : settle}
      aria-hidden="true"
      viewBox="0 0 16 16"
      className={cn(
        "block size-4 shrink-0",
        live ? "text-foreground" : "text-muted-foreground",
        className,
      )}
      data-trace-signal={pattern}
      data-trace-live={live || undefined}
      fill="currentColor"
    >
      {pattern === "command" ? (
        <>
          <path opacity="0.85" d="M2 3h2v2H2zM4 5h2v2H4zM6 7h2v2H6zM4 9h2v2H4zM2 11h2v2H2z" />
          <rect x="9" y="11" width="5" height="2" opacity="0.85" />
        </>
      ) : (
        cells.map(({ x, y }, index) => {
          const { live: phases, rest } = patterns[pattern];
          const phase = phases[index] ?? null;
          return (
            <rect
              key={`${x}-${y}`}
              x={x}
              y={y}
              width="3"
              height="3"
              rx="0.8"
              opacity={(live && pattern !== "busy" ? phase === 0 : rest[index]) ? 0.9 : 0.2}
            />
          );
        })
      )}
    </svg>
  );
}
