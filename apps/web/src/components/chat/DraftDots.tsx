import { useEffect, useRef, useState } from "react";

import { useComposerDraftStore, type DraftId } from "~/composerDraftStore";
import { useMediaQuery } from "~/hooks/useMediaQuery";
import { observeResize } from "~/lib/observeResize";
import { cn } from "~/lib/utils";

const GRID_PX = 14;
const FRAME_MS = 50;
/** Dots of one brightness share a single fill, so a frame costs this many however big the window. */
const LEVELS = 12;
const CLEAR_SELECTOR = "[data-draft-greeting], [data-slot='composer-shell']";
const CLEAR_MARGIN_PX = 6;
const CLEAR_FADE_PX = 54;
const EDGE_FADE_PX = 46;

const clamp = (value: number) => Math.min(1, Math.max(0, value));

/** Soft slanted bands that slide toward the right. */
function bandAt(x: number, y: number, seconds: number) {
  const wave =
    0.5 +
    0.5 *
      Math.sin(
        (x * 0.9 + y * 0.42) / 95 - seconds * 0.62 + 0.7 * Math.sin(y / 130 + seconds * 0.17),
      );
  return wave ** 3;
}

function drawDots(canvas: HTMLCanvasElement, seconds: number) {
  const context = canvas.getContext("2d");
  const pane = canvas.closest("[data-chat-canvas]");
  if (!context || !pane) return;
  const width = canvas.clientWidth;
  const height = canvas.clientHeight;
  const ratio = Math.min(2, window.devicePixelRatio || 1);
  const pixelWidth = Math.round(width * ratio);
  const pixelHeight = Math.round(height * ratio);
  if (canvas.width !== pixelWidth || canvas.height !== pixelHeight) {
    canvas.width = pixelWidth;
    canvas.height = pixelHeight;
  }

  const origin = canvas.getBoundingClientRect();
  const clear = Array.from(pane.querySelectorAll(CLEAR_SELECTOR), (element) => {
    const rect = element.getBoundingClientRect();
    return {
      left: rect.left - origin.left,
      right: rect.right - origin.left,
      top: rect.top - origin.top,
      bottom: rect.bottom - origin.top,
      // Dots run up to the card's edge, but keep their distance from the words.
      fade: element.matches("[data-draft-greeting]") ? CLEAR_FADE_PX : 1,
    };
  });

  const levels = Array.from({ length: LEVELS }, () => new Path2D());
  for (let y = (height % GRID_PX) / 2 + GRID_PX / 2; y < height; y += GRID_PX) {
    for (let x = (width % GRID_PX) / 2 + GRID_PX / 2; x < width; x += GRID_PX) {
      let strength = clamp(Math.min(x, width - x, y, height - y) / EDGE_FADE_PX);
      for (const area of clear) {
        const distance = Math.hypot(
          Math.max(area.left - x, 0, x - area.right),
          Math.max(area.top - y, 0, y - area.bottom),
        );
        strength *= clamp((distance - CLEAR_MARGIN_PX) / area.fade);
      }
      const level = Math.round((0.2 + 0.8 * bandAt(x, y, seconds)) * strength * LEVELS) - 1;
      const path = levels[level];
      if (!path) continue;
      const radius = 0.6 + (0.6 * level) / LEVELS;
      path.moveTo(x + radius, y);
      path.arc(x, y, radius, 0, Math.PI * 2);
    }
  }

  context.setTransform(ratio, 0, 0, ratio, 0, 0);
  context.clearRect(0, 0, width, height);
  context.fillStyle = getComputedStyle(canvas).color;
  levels.forEach((path, level) => {
    context.globalAlpha = (0.43 * (level + 1)) / LEVELS;
    context.fill(path);
  });
}

/**
 * The moving dots behind a new thread. They never stop while the thread is unsent, the one exception
 * to this app's rule against continuous animation, so a frame is small, comes 20 times a second and
 * is skipped while nobody can see it.
 */
export function DraftDots({ active, draftId }: { active: boolean; draftId: DraftId | null }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [mounted, setMounted] = useState(active);
  if (active && !mounted) setMounted(true);
  const reducedMotion = useMediaQuery("(prefers-reduced-motion: reduce)");
  const typing = useComposerDraftStore((store) =>
    draftId ? (store.getComposerDraft(draftId)?.prompt ?? "").trim().length > 0 : false,
  );

  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- paints a canvas on a timer, and again when its size or the theme changes
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!active || !canvas) return;
    let timer = 0;
    let frame = 0;
    const paint = () => {
      frame = 0;
      drawDots(canvas, performance.now() / 1000);
      if (!reducedMotion && !document.hidden) timer = window.setTimeout(schedule, FRAME_MS);
    };
    const schedule = () => {
      window.clearTimeout(timer);
      if (frame === 0) frame = requestAnimationFrame(paint);
    };
    schedule();
    const stopObserving = observeResize(canvas, schedule);
    const theme = new MutationObserver(schedule);
    theme.observe(document.documentElement, { attributes: true });
    document.addEventListener("visibilitychange", schedule);
    return () => {
      window.clearTimeout(timer);
      cancelAnimationFrame(frame);
      stopObserving();
      theme.disconnect();
      document.removeEventListener("visibilitychange", schedule);
    };
  }, [active, reducedMotion]);

  if (!mounted) return null;
  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      data-draft-dots=""
      onTransitionEnd={() => {
        if (!active) setMounted(false);
      }}
      className={cn(
        "pointer-events-none absolute inset-0 size-full text-foreground transition-opacity duration-500 starting:opacity-0 motion-reduce:transition-none",
        !active ? "opacity-0" : typing ? "opacity-55" : "opacity-100",
      )}
    />
  );
}
