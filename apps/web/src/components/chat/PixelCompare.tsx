import { matchesKeybindingShortcut } from "@t3tools/shared/keybindings";
import { useGT } from "gt-react";
import {
  ArrowLeftRightIcon,
  FileImageIcon,
  MessageSquarePlusIcon,
  MoveHorizontalIcon,
  PinIcon,
  XIcon,
} from "lucide-react";
import { use, useEffect, useEffectEvent, useLayoutEffect, useRef, useState } from "react";
import { useOwnerWindow } from "~/lib/ownerWindow";
import { cn } from "~/lib/utils";
import { RegionComment } from "../files/RegionComment";
import { useRegionShortcut } from "../files/regionShortcut";
import { useMediaActions } from "../media/MediaActions";
import { Button } from "../ui/button";
import { useCloseOnBack } from "../ui/open-popups";
import { SharedTooltipTrigger } from "../ui/shared-tooltip";
import { Toggle, ToggleGroup } from "../ui/toggle-group";
import type { ExpandedImageItem } from "./ExpandedImagePreview";
import { ImageComparisonContext } from "./ImageComparisonContext";

type Source = ExpandedImageItem | File;
type Picture = { file: File; image: HTMLImageElement };
type Mode = "slider" | "difference" | "blink";

function usePicture(source: Source | undefined) {
  const item = source && "src" in source ? source : undefined;
  const file = source && "src" in source ? source.edit?.file : source;
  const src = item?.src ?? null;
  const { readAttachmentFile, canReadMedia } = useMediaActions(
    item?.actionsSource ?? { kind: "image", name: source?.name ?? "", src },
  );
  const read = useEffectEvent(() => file ?? readAttachmentFile());
  const [loaded, setLoaded] = useState<{
    key: File | string;
    picture: Picture | null;
  } | null>(null);
  const key = file ?? src;
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- Each selected image owns its decode and object URL until it is replaced or the viewer closes.
  useEffect(() => {
    if (!key || !canReadMedia) return;
    let disposed = false;
    let url: string | undefined;
    const image = new Image();
    const load = async () => {
      const bytes = await read();
      if (disposed) return;
      url = URL.createObjectURL(bytes);
      image.src = url;
      await image.decode();
      if (!disposed) setLoaded({ key, picture: { file: bytes, image } });
    };
    void load().catch(() => {
      if (!disposed) setLoaded({ key, picture: null });
    });
    return () => {
      disposed = true;
      image.removeAttribute("src");
      if (url) URL.revokeObjectURL(url);
    };
  }, [key, canReadMedia]);
  if (!canReadMedia || !key) return null;
  return loaded?.key === key ? loaded.picture : undefined;
}

function drawDifference(
  context: CanvasRenderingContext2D,
  a: HTMLImageElement,
  b: HTMLImageElement,
) {
  const { width, height } = context.canvas;
  const strip = context.canvas.ownerDocument.createElement("canvas");
  strip.width = width;
  strip.height = Math.min(height, 256);
  const paint = strip.getContext("2d", { willReadFrequently: true });
  if (!paint) return;
  // Keep temporary pixel buffers bounded even for tall screenshots.
  for (let y = 0; y < height; y += strip.height) {
    const rows = Math.min(strip.height, height - y);
    paint.clearRect(0, 0, width, rows);
    paint.drawImage(a, 0, -y);
    const before = paint.getImageData(0, 0, width, rows).data;
    paint.clearRect(0, 0, width, rows);
    paint.drawImage(b, 0, -y);
    const result = paint.getImageData(0, 0, width, rows);
    const after = result.data;
    for (let i = 0; i < after.length; i += 4) {
      if (
        before[i] === after[i] &&
        before[i + 1] === after[i + 1] &&
        before[i + 2] === after[i + 2] &&
        before[i + 3] === after[i + 3]
      ) {
        after[i + 3] = Math.round(after[i + 3]! * 0.16);
      } else {
        after[i] = 245;
        after[i + 1] = 50;
        after[i + 2] = 102;
        after[i + 3] = 255;
      }
    }
    context.putImageData(result, 0, y);
  }
}

