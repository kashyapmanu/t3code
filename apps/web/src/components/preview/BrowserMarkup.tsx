import { useEffectEvent, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { InlineMarkup, canvasFile } from "../chat/InlineMarkup";
import type { MediaAnnotationDestination } from "../chat/MediaAnnotationContext";
import { observeResize } from "~/lib/observeResize";

type Guest = HTMLElementTagNameMap["webview"];
export interface PageSize {
  width: number;
  height: number;
  viewport: number;
  top: number;
}

export async function pageSize(guest: Guest): Promise<PageSize> {
  const result = await guest.executeJavaScript(
    "[innerWidth, Math.max(innerHeight,document.scrollingElement?.scrollHeight || 0), innerHeight, scrollY]",
  );
  if (!Array.isArray(result) || result.length !== 4 || !result.every(Number.isFinite))
    throw new Error("Missing browser dimensions");
  const [width, height, viewport, top] = result;
  if (width < 1 || viewport < 1 || height < viewport || height > 16_000_000)
    throw new Error("Invalid browser dimensions");
  return { width, height, viewport, top };
}

export function BrowserMarkup({
  host,
  guest,
  size,
  capture,
  name,
  comment,
  destination,
  close,
}: {
  host: HTMLElement;
  guest: Guest | null;
  size: PageSize;
  capture: () => Promise<File>;
  name: string;
  comment: boolean;
  destination: MediaAnnotationDestination;
  close: () => void;
}) {
  const [layer, setLayer] = useState<HTMLDivElement | null>(null);
  const [page, setPage] = useState(size);
  const scroller = useRef<HTMLDivElement>(null);
  const range = useRef({ top: size.top, height: size.viewport });
  const tiles = useRef(new Map<number, Promise<File | null>>());
  const pending = useRef(Promise.resolve());
  const top = useRef(size.top);
  const remember = () => {
    if (!guest) return;
    const y = top.current;
    if (tiles.current.has(y)) return;
    tiles.current.set(
      y,
      pending.current.then(capture).catch(() => null),
    );
  };
  const rememberPosition = useEffectEvent(remember);
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- keep the transparent scroll surface registered with the guest after layout changes
  useLayoutEffect(() => {
    const node = scroller.current;
    if (!node || !guest) return;
    node.scrollTop = (size.top * node.clientWidth) / size.width;
    let disposed = false;
    const refresh = () =>
      void pageSize(guest)
        .then((next) => {
          if (disposed) return;
          top.current = next.top;
          setPage(next);
          node.scrollTop = (next.top * node.clientWidth) / next.width;
        })
        .catch(() => {});
    const stop = observeResize(node, refresh);
    // The ink is a separate React portal. Listen on its DOM ancestor across portal boundaries.
    const snapshot = () => rememberPosition();
    node.addEventListener("pointerdown", snapshot, true);
    node.addEventListener("pointerup", snapshot, true);
    return () => {
      node.removeEventListener("pointerdown", snapshot, true);
      node.removeEventListener("pointerup", snapshot, true);
      disposed = true;
      stop();
    };
  }, [guest, size]);
  const exportFile = async () => {
    if (!guest) return capture();
    await pending.current;
    remember();
    const entries = [...tiles.current.entries()];
    const first = Math.min(...tiles.current.keys());
    const last = Math.max(...tiles.current.keys());
    range.current = { top: first, height: last - first + page.viewport };
    if (entries.length === 1) return (await entries[0]![1]) ?? capture();
    const canvas = host.ownerDocument.createElement("canvas");
    const scale = Math.min(2, 4096 / Math.max(page.width, range.current.height));
    canvas.width = Math.max(1, Math.round(page.width * scale));
    canvas.height = Math.round(range.current.height * scale);
    const context = canvas.getContext("2d");
    if (!context) throw new Error("Missing context");
    for (const [y, read] of entries) {
      const file = await read;
      if (!file) throw new Error("Missing page capture");
      const bitmap = await createImageBitmap(file);
      context.drawImage(bitmap, 0, (y - first) * scale, canvas.width, page.viewport * scale);
      bitmap.close();
    }
    return canvasFile(canvas);
  };
  return (
    <>
      {createPortal(
        <div
          ref={scroller}
          className="absolute inset-0 z-[35] overflow-auto overscroll-contain [scrollbar-width:none] pointer-events-auto"
          onScroll={(event) => {
            if (!guest) return;
            const node = event.currentTarget;
            const y = Math.round((node.scrollTop * page.width) / node.clientWidth);
            if (!Number.isFinite(y) || y === top.current) return;
            top.current = y;
            if (
              tiles.current.size &&
              event.currentTarget.matches(":active") &&
              [...tiles.current.keys()].every((pos) => Math.abs(pos - y) > page.viewport * 0.75)
            ) {
              requestAnimationFrame(() => remember());
            }
            pending.current = guest
              .executeJavaScript(`window.scrollTo({top:${y},behavior:"instant"})`)
              .then(() => {})
              .catch(() => {});
          }}
        >
          <div
            ref={setLayer}
            className="relative w-full"
            style={guest ? { aspectRatio: `${page.width} / ${page.height}` } : { height: "100%" }}
          />
        </div>,
        host,
      )}
      {layer && (
        <InlineMarkup
          host={layer}
          file={exportFile}
          size={page}
          name={name}
          comment={comment}
          destination={destination}
          close={close}
          pageRange={guest ? () => range.current : undefined}
        />
      )}
    </>
  );
}
