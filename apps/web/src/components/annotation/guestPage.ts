import {
  pictureGrid,
  union,
  type AnnotationPage,
  type PageCapture,
  type PageSpot,
  type PageState,
  type Target,
} from "./annotationPage";
import { PAGE_FRAME, type MarkSpec, type Point, type Rect, type Region } from "./marks";

type Guest = HTMLElementTagNameMap["webview"] & {
  readonly capturePage?: () => Promise<{ toDataURL: () => string }>;
};

/**
 * Runs inside the page. The marks live in the page itself, so they scroll in the same frame as what
 * they point at. It sits in the top layer and a closed shadow root: above the page's own dialogs,
 * out of reach of its styles, and never in the way of a click.
 */
const GUEST_SCRIPT = `(() => {
  const KEY = "__t3Annotations";
  if (window[KEY]) return window[KEY].open();
  const NS = "http://www.w3.org/2000/svg";
  const host = document.createElement("div");
  host.setAttribute("popover", "manual");
  host.setAttribute("aria-hidden", "true");
  const style = { all: "initial", display: "block", position: "fixed", inset: "0", width: "100%",
    height: "100%", "max-width": "none", "max-height": "none", margin: "0", padding: "0", border: "0",
    background: "none", overflow: "hidden", "pointer-events": "none", "z-index": "2147483647" };
  for (const name in style) host.style.setProperty(name, style[name], "important");
  const svg = document.createElementNS(NS, "svg");
  svg.setAttribute("width", "100%");
  svg.setAttribute("height", "100%");
  svg.setAttribute("fill", "none");
  svg.setAttribute("stroke-linecap", "round");
  svg.setAttribute("stroke-linejoin", "round");
  svg.style.display = "block";
  const defs = svg.appendChild(document.createElementNS(NS, "defs"));
  host.attachShadow({ mode: "closed" }).appendChild(svg);
  const show = () => {
    if (!host.isConnected) document.documentElement.appendChild(host);
    try { if (!host.matches(":popover-open")) host.showPopover(); } catch {}
  };
  // A scrolling area goes by its path in the document, which finds it again after a reload.
  const areas = new Map();
  const groups = new Map();
  const marks = new Map();
  let count = 0;
  let version = 0;
  let waiting = [];
  // "@" marks an element that sticks to the screen: marks on it follow its box, not a scroll offset.
  const idOf = (el, kind) => {
    for (const [id, area] of areas) if (area === el && id.startsWith("@") === (kind === "@")) return id;
    const steps = [];
    let node = el;
    for (; node.parentElement; node = node.parentElement)
      steps.unshift(":nth-child(" + ([...node.parentElement.children].indexOf(node) + 1) + ")");
    const id = kind + (node === document.documentElement ? ":root>" + steps.join(">") : "shadow-" + ++count);
    areas.set(id, el);
    return id;
  };
  const areaOf = (id) => {
    let el = areas.get(id);
    if (el?.isConnected || id.includes("shadow-")) return el;
    el = document.querySelector(id.replace("@", ""));
    areas.set(id, el);
    return el;
  };
  const frameOf = (id) => {
    const screen = { left: 0, top: 0, right: innerWidth, bottom: innerHeight, width: innerWidth, height: innerHeight };
    if (id === "page") return { x: -scrollX, y: -scrollY, ...screen, scrollX, scrollY };
    const el = areaOf(id);
    if (!el || !el.isConnected)
      return { x: 0, y: 0, left: 0, top: 0, right: 0, bottom: 0, width: 0, height: 0, scrollX: 0, scrollY: 0 };
    const box = el.getBoundingClientRect();
    if (id.startsWith("@")) return { x: box.left, y: box.top, ...screen, scrollX: 0, scrollY: 0 };
    const left = box.left + el.clientLeft, top = box.top + el.clientTop;
    return { x: left - el.scrollLeft, y: top - el.scrollTop, left: Math.max(0, left), top: Math.max(0, top),
      right: Math.min(innerWidth, left + el.clientWidth), bottom: Math.min(innerHeight, top + el.clientHeight),
      width: Math.min(innerWidth, el.clientWidth), height: Math.min(innerHeight, el.clientHeight),
      scrollX: el.scrollLeft, scrollY: el.scrollTop };
  };
  const state = () => {
    const frames = { page: frameOf("page") };
    for (const id of areas.keys()) frames[id] = frameOf(id);
    return { version, width: innerWidth, height: innerHeight, frames };
  };
  const group = (id) => {
    let entry = groups.get(id);
    if (entry) return entry;
    const outer = svg.appendChild(document.createElementNS(NS, "g"));
    const inner = outer.appendChild(document.createElementNS(NS, "g"));
    const clip = defs.appendChild(document.createElementNS(NS, "clipPath"));
    clip.id = "clip-" + ++count;
    const rect = clip.appendChild(document.createElementNS(NS, "rect"));
    outer.setAttribute("clip-path", "url(#" + clip.id + ")");
    entry = { inner, rect };
    groups.set(id, entry);
    return entry;
  };
  const place = () => {
    for (const [id, { inner, rect }] of groups) {
      const { x, y, left, top, right, bottom } = frameOf(id);
      inner.setAttribute("transform", "translate(" + x + " " + y + ")");
      rect.setAttribute("x", left);
      rect.setAttribute("y", top);
      rect.setAttribute("width", Math.max(0, right - left));
      rect.setAttribute("height", Math.max(0, bottom - top));
    }
  };
  const moved = () => {
    place();
    version += 1;
    const ready = waiting;
    waiting = [];
    if (ready.length) { const now = state(); for (const resolve of ready) resolve(now); }
  };
  addEventListener("scroll", moved, { capture: true, passive: true });
  addEventListener("resize", moved);
  const resized = new ResizeObserver(moved);
  resized.observe(document.documentElement);
  const under = (x, y) => {
    let el = document.elementFromPoint(x, y);
    while (el && el.shadowRoot) {
      const inner = el.shadowRoot.elementFromPoint(x, y);
      if (!inner || inner === el) break;
      el = inner;
    }
    return el;
  };
  const parent = (el) => el.assignedSlot || el.parentElement || (el.getRootNode().host ?? null);
  const root = () => document.scrollingElement || document.documentElement;
  const scrolls = (el, axis) => {
    if (el === root() || el === document.body || el === document.documentElement) return false;
    const style = getComputedStyle(el);
    return axis === "y"
      ? /auto|scroll|overlay/.test(style.overflowY) && el.scrollHeight > el.clientHeight + 1
      : /auto|scroll|overlay/.test(style.overflowX) && el.scrollWidth > el.clientWidth + 1;
  };
  const describe = (el) => {
    const name = el.tagName.toLowerCase();
    const id = el.id ? "#" + el.id : "";
    const classes = [...el.classList].slice(0, 3).map((name) => "." + name).join("");
    const text = (el.getAttribute("aria-label") || el.getAttribute("alt") || el.innerText || "")
      .replace(/\\s+/g, " ").trim();
    return (name + id + classes).slice(0, 120) +
      (text ? ' "' + (text.length > 80 ? text.slice(0, 79) + "…" : text) + '"' : "");
  };
  window[KEY] = {
    state,
    open() { show(); return state(); },
    next: (seen) => seen !== version ? state() : new Promise((resolve) => waiting.push(resolve)),
    locate(x, y) {
      const target = under(x, y);
      let frame = "page";
      for (let el = target; el; el = parent(el)) {
        if (scrolls(el, "y") || scrolls(el, "x")) { frame = idOf(el, ""); break; }
        if (/fixed|sticky/.test(getComputedStyle(el).position)) { frame = idOf(el, "@"); break; }
      }
      let element = null;
      if (target && target !== document.documentElement && target !== document.body) {
        const box = target.getBoundingClientRect();
        element = { rect: { x: box.x, y: box.y, width: box.width, height: box.height }, label: describe(target) };
      }
      return { frame, element, state: state() };
    },
    sync(order, changed) {
      show();
      const known = areas.size;
      for (const spec of changed) {
        if (spec.frame !== "page") areaOf(spec.frame);
        const text = "lines" in spec;
        let node = marks.get(spec.id);
        if (!node || (node.tagName === "path") === text) {
          node?.remove();
          node = document.createElementNS(NS, text ? "text" : "path");
          marks.set(spec.id, node);
        }
        if (text) {
          node.replaceChildren(...spec.lines.map((line) => {
            const span = document.createElementNS(NS, "tspan");
            span.setAttribute("x", line.x);
            span.setAttribute("y", line.y);
            span.textContent = line.text;
            return span;
          }));
          node.style.font = spec.font;
          node.style.whiteSpace = "pre";
          node.style.paintOrder = "stroke";
          node.setAttribute("fill", spec.color);
          node.setAttribute("stroke", spec.outline);
          node.setAttribute("stroke-width", spec.outlineWidth);
        } else {
          node.setAttribute("d", spec.path);
          node.setAttribute("stroke", spec.color);
          node.setAttribute("stroke-width", spec.width);
          node.setAttribute("opacity", spec.opacity);
        }
        node.dataset.frame = spec.frame;
      }
      const kept = new Set(order);
      for (const [id, node] of marks) if (!kept.has(id)) { node.remove(); marks.delete(id); }
      const last = new Map();
      for (const id of order) {
        const node = marks.get(id);
        if (!node) continue;
        const { inner } = group(node.dataset.frame);
        const before = last.get(inner);
        const next = before ? before.nextSibling : inner.firstChild;
        if (next !== node) inner.insertBefore(node, next);
        last.set(inner, node);
      }
      if (areas.size === known) place();
      else moved();
    },
    wheel(x, y, dx, dy) {
      const axis = Math.abs(dx) > Math.abs(dy) ? "x" : "y";
      let left = dx, top = dy;
      for (let el = under(x, y); el; el = parent(el)) {
        if (!scrolls(el, axis)) continue;
        const before = [el.scrollLeft, el.scrollTop];
        el.scrollBy({ left, top, behavior: "instant" });
        if (el.scrollLeft !== before[0] || el.scrollTop !== before[1]) { moved(); return; }
      }
      root().scrollBy({ left, top, behavior: "instant" });
      moved();
    },
    async reveal(frame, x, y) {
      const el = frame === "page" ? root() : areaOf(frame);
      if (frame !== "page") el?.scrollIntoView({ block: "nearest", behavior: "instant" });
      if (!frame.startsWith("@")) el?.scrollTo({ left: x, top: y, behavior: "instant" });
      moved();
      await this.painted();
      return state();
    },
    painted: () => Promise.race([
      new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))),
      new Promise((resolve) => setTimeout(resolve, 300)),
    ]),
    // Stays ready to open again, so a drawing left for later finds the same scrolling areas.
    close() {
      host.remove();
      for (const node of marks.values()) node.remove();
      marks.clear();
      for (const resolve of waiting) resolve(null);
      waiting = [];
    },
  };
  show();
  return state();
})()`;

