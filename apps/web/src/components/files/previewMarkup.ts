import { readableImage } from "~/lib/readableImage";
import { canvasFile } from "../chat/InlineMarkup";

export interface PanelMarkup {
  readonly size: { readonly width: number; readonly height: number };
  readonly file: () => Promise<File>;
  /** What the panel showed: a page, a moment, or a scroll position. */
  readonly location: string | undefined;
  /** The document draws in a frame of its own, so only the marks and their place can be sent. */
  readonly marksOnly: boolean;
}

type Source = HTMLCanvasElement | HTMLImageElement | HTMLVideoElement;

/** The part of an element that its scrolling ancestors leave visible inside the panel. */
function visibleBox(node: Element, panel: HTMLElement) {
  const box = node.getBoundingClientRect();
  let { left, top, right, bottom } = box;
  for (let at = node.parentElement; at; at = at === panel ? null : at.parentElement) {
    if (at !== panel && getComputedStyle(at).overflow === "visible") continue;
    const clip = at.getBoundingClientRect();
    left = Math.max(left, clip.left);
    top = Math.max(top, clip.top);
    right = Math.min(right, clip.right);
    bottom = Math.min(bottom, clip.bottom);
  }
  return right > left && bottom > top ? { box, left, top, right, bottom } : null;
}

/** Freezes what a file panel shows, so it can be annotated where it is. */
export function panelMarkup(panel: HTMLElement): PanelMarkup {
  const bounds = panel.getBoundingClientRect();
  const size = { width: Math.round(bounds.width), height: Math.round(bounds.height) };
  const shown = Array.from(
    panel.querySelectorAll<Source | HTMLIFrameElement>("canvas, img, video, iframe"),
  ).flatMap((node) => {
    // Hidden documents the panel keeps mounted sit under the shown one, inside an inert wrapper.
    const hidden = node.closest("[inert]");
    if ((hidden && panel.contains(hidden)) || !node.checkVisibility()) return [];
    const visible = visibleBox(node, panel);
    return visible ? [{ node, visible }] : [];
  });
  const frame = shown.find(({ node }) => node instanceof HTMLIFrameElement)?.node;
  const sources = shown.filter(
    (entry): entry is typeof entry & { node: Source } => !(entry.node instanceof HTMLIFrameElement),
  );
  const marksOnly = frame !== undefined || sources.length === 0;
  const canvas = panel.ownerDocument.createElement("canvas");
  const ratio = marksOnly ? 1 : Math.min(2, 4096 / Math.max(size.width, size.height, 1));
  canvas.width = Math.max(1, Math.round(size.width * ratio));
  canvas.height = Math.max(1, Math.round(size.height * ratio));
  const context = canvas.getContext("2d");
  const labels: string[] = [];
  const pending: Promise<void>[] = [];
  if (context && !marksOnly) {
    context.scale(ratio, ratio);
    context.fillStyle = "#f4f4f5";
    context.fillRect(0, 0, size.width, size.height);
    for (const { node, visible } of sources) {
      const paint = (pixels: Source | null) => {
        if (!pixels) return;
        const { box, left, top, right, bottom } = visible;
        context.save();
        context.beginPath();
        context.rect(left - bounds.left, top - bounds.top, right - left, bottom - top);
        context.clip();
        let { width, height } = box;
        if (pixels instanceof HTMLVideoElement && pixels.videoWidth) {
          // A video keeps its shape inside its element, with bars around it.
          const fit = Math.min(width / pixels.videoWidth, height / pixels.videoHeight);
          width = pixels.videoWidth * fit;
          height = pixels.videoHeight * fit;
        }
        context.drawImage(
          pixels,
          box.left - bounds.left + (box.width - width) / 2,
          box.top - bounds.top + (box.height - height) / 2,
          width,
          height,
        );
        context.restore();
      };
      if (node instanceof HTMLImageElement) {
        pending.push(readableImage(node).then(paint));
        continue;
      }
      if (node instanceof HTMLVideoElement) {
        node.pause();
        labels.push(`${node.currentTime.toFixed(3)}s`);
      } else {
        const label = node.getAttribute("aria-label");
        if (label) labels.push(label);
      }
      // Painted now, since a video seeks and a page scrolls on.
      paint(node);
    }
  }
  if (marksOnly) {
    const scroll =
      frame?.dataset.scrollY === undefined
        ? ""
        : `, scroll ${frame.dataset.scrollX}, ${frame.dataset.scrollY}`;
    labels.push(
      `Transparent markup over the file viewport${scroll}. The underlying document is not embedded`,
    );
  }
  return {
    size,
    location: labels.join(", ") || undefined,
    marksOnly,
    file: async () => {
      await Promise.all(pending);
      return canvasFile(canvas);
    },
  };
}
