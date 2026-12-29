import { useState } from "react";
import { createPortal, flushSync } from "react-dom";
import { isHTMLElementOfAnyWindow } from "~/lib/ownerWindow";
import { readableImage } from "~/lib/readableImage";
import { AnnotationSurface } from "../annotation/AnnotationSurface";
import type { GuestPage } from "../annotation/guestPage";
import { SURFACE_SUBHEADER_CLASS } from "../surfaceSubheader";
import { ZoomableImageNaturalSize } from "./ZoomableImage";
import type { MediaAnnotationDestination } from "./MediaAnnotationContext";

export async function imageMarkupFile(image: HTMLImageElement) {
  const pixels = await readableImage(image);
  if (!pixels) throw new Error("Cannot read preview");
  const canvas = image.ownerDocument.createElement("canvas");
  canvas.width = pixels.naturalWidth;
  canvas.height = pixels.naturalHeight;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Cannot draw preview");
  context.drawImage(pixels, 0, 0);
  return canvasFile(canvas);
}
export async function canvasFile(canvas: HTMLCanvasElement) {
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve));
  if (!blob) throw new Error("Cannot encode preview");
  return new File([blob], "preview.png", { type: "image/png" });
}

/** Annotates what `host` shows, with the tools in place of the panel's own header row. */
export function InlineMarkup({
  host,
  page,
  size,
  file,
  name,
  comment,
  destination,
  close,
  location,
  marksOnly = false,
}: {
  host: HTMLElement;
  page?: GuestPage | undefined;
  size: { width: number; height: number };
  file: () => Promise<File>;
  name: string;
  comment: boolean;
  destination: MediaAnnotationDestination;
  close: () => void;
  location?: string | undefined;
  marksOnly?: boolean;
}) {
  const [toolbar, setToolbar] = useState<HTMLDivElement | null>(null);
  const [opener] = useState(() => host.ownerDocument.activeElement);
  return (
    <>
      <div ref={setToolbar} className={SURFACE_SUBHEADER_CLASS} data-surface-subheader />
      {toolbar &&
        createPortal(
          <ZoomableImageNaturalSize value={size}>
            <AnnotationSurface
              inPanel
              page={page}
              toolbarHost={toolbar}
              destination={destination}
              target={{ file, name, mimeType: "image/png", marksOnly }}
              sourceName={name}
              location={location}
              startInComment={comment}
              onExit={() => {
                // The header row with the opener is back once this has rendered.
                flushSync(close);
                if (isHTMLElementOfAnyWindow(opener)) opener.focus({ preventScroll: true });
              }}
              onAdded={close}
            />
          </ZoomableImageNaturalSize>,
          host,
        )}
    </>
  );
}