const isState = (value: unknown): value is PageState =>
  typeof value === "object" && value !== null && "frames" in value && "version" in value;

const MAX_VIEWS = 9;
const VIEW_MARGIN = 24;

interface View {
  readonly frame: string;
  readonly x: number;
  readonly y: number;
}

const isShown = ({ frame, box }: Target, state: PageState) => {
  const at = state.frames[frame];
  return (
    !!at &&
    box.x + at.x >= at.left - 1 &&
    box.x + box.width + at.x <= at.right + 1 &&
    box.y + at.y >= at.top - 1 &&
    box.y + box.height + at.y <= at.bottom + 1
  );
};

/** Scroll offsets that show all of `from`–`to`, staying at `now` when that already does. */
function stops(from: number, to: number, size: number, now: number): ReadonlyArray<number> {
  if (from >= now && to <= now + size) return [now];
  if (to - from <= size) return [(from + to - size) / 2];
  const count = Math.ceil((to - from + 2 * VIEW_MARGIN) / size);
  return Array.from({ length: count }, (_, index) => from - VIEW_MARGIN + index * size);
}

/** The scroll positions that together show the targets, as many of them as one picture can hold. */
function viewsFor(targets: ReadonlyArray<Target>, state: PageState) {
  const shown = new Set<Target>();
  const views: View[] = [];
  if (targets.every((target) => isShown(target, state))) return { views, shown };
  const groups: Array<{ frame: string; box: Rect; targets: Target[] }> = [];
  for (const target of targets.toSorted((a, b) => a.box.y - b.box.y || a.box.x - b.box.x)) {
    const at = state.frames[target.frame];
    if (!at) continue;
    const { box } = target;
    const near = groups.find((group) => {
      if (group.frame !== target.frame) return false;
      const both = union(group.box, box);
      return both.width <= at.width - VIEW_MARGIN && both.height <= at.height - VIEW_MARGIN;
    });
    if (near) {
      near.box = union(near.box, box);
      near.targets.push(target);
    } else groups.push({ frame: target.frame, box, targets: [target] });
  }
  for (const { frame, box, targets } of groups) {
    const at = state.frames[frame]!;
    const sticks = frame.startsWith("@");
    const xs = sticks ? [0] : stops(box.x, box.x + box.width, at.width, at.scrollX);
    const ys = sticks ? [0] : stops(box.y, box.y + box.height, at.height, at.scrollY);
    const needed = ys.flatMap((y) => xs.map((x) => ({ frame, x, y })));
    if (views.length > 0 && views.length + needed.length > MAX_VIEWS) break;
    views.push(...needed.slice(0, MAX_VIEWS));
    for (const target of targets) shown.add(target);
  }
  return { views, shown };
}

