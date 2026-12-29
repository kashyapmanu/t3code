import { canvasFile, imageMarkupFile } from "../chat/InlineMarkup";
import { pdfPages, type PdfPage } from "./pdfPage";

export interface PanelMarkup {
  readonly host: HTMLElement;
  readonly page?: PdfPage | undefined;
  /** A video, whose picture leaves bars around it inside `host`. */
  readonly over?: HTMLVideoElement | undefined;
  readonly size: { readonly width: number; readonly height: number };
  readonly file: () => Promise<File>;
  /** What the panel showed: a page, a moment, or a scroll position. */
  readonly location: string | undefined;
  /** The document draws in a frame of its own, so only the marks and their place can be sent. */
  readonly marksOnly: boolean;
}

const isShown = (node: Element, panel: HTMLElement) => {
  const hidden = node.closest("[inert]");
  return !(hidden && panel.contains(hidden)) && node.checkVisibility();
};

/** One frame of a video, at its own size. */
function videoMarkup(video: HTMLVideoElement, host: HTMLElement): PanelMarkup {
  video.pause();
  const canvas = video.ownerDocument.createElement("canvas");
  canvas.width = video.videoWidth;
  canvas.height = video.videoHeight;
  // Painted now, since a video seeks.
  canvas.getContext("2d")?.drawImage(video, 0, 0);
  return {
    host,
    over: video,
    size: { width: canvas.width, height: canvas.height },
    location: `${video.currentTime.toFixed(3)}s`,
    marksOnly: false,
    file: () => canvasFile(canvas),
  };
}

/** What a file panel shows, ready to annotate where it is; `null` while it is still loading. */
export function panelMarkup(panel: HTMLElement): PanelMarkup | null {
  const imageHost = panel.querySelector<HTMLElement>("[data-image-markup-host]");
  if (imageHost) {
    const image = imageHost.querySelector("img");
    if (!image?.naturalWidth) return null;
    return {
      host: imageHost,
      size: { width: image.naturalWidth, height: image.naturalHeight },
      file: () => imageMarkupFile(image),
      location: undefined,
      marksOnly: false,
    };
  }
  const viewer = Array.from(panel.querySelectorAll("[data-pdf-viewer]")).find((node) =>
    isShown(node, panel),
  );
  if (viewer) {
    const pdf = pdfPages.get(viewer);
    if (!pdf?.layout) return null;
    return {
      host: pdf.layout.host,
      page: pdf,
      size: pdf.layout.viewport,
      file: () => Promise.reject(new Error("A document paints its own pages")),
      location: undefined,
      marksOnly: false,
    };
  }
  const video = panel.querySelector("video");
  if (video) return video.videoWidth ? videoMarkup(video, video.parentElement ?? panel) : null;
  return marksOnly(panel);
}

/** Documents the app cannot photograph: the marks are sent with the place they were made. */
function marksOnly(panel: HTMLElement): PanelMarkup {
  const { width, height } = panel.getBoundingClientRect();
  const size = { width: Math.max(1, Math.round(width)), height: Math.max(1, Math.round(height)) };
  // Hidden documents the panel keeps mounted sit under the shown one, inside an inert wrapper.
  const frame = Array.from(panel.querySelectorAll("iframe")).find((node) => isShown(node, panel));
  const scroll =
    frame?.dataset.scrollY === undefined
      ? ""
      : `, scroll ${frame.dataset.scrollX}, ${frame.dataset.scrollY}`;
  return {
    host: panel,
    size,
    location: `Transparent markup over the file viewport${scroll}. The underlying document is not embedded`,
    marksOnly: true,
    file: () => {
      const canvas = panel.ownerDocument.createElement("canvas");
      canvas.width = size.width;
      canvas.height = size.height;
      return canvasFile(canvas);
    },
  };
}
