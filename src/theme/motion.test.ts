import { afterEach, describe, expect, it, vi } from "vitest";
import { fadeIn, FOLD_MARK_MS, foldMotion, MODE_FADE_MS, withViewTransition } from "./motion";

type Fake = { skipTransition: ReturnType<typeof vi.fn>; run: () => void };

/** A fake document.startViewTransition that records each transition and runs its update only when told to,
 *  like the browser, which calls it after capturing the old snapshot. */
function fakeViewTransitions() {
  const started: Fake[] = [];
  const start = vi.fn((update: () => void) => {
    const t: Fake = { skipTransition: vi.fn(), run: update };
    started.push(t);
    return t;
  });
  Object.defineProperty(document, "startViewTransition", { value: start, configurable: true, writable: true });
  return { start, started };
}

afterEach(() => {
  delete (document as { startViewTransition?: unknown }).startViewTransition;
  vi.unstubAllGlobals();
});

describe("withViewTransition", () => {
  it("runs the update inside a View Transition when the browser has them", () => {
    const { start, started } = fakeViewTransitions();
    const update = vi.fn();
    withViewTransition(update);
    expect(start).toHaveBeenCalledTimes(1);
    expect(update).not.toHaveBeenCalled();
    started[0].run();
    expect(update).toHaveBeenCalledTimes(1);
  });

  it("runs the update at once when the browser has no View Transitions", () => {
    const update = vi.fn();
    withViewTransition(update);
    expect(update).toHaveBeenCalledTimes(1);
  });

  it("runs the update at once under reduced motion", () => {
    const { start } = fakeViewTransitions();
    vi.stubGlobal("matchMedia", () => ({ matches: true, addEventListener() {}, removeEventListener() {} }));
    const update = vi.fn();
    withViewTransition(update);
    expect(update).toHaveBeenCalledTimes(1);
    expect(start).not.toHaveBeenCalled();
  });

  it("skips a transition that is still running before starting the next", () => {
    const { started } = fakeViewTransitions();
    withViewTransition(() => {});
    withViewTransition(() => {});
    expect(started).toHaveLength(2);
    expect(started[0].skipTransition).toHaveBeenCalledTimes(1);
    expect(started[1].skipTransition).not.toHaveBeenCalled();
  });

  it("marks the page with the transition's kind while it runs, so CSS can animate that kind alone", async () => {
    let finish!: () => void;
    const finished = new Promise<void>((r) => { finish = r; });
    const start = vi.fn((update: () => void) => ({ skipTransition: vi.fn(), finished, run: update }));
    Object.defineProperty(document, "startViewTransition", { value: start, configurable: true, writable: true });
    withViewTransition(() => {}, { kind: "mode" });
    expect(document.documentElement.dataset.vt).toBe("mode");
    finish();
    await finished; await Promise.resolve(); await Promise.resolve();
    expect(document.documentElement.dataset.vt).toBeUndefined();
  });

  it("leaves the page unmarked for a plain transition and without View Transitions", () => {
    fakeViewTransitions();
    withViewTransition(() => {});
    expect(document.documentElement.dataset.vt).toBeUndefined();
    delete (document as { startViewTransition?: unknown }).startViewTransition;
    withViewTransition(() => {}, { kind: "mode" });
    expect(document.documentElement.dataset.vt).toBeUndefined();
  });
});

describe("foldMotion", () => {
  const section = () => { const el = document.createElement("section"); document.body.append(el); return el; };

  it("marks an opening fold and runs the update at once, then drops the mark", () => {
    vi.useFakeTimers();
    const { start } = fakeViewTransitions();
    const el = section();
    const update = vi.fn(() => expect(el.dataset.fold).toBe("open"));
    foldMotion(el, true, update);
    expect(update).toHaveBeenCalledTimes(1);
    expect(start).not.toHaveBeenCalled();
    vi.advanceTimersByTime(FOLD_MARK_MS);
    expect(el.dataset.fold).toBeUndefined();
    vi.useRealTimers();
  });

  it("closes a fold inside a View Transition of kind fold, naming only that section", () => {
    const { started } = fakeViewTransitions();
    const other = section(); other.dataset.fold = "close";
    const el = section();
    const update = vi.fn();
    foldMotion(el, false, update);
    expect(el.dataset.fold).toBe("close");
    expect(other.dataset.fold).toBeUndefined();
    expect(document.documentElement.dataset.vt).toBe("fold");
    expect(update).not.toHaveBeenCalled();
    started[0].run();
    expect(update).toHaveBeenCalledTimes(1);
  });

  it("just runs the update under reduced motion, unmarked", () => {
    const { start } = fakeViewTransitions();
    vi.stubGlobal("matchMedia", () => ({ matches: true, addEventListener() {}, removeEventListener() {} }));
    const el = section();
    const update = vi.fn();
    foldMotion(el, false, update);
    foldMotion(el, true, update);
    expect(update).toHaveBeenCalledTimes(2);
    expect(start).not.toHaveBeenCalled();
    expect(el.dataset.fold).toBeUndefined();
  });
});

describe("fadeIn (spec 0018 Mode change)", () => {
  it("fades an element in with the Web Animations API", () => {
    const el = document.createElement("main");
    const animate = vi.fn();
    (el as unknown as { animate: typeof animate }).animate = animate;
    fadeIn(el);
    expect(animate).toHaveBeenCalledWith([{ opacity: 0 }, { opacity: 1 }], expect.objectContaining({ duration: MODE_FADE_MS }));
  });
  it("does nothing without element.animate (jsdom) or with no element", () => {
    expect(() => { fadeIn(document.createElement("main")); fadeIn(null); }).not.toThrow();
  });
});
