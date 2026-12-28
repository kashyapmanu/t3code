import { readableImage } from "~/lib/readableImage";

export type PreviewMarkup =
  | { kind: "frame"; file: File; location: string | undefined; timeSeconds: number | undefined }
  | { kind: "overlay"; width: number; height: number; location: string };

export async function capturePreviewMarkup(
  panel: HTMLElement,
  name: string,
): Promise<PreviewMarkup | null> {
  const bounds = panel.getBoundingClientRect();
  const candidates = Array.from(
    panel.querySelectorAll<
      HTMLCanvasElement | HTMLImageElement | HTMLVideoElement | HTMLIFrameElement
    >("canvas, img, video, iframe"),
  );
  let visibleArea = 0;
  let source: (typeof candidates)[number] | undefined;
  for (const node of candidates) {
    if (node.closest("[inert]") || !node.checkVisibility()) continue;
    const rect = node.getBoundingClientRect();
    const area =
      Math.max(0, Math.min(rect.right, bounds.right) - Math.max(rect.left, bounds.left)) *
      Math.max(0, Math.min(rect.bottom, bounds.bottom) - Math.max(rect.top, bounds.top));
    if (area > visibleArea) {
      source = node;
      visibleArea = area;
    }
  }
  if (!source || source instanceof HTMLIFrameElement) {
    const scroll =
      source?.dataset.scrollY === undefined
        ? ""
        : `, scroll ${source.dataset.scrollX}, ${source.dataset.scrollY}`;
    return {
      kind: "overlay",
      width: Math.round(bounds.width),
      height: Math.round(bounds.height),
      location: `Transparent markup over the file viewport${scroll}. The underlying document is not embedded`,
    };
  }
  const video = source instanceof HTMLVideoElement ? source : null;
  video?.pause();
  const timeSeconds = video?.currentTime;
  const location =
    source instanceof HTMLCanvasElement
      ? (source.getAttribute("aria-label") ?? undefined)
      : undefined;
  const pixels = source instanceof HTMLImageElement ? await readableImage(source) : source;
  if (!pixels) return null;
  const canvas = panel.ownerDocument.createElement("canvas");
  canvas.width =
    pixels instanceof HTMLImageElement ? pixels.naturalWidth : (video?.videoWidth ?? pixels.width);
  canvas.height =
    pixels instanceof HTMLImageElement
      ? pixels.naturalHeight
      : (video?.videoHeight ?? pixels.height);
  const context = canvas.getContext("2d");
  if (!context || !canvas.width || !canvas.height) return null;
  context.drawImage(pixels, 0, 0);
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve));
  if (!blob) return null;
  const suffix = timeSeconds === undefined ? location : `${timeSeconds.toFixed(3)}s`;
  const base = name.split(/[\\/]/).pop() || "preview";
  return {
    kind: "frame",
    timeSeconds,
    location,
    file: new File([blob], `${base}${suffix ? "-" + suffix : ""}.png`, { type: "image/png" }),
  };
}