/** The live page of a desktop browser tab, as a surface to annotate. */
export class GuestPage implements AnnotationPage {
  private current: PageState;
  private readonly listeners = new Set<() => void>();
  private sent = new Map<string, MarkSpec>();
  private latest: ReadonlyArray<MarkSpec> = [];
  private disposed = false;
  private capturing = false;
  private wheel: { x: number; y: number; dx: number; dy: number } | null = null;
  private scrolling = false;

  private constructor(
    private readonly guest: Guest,
    private readonly shoot: () => Promise<Blob>,
    state: PageState,
  ) {
    this.current = state;
    guest.addEventListener("dom-ready", this.reinstall);
    void this.follow();
  }

  static async open(guest: Guest, shoot: () => Promise<Blob>): Promise<GuestPage> {
    const state = await guest.executeJavaScript(GUEST_SCRIPT);
    if (!isState(state)) throw new Error("The page cannot be annotated");
    return new GuestPage(guest, shoot, state);
  }

  readonly state = () => this.current;
  readonly home = () => PAGE_FRAME;
  readonly subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => void this.listeners.delete(listener);
  };

  private accept(state: unknown) {
    if (this.disposed || !isState(state)) return;
    this.current = state;
    for (const listener of this.listeners) listener();
  }

  private call(expression: string): Promise<unknown> {
    return this.guest.executeJavaScript(`window.__t3Annotations?.${expression}`);
  }

  /** The page answers when it next scrolls or resizes, so nothing polls while it is still. */
  private async follow() {
    const generation = this.generation;
    while (!this.disposed && generation === this.generation) {
      const state = await this.call(`next(${this.current.version})`).catch(() => null);
      if (generation !== this.generation || !isState(state)) return;
      this.accept(state);
    }
  }
  private generation = 0;

  // A reload throws the marks away with the document; put them back in the new one.
  private readonly reinstall = () => {
    if (this.disposed) return;
    this.generation += 1;
    this.sent = new Map();
    void this.guest
      .executeJavaScript(GUEST_SCRIPT)
      .then((state) => {
        this.accept(state);
        this.show(this.latest);
        void this.follow();
      })
      .catch(() => {});
  };

  private send(specs: ReadonlyArray<MarkSpec>): Promise<unknown> {
    const changed = specs.filter((spec) => this.sent.get(spec.id) !== spec);
    this.sent = new Map(specs.map((spec) => [spec.id, spec]));
    return this.call(
      `sync(${JSON.stringify(specs.map((spec) => spec.id))}, ${JSON.stringify(changed)})`,
    ).catch(() => {});
  }

  show(specs: ReadonlyArray<MarkSpec>) {
    this.latest = specs;
    if (this.capturing || this.disposed) return;
    const shown = [...this.sent.values()];
    if (shown.length === specs.length && specs.every((spec, index) => spec === shown[index]))
      return;
    void this.send(specs);
  }

  async locate({ x, y }: Point): Promise<PageSpot | null> {
    const spot = (await this.call(`locate(${x}, ${y})`).catch(() => null)) as
      | (PageSpot & { readonly state: PageState })
      | null;
    if (spot) this.accept(spot.state);
    return spot ?? null;
  }

  /** Scrolls what is under the pointer. Moves that arrive while one is applied join the next. */
  scroll({ x, y }: Point, dx: number, dy: number) {
    if (this.capturing) return;
    this.wheel = { x, y, dx: (this.wheel?.dx ?? 0) + dx, dy: (this.wheel?.dy ?? 0) + dy };
    if (this.scrolling) return;
    this.scrolling = true;
    void (async () => {
      while (this.wheel) {
        const { x, y, dx, dy } = this.wheel;
        this.wheel = null;
        await this.call(`wheel(${x}, ${y}, ${dx}, ${dy})`).catch(() => {});
      }
      this.scrolling = false;
    })();
  }

  /** Targets further away than one screen take several views, so the page scrolls to each and back. */
  async capture(
    specs: ReadonlyArray<MarkSpec>,
    targets: ReadonlyArray<Target>,
    marks: ReadonlyArray<Target>,
    region: Region | null,
    cover: (still: Blob | null) => void,
  ): Promise<PageCapture> {
    if (this.capturing) throw new Error("Already capturing");
    this.capturing = true;
    const start = this.current;
    const moved = new Set<string>();
    try {
      await this.send(specs);
      await this.call("painted()");
      const { views, shown } = viewsFor(targets, start);
      const shots: Array<{ bitmap: ImageBitmap; state: PageState }> = [];
      const shoot = async () => createImageBitmap(await this.shoot());
      if (views.length === 0) shots.push({ bitmap: await shoot(), state: start });
      else cover(await this.shoot());
      for (const { frame, x, y } of views) {
        moved.add(frame).add("page");
        const state = await this.call(`reveal(${JSON.stringify(frame)}, ${x}, ${y})`);
        if (!isState(state)) throw new Error("The page went away");
        shots.push({ bitmap: await shoot(), state });
      }
      for (const mark of marks)
        if (shots.some(({ state }) => isShown(mark, state))) shown.add(mark);
      return { ...compose(shots, region), shown };
    } finally {
      for (const frame of moved) {
        const { scrollX, scrollY } = start.frames[frame]!;
        await this.call(`reveal(${JSON.stringify(frame)}, ${scrollX}, ${scrollY})`).catch(() => {});
      }
      if (moved.size > 0) cover(null);
      this.capturing = false;
      this.show(this.latest);
    }
  }

  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    this.guest.removeEventListener("dom-ready", this.reinstall);
    // A guest that is gone or navigating took its marks with it.
    try {
      void this.call("close()").catch(() => {});
    } catch {}
  }
}

