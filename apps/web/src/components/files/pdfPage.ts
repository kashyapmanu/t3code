import type { PDFDocumentProxy } from "pdfjs-dist";
import {
  pictureGrid,
  union,
  type AnnotationPage,
  type Frame,
  type PageCapture,
  type PageSpot,
  type PageState,
  type Target,
} from "../annotation/annotationPage";
import { paintSpecs, type MarkSpec, type Point, type Rect, type Region } from "../annotation/marks";

/** Where the viewer has put everything, in screen pixels. */
interface PdfLayout {
  readonly pdf: PDFDocumentProxy;
  readonly root: HTMLElement;
  readonly scroll: HTMLElement;
  readonly layer: HTMLElement;
  /** Covers what the viewer shows of the document, without its scrollbar. */
  readonly host: HTMLElement;
  readonly viewport: { readonly width: number; readonly height: number };
  /** Screen pixels per PDF point. */
  readonly scale: number;
  readonly width: number;
  readonly left: number;
  readonly offsets: readonly number[];
  readonly ratios: readonly number[];
  readonly current: number;
}

const MAX_PAGES = 4;
const MAX_PICTURE_WIDTH = 1600;
const MARGIN = 12;

const frameId = (index: number) => `pdf-${index}`;
const pageOf = (frame: string) => Number(frame.slice(4));
/** The document each mounted viewer shows, by its root element. */
export const pdfPages = new WeakMap<Element, PdfPage>();

/**
 * An open PDF as a surface to annotate. Marks are in PDF points from the top left of their page, so
 * they stay on what they point at however the document is scrolled, zoomed or resized.
 */
export class PdfPage implements AnnotationPage {
  layout: PdfLayout | null = null;
  /** Told when the viewer goes away with the document. */
  onGone: (() => void) | null = null;
  private readonly listeners = new Set<() => void>();
  private current: PageState = { version: 0, width: 1, height: 1, frames: {} };