function ComparisonSurface({
  before,
  after,
  mode,
  commenting,
  cancelComment,
}: {
  before: Picture;
  after: Picture;
  mode: Mode;
  commenting: boolean;
  cancelComment: () => void;
}) {
  const gt = useGT();
  const session = use(ImageComparisonContext);
  const a = before.image;
  const b = after.image;
  const width = Math.max(a.naturalWidth, b.naturalWidth);
  const height = Math.max(a.naturalHeight, b.naturalHeight);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [position, setPosition] = useState(50);
  const [showB, setShowB] = useState(false);
  const [actualSize, setActualSize] = useState(false);
  const tooLarge = width * height > 16_777_216 || Math.max(width, height) > 16384;
  const split = Math.round((width * position) / 100);
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- The visible canvas is also the source for region comments.
  useLayoutEffect(() => {
    const context = canvas.current?.getContext("2d");
    if (!context) return;
    context.clearRect(0, 0, width, height);
    if (mode === "difference") {
      drawDifference(context, a, b);
    } else if (mode === "blink") {
      context.drawImage(showB ? b : a, 0, 0);
    } else {
      context.drawImage(a, 0, 0);
      context.clearRect(split, 0, width - split, height);
      context.save();
      context.beginPath();
      context.rect(split, 0, width - split, height);
      context.clip();
      context.drawImage(b, 0, 0);
      context.restore();
    }
  }, [a, b, width, height, mode, showB, split]);
  if (tooLarge)
    return <p role="alert" className="p-4 text-sm">{gt`These images are too large to compare.`}</p>;
  const label =
    mode === "difference" ? gt`Difference` : mode === "blink" ? (showB ? "B" : "A") : gt`Slider`;
  return (
    <>
      <div
        className={cn(
          "scrollbar-gutter-both min-h-0 w-full overscroll-contain bg-muted/60",
          commenting ? "overflow-hidden" : "overflow-auto",
        )}
      >
        <div className="relative mx-auto w-fit">
          <canvas
            ref={canvas}
            width={width}
            height={height}
            aria-label={label}
            className={cn(
              "block bg-background",
              actualSize
                ? "max-w-none"
                : "max-h-[max(80px,calc(var(--media-height)-6rem))] max-w-full",
            )}
          />
          {mode === "slider" && !commenting && (
            <>
              <input
                type="range"
                dir="ltr"
                min={0}
                max={100}
                value={position}
                aria-label={gt`Comparison divider`}
                onChange={(event) => setPosition(event.currentTarget.valueAsNumber)}
                className="peer absolute inset-0 size-full cursor-ew-resize touch-none opacity-0"
              />
              <div
                className="pointer-events-none absolute inset-y-0 flex w-0.5 -translate-x-1/2 items-center justify-center bg-white ring-1 ring-black/30 peer-focus-visible:bg-ring"
                style={{ left: `${position}%` }}
              >
                <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-background text-foreground shadow-md ring-1 ring-border peer-focus-visible:ring-ring">
                  <MoveHorizontalIcon aria-hidden className="size-4" />
                </span>
              </div>
            </>
          )}
          {commenting && session?.comment && (
            <RegionComment
              {...session.comment}
              path={`${before.file.name} ↔ ${after.file.name} (${label})`}
              close={cancelComment}
            />
          )}
        </div>
      </div>
      <div className="flex min-h-9 w-full flex-wrap items-center justify-between gap-1 px-3 py-1 text-xs text-muted-foreground">
        <span className="tabular-nums" dir="ltr">
          {a.naturalWidth}×{a.naturalHeight}
          {(a.naturalWidth !== b.naturalWidth || a.naturalHeight !== b.naturalHeight) &&
            ` ↔ ${b.naturalWidth}×${b.naturalHeight}`}
        </span>
        {mode === "difference" && <span>{gt`Changed pixels are pink.`}</span>}
        {mode === "blink" && (
          <Button
            type="button"
            size="xs"
            variant="outline"
            disabled={commenting}
            onClick={() => setShowB(!showB)}
          >
            {showB ? gt`Show A` : gt`Show B`}
          </Button>
        )}
        <Button
          type="button"
          size="xs"
          variant="ghost"
          disabled={commenting}
          onClick={() => setActualSize(!actualSize)}
        >
          {actualSize ? gt`Fit` : "100%"}
        </Button>
      </div>
    </>
  );
}

