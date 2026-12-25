"use client";

import { useEffect, useRef, useState } from "react";

const ASK: [number, number] = [0.64, 0.8];
const STORY_AT_ASK = 0.76;
const toStory = (p: number) =>
  p < ASK[0]
    ? (p * STORY_AT_ASK) / ASK[0]
    : p < ASK[1]
    ? STORY_AT_ASK
    : STORY_AT_ASK + ((p - ASK[1]) * (1 - STORY_AT_ASK)) / (1 - ASK[1]);
const askOf = (p: number) =>
  p <= ASK[0] ? 0 : p >= ASK[1] ? 1 : (p - ASK[0]) / (ASK[1] - ASK[0]);
const fromStory = (t: number) =>
  t <= STORY_AT_ASK
    ? (t * ASK[0]) / STORY_AT_ASK
    : ASK[1] + ((t - STORY_AT_ASK) * (1 - ASK[1])) / (1 - STORY_AT_ASK);

const CHAPTERS = [
  {
    from: 0.0,
    to: fromStory(0.18),
    at: fromStory(0.15),
    n: "01",
    label: "Request",
    short: "Request",
    title: "A vague request arrives.",
    body: "It comes in as a chat, half-decided and in a hurry. BriefReady lays it out word for word and marks what is stated, what is vague and what clashes, so everything after can be traced back to these words.",
  },
  {
    from: fromStory(0.18),
    to: fromStory(0.36),
    at: fromStory(0.33),
    n: "02",
    label: "Mask",
    short: "Mask",
    title: "Contact details are masked first.",
    body: "Emails and phone numbers are replaced with EMAIL_1 and PHONE_1 before any text reaches the AI, and restored only on your screen.",
  },
  {
    from: fromStory(0.36),
    to: fromStory(0.58),
    at: fromStory(0.565),
    n: "03",
    label: "Verify quotes",
    short: "Verify",
    title: "No quote, no confirmation.",
    body: "A point is confirmed only when its exact words are found in the request. A claim with nothing to quote is set aside for review, never added to the brief.",
  },
  {
    from: fromStory(0.58),
    to: ASK[0],
    at: fromStory(0.745),
    n: "04",
    label: "Check",
    short: "Check",
    title: "Contradictions stay open.",
    body: "“Live in 3 days” and “a 2-week approval process” cannot both hold. Both sides are shown and held open; BriefReady never picks one for you.",
  },
  {
    from: ASK[0],
    to: ASK[1],
    at: ASK[0] + (ASK[1] - ASK[0]) * 0.62,
    n: "05",
    label: "Questions",
    short: "Ask",
    title: "The questions go back to the client.",
    body: "Every unclear or missing point becomes a plain question. Send them as one WhatsApp message or an email, then paste the reply back in: each change waits for your approval.",
  },
  {
    from: ASK[1],
    to: 1.01,
    at: 0.996,
    n: "06",
    label: "Brief",
    short: "Brief",
    title: "A brief you can send.",
    body: "The brief uses confirmed points only. Everything else reads To be confirmed, until the client answers.",
    cta: "Try it on your request",
  },
];

const PEEK_RANGE: [number, number] = [fromStory(0.31), ASK[0]];
const INSPECT_RANGE: [number, number] = [fromStory(0.42), 1.01];
const deg = (d: number) => (d * Math.PI) / 180;

interface DeskHandle {
  setSize: (w: number, h: number) => void;
  setView: (yaw: number, pitch: number) => void;
  setHover: (id: number) => void;
  setFocus: (id: number) => void;
  setPeek: (on: boolean) => void;
  setLamp: (on: boolean) => void;
  setQuality: (q: string) => void;
  pick: (x: number, y: number) => number;
  inspect: (id: number) => { badge: string; kind: string; quote: string; note: string } | null;
  screenOf: (id: number, out: { x: number; y: number; visible: boolean }) => { x: number; y: number; visible: boolean };
  update: (story: number, ask: number) => void;
  interact: (dt: number, t: number, vel: number) => boolean;
  render: () => void;
  dispose?: () => void;
}