function compose(
  shots: ReadonlyArray<{ readonly bitmap: ImageBitmap; readonly state: PageState }>,
  region: Region | null,
): Omit<PageCapture, "shown"> {
  const { width, height } = shots[0]!.bitmap;
  const { canvas, context, columns, cells } = pictureGrid(shots.map(({ bitmap }) => bitmap));
  let place: Rect | null = null;
  shots.forEach(({ bitmap, state }, index) => {
    const { x, y } = cells[index]!;
    context.drawImage(bitmap, x, y, width, height);
    bitmap.close();
    const frame = region && state.frames[region.frame];
    if (!region || !frame || place) return;
    const scale = width / state.width;
    const { x: originX, y: originY, left, top, right, bottom } = frame;
    const box = {
      left: Math.max(left, region.box.x + originX),
      top: Math.max(top, region.box.y + originY),
      right: Math.min(right, region.box.x + region.box.width + originX),
      bottom: Math.min(bottom, region.box.y + region.box.height + originY),
    };
    if (box.right <= box.left || box.bottom <= box.top) return;
    place = {
      x: x + box.left * scale,
      y: y + box.top * scale,
      width: (box.right - box.left) * scale,
      height: (box.bottom - box.top) * scale,
    };
  });
  const offsets = shots.map(({ state }) => Math.round(state.frames["page"]!.scrollY));
  const { width: viewWidth, height: viewHeight } = shots[0]!.state;
  const viewport = `${Math.round(viewWidth)}×${Math.round(viewHeight)} viewport`;
  return {
    canvas,
    region: place,
    note:
      shots.length === 1
        ? `${viewport}, page scrolled to ${offsets[0]}px`
        : `${shots.length} views of the page, ${columns} per row, ${viewport}, page scrolled to ${offsets.map((offset) => `${offset}px`).join(", ")}`,
  };
}
