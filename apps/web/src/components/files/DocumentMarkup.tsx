import { useState } from "react";
import { useGT } from "gt-react";
import { ZoomableImageNaturalSize } from "../chat/ZoomableImage";
import { ImageAnnotationOverlay } from "../chat/ImageAnnotationOverlay";
import type { MediaAnnotationDestination } from "../chat/MediaAnnotationContext";
import type { PreviewMarkup } from "./previewMarkup";
import { dataUrlToFile } from "~/lib/imageCompression";

export function DocumentMarkup({
  view,
  sourceName,
  destination,
  close,
  startInComment,
}: {
  view: Extract<PreviewMarkup, { kind: "overlay" }>;
  sourceName: string;
  destination: MediaAnnotationDestination;
  close: () => void;
  startInComment: boolean;
}) {
  const gt = useGT();
  const [saving, setSaving] = useState(false);
  const { width, height, location } = view;
  const name = (sourceName.split(/[\\/]/).pop() || "document") + "-markup.png";
  return (
    <div
      className="absolute inset-0 z-50 overflow-hidden"
      onKeyDown={(event) => {
        if (event.key === "Escape" && !event.defaultPrevented && !saving) {
          event.preventDefault();
          event.stopPropagation();
          close();
        }
      }}
    >
      <ZoomableImageNaturalSize value={view}>
        <ImageAnnotationOverlay
          inPanel
          destination={destination}
          target={{
            name,
            mimeType: "image/png",
            file: async () => {
              const layer = document.createElement("canvas");
              layer.width = width;
              layer.height = height;
              return dataUrlToFile(layer.toDataURL(), name, "image/png");
            },
          }}
          sourceName={sourceName}
          location={location}
          startInComment={startInComment}
          onStatusChange={(status) => setSaving(status.saving)}
          onSaved={close}
          onExit={close}
          onCommentSaved={close}
        />
      </ZoomableImageNaturalSize>
      <div className="pointer-events-none absolute bottom-2 left-1/2 z-10 -translate-x-1/2 rounded-md bg-popover px-2 py-1 text-center text-xs text-popover-foreground shadow-sm">{gt`Only your marks and their position will be attached.`}</div>
    </div>
  );
}