export function DeskStory() {
  const sectionRef = useRef<HTMLElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const fillBarRef = useRef<HTMLSpanElement>(null);
  const popRef = useRef<HTMLDivElement>(null);
  const deskRef = useRef<DeskHandle | null>(null);
  const focusIdRef = useRef(-1);
  const lampOnRef = useRef(true);
  const peekOnRef = useRef(false);
  const kickRef = useRef<() => void>(() => {});

  const [ready, setReady] = useState(false);
  const [staticFallback, setStaticFallback] = useState(false);
  const [loadText, setLoadText] = useState("Setting out the desk…");
  const [activeStep, setActiveStep] = useState(0);
  const [canPeek, setCanPeek] = useState(false);
  const [canInspect, setCanInspect] = useState(false);
  const [lampOn, setLampOn] = useState(true);
  const [peekHeld, setPeekHeld] = useState(false);
  const [popData, setPopData] = useState<{
    badge: string;
    kind: string;
    quote: string;
    note: string;
  } | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    const section = sectionRef.current;
    const stage = stageRef.current;
    const canvas = canvasRef.current;
    if (!section || !stage || !canvas) return;

    // Static fallback for reduced-motion, Data Saver, slow devices, or missing WebGL2
    const nav = navigator as Navigator & {
      deviceMemory?: number;
      connection?: { saveData?: boolean; effectiveType?: string };
    };
    const prefersReduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const saveData = Boolean(nav.connection?.saveData) || /(^|-)2g$/.test(nav.connection?.effectiveType ?? "");
    const lowSpec =
      (typeof nav.deviceMemory === "number" && nav.deviceMemory <= 2) ||
      (typeof nav.hardwareConcurrency === "number" && nav.hardwareConcurrency <= 2);
    let hasWebgl = false;
    try {
      const testCanvas = document.createElement("canvas");
      hasWebgl = Boolean(testCanvas.getContext("webgl2") || testCanvas.getContext("webgl"));
    } catch {
      hasWebgl = false;
    }

    if (prefersReduced || saveData || lowSpec || !hasWebgl) {
      setStaticFallback(true);
      return;
    }

    let cancelled = false;
    let running = false;
    let inView = false;
    let dirtySize = true;
    let target = 0;
    let current = 0;
    let velocity = 0;
    let last = 0;
    let quiet = 0;
    let hoverId = -1;
    let shownChapter = -2;
    let pendingHover: { x: number; y: number } | null = null;
    let drag: { x: number; y: number; moved: boolean } | null = null;
    let suppressClick = false;
    const view = { px: 0, py: 0, dx: 0, dy: 0, yaw: 0, pitch: 0 };
    const sp = { x: 0, y: 0, visible: false };
    const geom = { top: 0, h: 1, vh: 1 };

    const measure = () => {
      const r = section.getBoundingClientRect();
      geom.top = r.top + window.scrollY;
      geom.h = section.offsetHeight;
      geom.vh = window.innerHeight;
    };

    const progress = () => {
      const total = geom.h - geom.vh;
      return total > 0 ? Math.min(1, Math.max(0, (window.scrollY - geom.top) / total)) : 0;
    };

    const placePop = () => {
      const desk = deskRef.current;
      const pop = popRef.current;
      if (focusIdRef.current < 0 || !desk || !pop) return;
      desk.screenOf(focusIdRef.current, sp);
      const sw = stage.clientWidth;
      const sh = stage.clientHeight;
      const pw = pop.offsetWidth || 320;
      const ph = pop.offsetHeight || 160;
      let x = (sp.x * 0.5 + 0.5) * sw + 24;
      let y = (-sp.y * 0.5 + 0.5) * sh - ph / 2;
      if (x + pw > sw - 12) x = (sp.x * 0.5 + 0.5) * sw - pw - 24;
      x = Math.max(12, Math.min(sw - pw - 12, x));
      y = Math.max(76, Math.min(sh - ph - 64, y));
      pop.style.transform = `translate(${Math.round(x)}px, ${Math.round(y)}px)`;
    };

    const updateCaptions = (p: number) => {
      const active = CHAPTERS.findIndex((c) => p >= c.from && p < c.to);
      if (active !== -1 && active !== shownChapter) {
        shownChapter = active;
        setActiveStep(active);
      }
      if (fillBarRef.current) {
        fillBarRef.current.style.transform = `scaleX(${p})`;
      }
      const pk = p > PEEK_RANGE[0] && p < PEEK_RANGE[1];
      setCanPeek((prev) => (prev === pk ? prev : pk));
      if (!pk && deskRef.current && peekOnRef.current) {
        peekOnRef.current = false;
        setPeekHeld(false);
        deskRef.current.setPeek(false);
      }
      const ins = p > INSPECT_RANGE[0] && p < INSPECT_RANGE[1] && !(p > ASK[0] && p < ASK[1]);
      setCanInspect((prev) => (prev === ins ? prev : ins));
      if (!ins && focusIdRef.current >= 0) {
        focusIdRef.current = -1;
        deskRef.current?.setFocus(-1);
        setPopData(null);
      }
    };

    const resize = () => {
      const desk = deskRef.current;
      if (!desk) return;
      const w = canvas.clientWidth;
      const h = canvas.clientHeight;
      if (w && h) desk.setSize(w, h);
      dirtySize = false;
    };

    const shouldRun = () => !document.hidden && inView;

    const tick = (now: number) => {
      const raw = last ? (now - last) / 1000 : 1 / 60;
      const dt = Math.min(0.1, raw);
      last = now;
      const prev = current;
      target = progress();
      current += (target - current) * Math.min(1, dt * 4);
      if (Math.abs(target - current) < 0.0002) current = target;
      velocity += ((current - prev) / dt - velocity) * Math.min(1, dt * 6);
      updateCaptions(current);

      const desk = deskRef.current;
      if (desk) {
        if (dirtySize) resize();
        const kv = Math.min(1, dt * 6);
        view.yaw += (view.px + view.dx - view.yaw) * kv;
        view.pitch += (view.py + view.dy - view.pitch) * kv;
        desk.setView(view.yaw, view.pitch);
        if (pendingHover && !drag) {
          const id = current > INSPECT_RANGE[0] ? desk.pick(pendingHover.x, pendingHover.y) : -1;
          pendingHover = null;
          if (id !== hoverId) {
            hoverId = id;
            desk.setHover(id);
            canvas.style.cursor = id >= 0 ? "pointer" : "";
          }
        }
        desk.update(toStory(current), askOf(current));
        const easing = desk.interact(dt, now / 1000, velocity);
        desk.render();
        const settled =
          !easing &&
          !drag &&
          current === target &&
          Math.abs(velocity) < 0.002 &&
          !pendingHover &&
          Math.abs(view.px + view.dx - view.yaw) < 1e-4 &&
          Math.abs(view.py + view.dy - view.pitch) < 1e-4;
        quiet = settled ? quiet + 1 : 0;
        if (focusIdRef.current >= 0) placePop();
      }
      if (shouldRun() && quiet < 3) requestAnimationFrame(tick);
      else {
        running = false;
        last = 0;
      }
    };

    const kick = () => {
      quiet = 0;
      if (!running && shouldRun()) {
        running = true;
        requestAnimationFrame(tick);
      }
    };
    kickRef.current = kick;

    const loadScene = async () => {
      if (deskRef.current) return;
      try {
        // Native browser ES module import using the importmap for "three"
        const importFn = new Function("url", "return import(url)");
        const mod = (await importFn("/desk3d-scene.js")) as {
          createDesk: (opts: {
            canvas: HTMLCanvasElement;
            quality: "high" | "lite";
            onProgress?: (f: number) => void;
          }) => Promise<DeskHandle>;
        };
        const coarse = window.matchMedia("(max-width: 760px), (pointer: coarse)").matches;
        const created = await mod.createDesk({
          canvas,
          quality: coarse ? "lite" : "high",
          onProgress: (f) => {
            if (!cancelled) setLoadText(`Setting out the desk… ${Math.round(f * 100)}%`);
          },
        });
        if (cancelled) {
          created.dispose?.();
          return;
        }
        deskRef.current = created;
        created.setLamp(lampOnRef.current);
        setReady(true);
        dirtySize = true;
        measure();
        current = target = progress();
        updateCaptions(current);
        kick();
      } catch (e) {
        if (!cancelled) {
          setErrorMsg(e instanceof Error ? e.message : "Could not initialize WebGL 3D desk.");
        }
      }
    };

    // Pointer interaction (parallax, drag orbit, card hover/click)
    const ndcOf = (e: PointerEvent | MouseEvent) => {
      const r = canvas.getBoundingClientRect();
      return {
        x: ((e.clientX - r.left) / r.width) * 2 - 1,
        y: -((e.clientY - r.top) / r.height) * 2 + 1,
      };
    };

    const onMove = (e: PointerEvent) => {
      if (e.pointerType !== "mouse") return;
      const n = ndcOf(e);
      view.px = n.x * deg(2);
      view.py = n.y * deg(1.2);
      if (drag) {
        const dx = e.clientX - drag.x;
        const dy = e.clientY - drag.y;
        if (Math.abs(dx) + Math.abs(dy) > 5) drag.moved = true;
        view.dx = Math.max(-deg(18), Math.min(deg(18), -dx * 0.006));
        view.dy = Math.max(-deg(10), Math.min(deg(10), dy * 0.004));
      } else {
        pendingHover = n;
      }
      kick();
    };
    const onLeave = () => {
      view.px = view.py = 0;
      pendingHover = null;
      hoverId = -1;
      deskRef.current?.setHover(-1);
      canvas.style.cursor = "";
      kick();
    };
    const onDown = (e: PointerEvent) => {
      if (e.pointerType !== "mouse" || e.button !== 0) return;
      drag = { x: e.clientX, y: e.clientY, moved: false };
      canvas.setPointerCapture?.(e.pointerId);
      canvas.classList.add("is-dragging");
    };
    const onUp = () => {
      if (!drag) return;
      suppressClick = drag.moved;
      drag = null;
      view.dx = view.dy = 0;
      canvas.classList.remove("is-dragging");
      kick();
    };
    const onClick = (e: MouseEvent) => {
      const desk = deskRef.current;
      if (!desk) return;
      if (suppressClick) {
        suppressClick = false;
        return;
      }
      const n = ndcOf(e);
      const id = desk.pick(n.x, n.y);
      if (id >= 0 && current > INSPECT_RANGE[0]) {
        const info = desk.inspect(id);
        if (info) {
          focusIdRef.current = id;
          desk.setFocus(id);
          setPopData(info);
          requestAnimationFrame(placePop);
          kick();
          return;
        }
      }
      focusIdRef.current = -1;
      desk.setFocus(-1);
      setPopData(null);
      kick();
    };

    const onScroll = () => kick();
    const onResize = () => {
      measure();
      dirtySize = true;
      kick();
    };
    const onEsc = (e: KeyboardEvent) => {
      if (e.key === "Escape" && focusIdRef.current >= 0) {
        focusIdRef.current = -1;
        deskRef.current?.setFocus(-1);
        setPopData(null);
        kick();
      }
    };

    const io = new IntersectionObserver(
      (entries) => {
        const vis = entries.some((en) => en.isIntersecting);
        inView = vis;
        if (vis) {
          measure();
          void loadScene();
          kick();
        }
      },
      { rootMargin: "450px 0px" }
    );
    io.observe(section);

    measure();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onResize, { passive: true });
    document.addEventListener("keydown", onEsc);
    canvas.addEventListener("pointermove", onMove);
    canvas.addEventListener("pointerleave", onLeave);
    canvas.addEventListener("pointerdown", onDown);
    canvas.addEventListener("pointerup", onUp);
    canvas.addEventListener("pointercancel", onUp);
    canvas.addEventListener("click", onClick);

    // Lazy-load the 3D scene ONLY when approaching viewport (after main content renders)
    return () => {
      cancelled = true;
      io.disconnect();
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onResize);
      document.removeEventListener("keydown", onEsc);
      canvas.removeEventListener("pointermove", onMove);
      canvas.removeEventListener("pointerleave", onLeave);
      canvas.removeEventListener("pointerdown", onDown);
      canvas.removeEventListener("pointerup", onUp);
      canvas.removeEventListener("pointercancel", onUp);
      canvas.removeEventListener("click", onClick);
      deskRef.current?.dispose?.();
      deskRef.current = null;
    };
  }, []);

  function scrollToChapter(p: number) {
    const section = sectionRef.current;
    if (!section) return;
    focusIdRef.current = -1;
    deskRef.current?.setFocus(-1);
    setPopData(null);
    const top = section.getBoundingClientRect().top + window.scrollY;
    const total = section.offsetHeight - window.innerHeight;
    window.scrollTo({ top: top + p * total, behavior: "smooth" });
  }

  function inspectNext() {
    const desk = deskRef.current;
    if (!desk) return;
    const out = { x: 0, y: 0, visible: false };
    for (let k = 1; k <= 8; k += 1) {
      const id = ((focusIdRef.current < 0 ? -1 : focusIdRef.current) + k) % 8;
      const s = desk.screenOf(id, out);
      if (s.visible) {
        const info = desk.inspect(id);
        if (info) {
          focusIdRef.current = id;
          desk.setFocus(id);
          setPopData(info);
          kickRef.current();
          return;
        }
      }
    }
  }

  function setPeek(on: boolean) {
    if (!canPeek) return;
    peekOnRef.current = on;
    setPeekHeld(on);
    deskRef.current?.setPeek(on);
    kickRef.current();
  }

  function toggleLamp() {
    const next = !lampOn;
    lampOnRef.current = next;
    setLampOn(next);
    deskRef.current?.setLamp(next);
    kickRef.current();
  }

  if (staticFallback) {
    return (
      <section
        id="desk-story"
        aria-label="How BriefReady turns a request into a brief"
        className="border-y border-[#c8a15a] bg-[#14100c] py-16 text-[#f4ede0]"
      >
        <div className="mx-auto max-w-[1240px] px-4 sm:px-6">
          <p className="font-mono text-[11px] font-semibold uppercase tracking-[0.14em] text-[#e5b869]">
            How it works (static view)
          </p>
          <h2 className="mt-2 font-display text-[2.1rem] leading-tight sm:text-[2.6rem]">
            From vague client message to verified brief
          </h2>
          <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {CHAPTERS.map((c) => (
              <article
                key={c.n}
                className="rounded-[12px] border border-[#e5b869]/25 bg-[#1e1812] p-5"
              >
                <p className="font-mono text-[11px] text-[#e5b869]">
                  {c.n} / 06 · {c.label}
                </p>
                <h3 className="mt-2 font-display text-[1.35rem] leading-snug text-[#f4ede0]">
                  {c.title}
                </h3>
                <p className="mt-2 text-[14px] leading-relaxed text-[#d9cfbf]">{c.body}</p>
              </article>
            ))}
          </div>
        </div>
      </section>
    );
  }

  return (
    <section
      ref={sectionRef}
      id="desk-story"
      aria-label="How BriefReady turns a request into a brief"
      className={`br-desk ${ready ? "is-ready" : ""}`}
    >
      <div ref={stageRef} className="br-desk-stage">
        <canvas
          ref={canvasRef}
          className={`br-desk-canvas ${ready ? "is-ready" : ""}`}
          aria-hidden="true"
        />

        {!ready && (
          <div className="br-desk-loading">
            {errorMsg ? `3D desk unavailable (${errorMsg})` : loadText}
          </div>
        )}

        {/* Step bar pill (exact match) */}
        <nav className="br-desk-steps" aria-label="Walkthrough steps">
          {CHAPTERS.map((c, i) => {
            const on = i === activeStep;
            const done = i < activeStep;
            return (
              <button
                key={c.n}
                type="button"
                onClick={() => scrollToChapter(c.at)}
                aria-current={on ? "step" : undefined}
                className={`br-desk-step ${on ? "is-on" : ""} ${done ? "is-done" : ""}`}
              >
                <span className="br-sr">Step </span>
                <span className="n">{c.n}</span>
                <span className="l-full">{c.label}</span>
                <span className="l-short" aria-hidden="true">
                  {c.short}
                </span>
              </button>
            );
          })}
        </nav>

        {/* Bottom tools: Inspect next, Hold to peek, Lamp on/off */}
        <div className="br-desk-tools">
          <button
            type="button"
            disabled={!canInspect}
            onClick={inspectNext}
            className={`br-desk-tool br-desk-inspect ${!canInspect ? "is-off" : ""}`}
          >
            Click a card, or inspect the next
          </button>

          <button
            type="button"
            disabled={!canPeek}
            onPointerDown={(e) => {
              e.preventDefault();
              setPeek(true);
            }}
            onPointerUp={() => setPeek(false)}
            onPointerCancel={() => setPeek(false)}
            onPointerLeave={() => setPeek(false)}
            className={`br-desk-tool br-desk-peek ${!canPeek ? "is-off" : ""} ${
              peekHeld ? "is-held" : ""
            }`}
            aria-label="Hold to peek under the redaction"
          >
            <span className="k">Hold to peek</span>
            <span className="v">Redacted</span>
          </button>

          <button
            type="button"
            onClick={toggleLamp}
            aria-pressed={lampOn}
            className="br-desk-tool br-desk-lamp"
          >
            {lampOn ? "Lamp on" : "Lamp off"}
          </button>
        </div>

        {/* Golden bottom progress hairline */}
        <div className="br-desk-progress" aria-hidden="true">
          <span ref={fillBarRef} />
        </div>

        {/* Chapter captions */}
        {CHAPTERS.map((c, i) => {
          const on = i === activeStep;
          return (
            <article
              key={c.n}
              className={`br-desk-cap ${on ? "is-on" : ""}`}
              aria-hidden={!on}
            >
              <p className="br-desk-num">
                {c.n} / 06
              </p>
              <h3>{c.title}</h3>
              <p className="br-desk-body">{c.body}</p>
              {c.cta && (
                <button
                  type="button"
                  className="br-desk-cta"
                  onClick={() => {
                    window.scrollTo({ top: 0, behavior: "smooth" });
                    setTimeout(() => document.getElementById("request")?.focus({ preventScroll: true }), 450);
                  }}
                >
                  {c.cta}
                </button>
              )}
            </article>
          );
        })}

        {/* Card inspection popover */}
        <div
          ref={popRef}
          className="br-desk-pop"
          role="dialog"
          aria-label="Card details"
          hidden={!popData}
        >
          {popData && (
            <>
              <p className="br-desk-pop-badge" data-kind={popData.kind}>
                {popData.badge}
              </p>
              <p className="br-desk-pop-quote">“{popData.quote}”</p>
              <p className="br-desk-pop-note">{popData.note}</p>
              <button
                type="button"
                className="br-desk-pop-close"
                onClick={() => {
                  focusIdRef.current = -1;
                  deskRef.current?.setFocus(-1);
                  setPopData(null);
                  kickRef.current();
                }}
              >
                Close
              </button>
            </>
          )}
        </div>
      </div>
    </section>
  );
}