export default function PixelCompare({
  current,
  alternatives,
  onClose,
  onPickFromChat,
}: {
  current: ExpandedImageItem;
  alternatives: ExpandedImageItem[];
  onClose: () => void;
  onPickFromChat: (image: File) => void;
}) {
  const gt = useGT();
  const session = use(ImageComparisonContext);
  const [choice, setChoice] = useState<File | number>(0);
  const [reversed, setReversed] = useState(false);
  const [mode, setMode] = useState<Mode>("slider");
  const [commenting, setCommenting] = useState(false);
  const picker = useRef<HTMLInputElement>(null);
  const pinned = session?.before;
  const first = pinned ?? current;
  const second = typeof choice !== "number" ? choice : pinned ? current : alternatives[choice];
  const left = usePicture(first);
  const right = usePicture(second);
  const ready = left && right;
  const view = useOwnerWindow();
  const { shortcut } = useRegionShortcut();
  const canComment = !!(session?.comment && ready);
  const keyHandler = useEffectEvent((event: KeyboardEvent) => {
    if (
      event.defaultPrevented ||
      event.repeat ||
      event.isComposing ||
      commenting ||
      !canComment ||
      !matchesKeybindingShortcut(event, shortcut, navigator.platform)
    )
      return;
    event.preventDefault();
    event.stopPropagation();
    setCommenting(true);
  });
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- The region shortcut follows the window containing this dialog.
  useEffect(() => {
    const listen = (event: KeyboardEvent) => keyHandler(event);
    view.addEventListener("keydown", listen, true);
    return () => view.removeEventListener("keydown", listen, true);
  }, [view]);
  useCloseOnBack(commenting, () => setCommenting(false));
  const nameA = reversed ? second?.name : first.name;
  const nameB = reversed ? first.name : second?.name;
  const pickFile = (
    <Button
      type="button"
      size="sm"
      variant="outline"
      disabled={commenting}
      onClick={() => picker.current?.click()}
    >
      <FileImageIcon aria-hidden />
      {gt`Choose image…`}
    </Button>
  );
  const pickFromChat = session && !pinned && (
    <Button
      type="button"
      size="sm"
      variant="outline"
      disabled={!left || commenting}
      onClick={() => left && onPickFromChat(left.file)}
    >
      <PinIcon aria-hidden />
      {gt`Compare with next image in chat`}
    </Button>
  );
  return (
    <div className="flex max-h-full w-full max-w-[var(--media-width)] flex-col items-center overflow-hidden rounded-xl border border-border bg-background text-foreground shadow-2xl">
      <input
        ref={picker}
        className="hidden"
        type="file"
        accept="image/*"
        onChange={(event) => {
          const file = event.currentTarget.files?.[0];
          if (file) setChoice(file);
          event.currentTarget.value = "";
        }}
      />
      <div className="flex w-full flex-wrap items-center gap-2 border-b border-border px-3 py-2">
        <span className="mr-auto text-sm font-medium">{gt`Compare images`}</span>
        {second && (
          <div className="max-sm:order-last max-sm:basis-full">
            <ToggleGroup
              aria-label={gt`Compare images`}
              value={[mode]}
              disabled={commenting || !ready}
              onValueChange={([value]) => {
                if (value === "slider" || value === "difference" || value === "blink")
                  setMode(value);
              }}
            >
              <Toggle value="slider">{gt`Slider`}</Toggle>
              <Toggle value="difference">{gt`Difference`}</Toggle>
              <Toggle value="blink">{gt`Blink`}</Toggle>
            </ToggleGroup>
          </div>
        )}
        {canComment && (
          <SharedTooltipTrigger
            label={gt`Comment on a region`}
            render={
              <Button
                size="icon-sm"
                variant="ghost"
                aria-label={gt`Comment on a region`}
                aria-pressed={commenting}
                onClick={() => setCommenting(!commenting)}
              />
            }
          >
            <MessageSquarePlusIcon aria-hidden />
          </SharedTooltipTrigger>
        )}
        <Button
          type="button"
          size="icon-sm"
          variant="ghost"
          aria-label={gt`Close comparison`}
          onClick={onClose}
        >
          <XIcon aria-hidden />
        </Button>
      </div>
      <div dir="ltr" className="flex w-full items-center justify-between gap-2 px-3 py-1.5 text-xs">
        <span className="min-w-0 truncate">
          A · <bdi>{nameA}</bdi>
        </span>
        {second && (
          <>
            <Button
              size="icon-xs"
              variant="ghost"
              aria-label={gt`Swap images`}
              disabled={commenting}
              onClick={() => setReversed(!reversed)}
            >
              <ArrowLeftRightIcon aria-hidden />
            </Button>
            <span className="min-w-0 truncate">
              B · <bdi>{nameB}</bdi>
            </span>
          </>
        )}
      </div>
      {left === null || (second && right === null) ? (
        <p role="alert" className="p-4 text-sm">{gt`This image could not be loaded.`}</p>
      ) : !second ? (
        <div className="flex scrollbar-gutter-both min-h-0 w-full flex-col items-center gap-3 overflow-auto bg-muted/50 p-4">
          {left && (
            <img
              className="max-h-52 max-w-full rounded-md object-contain"
              src={left.image.src}
              alt={left.file.name}
            />
          )}
          <p className="text-sm">{gt`Choose a second image to compare.`}</p>
        </div>
      ) : left && right ? (
        <ComparisonSurface
          before={reversed ? right : left}
          after={reversed ? left : right}
          mode={mode}
          commenting={commenting}
          cancelComment={() => setCommenting(false)}
        />
      ) : (
        <p role="status" className="p-4 text-sm">{gt`Loading…`}</p>
      )}
      <div className="flex w-full flex-wrap items-center justify-center gap-2 border-t border-border p-2">
        {pickFromChat}
        {pickFile}
        {!pinned &&
        (alternatives.length > 1 || (alternatives.length && typeof choice !== "number")) ? (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            disabled={commenting}
            onClick={() =>
              setChoice(typeof choice === "number" ? (choice + 1) % alternatives.length : 0)
            }
          >
            {gt`Next image`}
          </Button>
        ) : null}
      </div>
    </div>
  );
}