  readonly state = () => this.current;
  readonly subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    this.update();
    return () => void this.listeners.delete(listener);
  };
  readonly home = () => frameId(this.layout?.current ?? 0);
  readonly owns = (node: Node) => this.layout?.root.contains(node) ?? false;

  readonly layer = {
    element: () => this.layout?.layer ?? null,
    place: (frame: string) => {
      const { layout } = this;
      const index = pageOf(frame);
      const ratio = layout?.ratios[index];
      if (!layout || ratio === undefined) return null;
      const { width, left, offsets, scale } = layout;
      return {
        box: { x: left, y: offsets[index]!, width, height: width * ratio },
        viewBox: `0 0 ${width / scale} ${(width * ratio) / scale}`,
      };
    },
  };

  /** Keeps up with the viewer. Only an annotated document has anyone listening. */
  attach(root: HTMLElement) {
    pdfPages.set(root, this);
    return () => {
      pdfPages.delete(root);
      this.layout = null;
      this.onGone?.();
    };
  }

  place(layout: PdfLayout | null) {
    this.layout = layout;
    if (this.listeners.size > 0) this.update();
  }

  private update() {
    const { layout } = this;
    if (!layout) return;
    const { viewport, scroll, scale, left, offsets, ratios } = layout;
    const width = viewport.width / scale;
    const height = viewport.height / scale;
    const scrollX = scroll.scrollLeft / scale;
    const scrollY = scroll.scrollTop / scale;
    const screen = { left: 0, top: 0, right: width, bottom: height, width, height };
    const x = left / scale - scrollX;
    const old = this.current;
    const first = old.frames[frameId(0)];
    const at = (index: number) => offsets[index]! / scale - scrollY;
    const lastIndex = ratios.length - 1;
    if (
      old.width === width &&
      old.height === height &&
      first?.x === x &&
      first.y === at(0) &&
      old.frames[frameId(lastIndex)]?.y === at(lastIndex)
    )
      return;
    const frames: Record<string, Frame> = {};
    for (let index = 0; index < ratios.length; index++)
      frames[frameId(index)] = { x, y: at(index), ...screen, scrollX, scrollY };
    this.current = { version: old.version + 1, width, height, frames };
    for (const listener of this.listeners) listener();
  }

  // The app draws the marks, in `layer`.
  show() {}

  locate({ x, y }: Point): Promise<PageSpot | null> {
    const { layout } = this;
    if (!layout) return Promise.resolve(null);
    const { scroll, scale, offsets, ratios, layer } = layout;
    const top = scroll.scrollTop + y * scale;
    // The space between two pages belongs to the nearer one.
    let index = 0;
    while (index + 1 < ratios.length && offsets[index + 1]! - 8 <= top) index += 1;
    const origin = scroll.getBoundingClientRect();
    const text = layer.ownerDocument
      .elementsFromPoint(origin.left + x * scale, origin.top + y * scale)
      .find((node) => node.matches('[data-pdf-text-layer] span[role="presentation"]'));
    const box = text?.getBoundingClientRect();
    const words = text?.textContent?.replace(/\s+/g, " ").trim();
    return Promise.resolve({
      frame: frameId(index),
      element:
        box && words
          ? {
              rect: {
                x: (box.left - origin.left) / scale - 2,
                y: (box.top - origin.top) / scale - 2,
                width: box.width / scale + 4,
                height: box.height / scale + 4,
              },
              label: JSON.stringify(words.length > 80 ? `${words.slice(0, 79)}…` : words),
            }
          : null,
    });
  }

  scroll(_: Point, dx: number, dy: number) {
    const { layout } = this;
    layout?.scroll.scrollBy({
      left: dx * layout.scale,
      top: dy * layout.scale,
      behavior: "instant",
    });
  }

  /** The viewer zooms around the pointer itself. */
  readonly zoom = (event: WheelEvent) => {
    this.layout?.scroll.dispatchEvent(new WheelEvent("wheel", event));
  };

  dispose() {
    this.onGone = null;
  }

  /** Paints whole pages from the document, so a picture never depends on what is scrolled into view. */
  async capture(
    specs: ReadonlyArray<MarkSpec>,
    targets: ReadonlyArray<Target>,
    marks: ReadonlyArray<Target>,
    region: Region | null,
  ): Promise<PageCapture> {
    const { layout } = this;
    if (!layout) throw new Error("The document is closed");
    const { pdf, scale, offsets, ratios } = layout;
    const width = layout.width / scale;
    const top = (index: number) => offsets[index]! / scale;
    const inDocument = ({ frame, box }: Target): Rect => ({
      ...box,
      y: box.y + top(pageOf(frame)),
    });
    const runOf = (target: Target) => {
      const box = inDocument(target);
      let from = pageOf(target.frame);
      let to = from;
      while (from > 0 && box.y < top(from - 1) + width * ratios[from - 1]!) from -= 1;
      while (to + 1 < ratios.length && box.y + box.height > top(to + 1)) to += 1;
      return { from, to: Math.min(to, from + MAX_PAGES - 1), box };
    };

    // Pages that one mark crosses stay together, as they are on the screen.
    const runs: Array<{ from: number; to: number; box: Rect }> = [];
    for (const target of targets.map(runOf).toSorted((a, b) => a.from - b.from)) {
      const last = runs.at(-1);
      const joins = last && target.from <= last.to;
      const pages = runs.reduce((sum, run) => sum + run.to - run.from + 1, 0);
      const more = joins ? Math.max(0, target.to - last.to) : target.to - target.from + 1;
      if (last && pages + more > MAX_PAGES) break;
      if (joins) {
        last.to = Math.max(last.to, target.to);
        last.box = union(last.box, target.box);
      } else runs.push(target);
    }
    const pictures = runs.map(({ from, to, box }) => {
      const page = {
        x: 0,
        y: top(from),
        width,
        height: top(to) + width * ratios[to]! - top(from),
      };
      // What was drawn in the margin is in the picture too.
      const inside = box.x >= 0 && box.x + box.width <= width;
      const area = union(
        page,
        inside
          ? page
          : { ...box, x: box.x - MARGIN, width: box.width + 2 * MARGIN, y: page.y, height: 0 },
      );
      return { from, to, area };
    });
    const ratio = Math.min(
      2,
      ...pictures.map(({ area }) => Math.min(MAX_PICTURE_WIDTH / area.width, 6000 / area.height)),
    );
    const { canvas, context, columns, cells } = pictureGrid(
      pictures.map(({ area }) => ({ width: area.width * ratio, height: area.height * ratio })),
    );
    let place: Rect | null = null;
    for (const [index, { from, to, area }] of pictures.entries()) {
      const cell = cells[index]!;
      const pages = Array.from({ length: to - from + 1 }, (_, offset) => from + offset);
      const painted = await Promise.all(pages.map((page) => paintPage(pdf, page, width * ratio)));
      context.save();
      context.beginPath();
      context.rect(cell.x, cell.y, area.width * ratio, area.height * ratio);
      context.clip();
      context.translate(cell.x, cell.y);
      context.scale(ratio, ratio);
      context.translate(-area.x, -area.y);
      painted.forEach((page, offset) => {
        const at = pages[offset]!;
        context.drawImage(page, 0, top(at), width, width * ratios[at]!);
        page.width = 0;
      });
      for (const spec of specs) {
        const y = top(pageOf(spec.frame));
        context.translate(0, y);
        paintSpecs(context, [spec]);
        context.translate(0, -y);
      }
      context.restore();
      if (!region || place) continue;
      const box = inDocument(region);
      const left = Math.max(area.x, box.x);
      const right = Math.min(area.x + area.width, box.x + box.width);
      const start = Math.max(area.y, box.y);
      const end = Math.min(area.y + area.height, box.y + box.height);
      place = {
        x: cell.x + (left - area.x) * ratio,
        y: cell.y + (start - area.y) * ratio,
        width: Math.max(1, right - left) * ratio,
        height: Math.max(1, end - start) * ratio,
      };
    }
    const shown = new Set(
      [...targets, ...marks].filter((target) => {
        const { from, to } = runOf(target);
        return runs.some((run) => from >= run.from && to <= run.to);
      }),
    );
    const numbers = runs.map(({ from, to }) =>
      from === to ? `${from + 1}` : `${from + 1}–${to + 1}`,
    );
    const single = numbers.length === 1 && runs[0]!.from === runs[0]!.to;
    return {
      canvas,
      region: place,
      shown,
      note: `${single ? "page" : "pages"} ${numbers.join(", ")} of ${pdf.numPages}${numbers.length > 1 ? `, ${columns} per row` : ""}`,
    };
  }
}

async function paintPage(pdf: PDFDocumentProxy, index: number, width: number) {
  const page = await pdf.getPage(index + 1);
  const viewport = page.getViewport({ scale: width / page.getViewport({ scale: 1 }).width });
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(viewport.width);
  canvas.height = Math.round(viewport.height);
  await page.render({ canvas, viewport, background: "white" }).promise;
  return canvas;
}
