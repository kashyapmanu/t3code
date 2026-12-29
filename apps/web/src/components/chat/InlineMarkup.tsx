import { useState } from "react";
import { createPortal } from "react-dom";
import { readableImage } from "~/lib/readableImage";
import { ImageAnnotationOverlay } from "./ImageAnnotationOverlay";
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

export function InlineMarkup({
  host,
  size,
  file,
  name,
  comment,
  destination,
  close,
  location,
  pageRange,
}: {
  host: HTMLElement;
  size: { width: number; height: number };
  file: () => Promise<File>;
  name: string;
  comment: boolean;
  destination: MediaAnnotationDestination;
  close: () => void;
  location?: string | undefined;
  pageRange?: (() => { top: number; height: number }) | undefined;
}) {
  const [toolbar, setToolbar] = useState<HTMLDivElement | null>(null);
  return (
    <>
      <div
        ref={setToolbar}
        className="flex min-h-10 shrink-0 items-center justify-center border-b border-border/60 bg-background px-1"
      />
      {toolbar &&
        createPortal(
          <ZoomableImageNaturalSize value={size}>
            <ImageAnnotationOverlay
              inPanel
              toolbarHost={toolbar}
              destination={destination}
              target={{ file, name, pageRange, mimeType: "image/png" }}
              sourceName={name}
              location={location}
              startInComment={comment}
              onStatusChange={() => {}}
              onSaved={close}
              onExit={close}
              onCommentSaved={close}
            />
          </ZoomableImageNaturalSize>,
          host,
        )}
    </>
  );
}
