"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { BoardData, Cell } from "@/lib/board";
import type { Mix } from "@/lib/mix";

/**
 * The family photograph: everyone cut out of their own preview and stood on one floor. Changing the
 * design changes the clothes and leaves the people where they are, so the difference is what you see.
 */

type Design = BoardData["designs"][number];
interface Figure { img: HTMLImageElement; cropped: boolean }

const TALL = 820;
const PITCH = 262;
const SIDE = 215;
const TOP = 95;
const ONE_ROW = 7;
/** Canvas pixels for each unit above. Enough for a phone held close, or a print the size of a hand. */
const SHARP = 1.5;

/** Where each person stands. Depends only on how many there are, so nobody moves when the design changes. */
function places(n: number) {
  const front = n <= ONE_ROW ? n : Math.ceil(n / 2);
  const width = Math.max(1450, PITCH * (front - 1) + SIDE * 2);
  const row = (count: number, y: number) => Array.from({ length: count }, (_, i) => ({ x: width / 2 + (i - (count - 1) / 2) * PITCH, top: y }));
  const back = row(n - front, TOP);
  return { width, spots: [...back, ...row(front, back.length ? TOP + 230 : TOP)], back: back.length };
}

function paint(canvas: HTMLCanvasElement, figures: (Figure | null)[]) {
  const { width, spots, back } = places(figures.length);
  const wide = figures.flatMap((f) => (f && !f.cropped ? [(TALL * f.img.naturalWidth) / f.img.naturalHeight] : [])).sort((a, b) => a - b);
  const usual = wide[wide.length >> 1] ?? 380;
  const floor = spots[spots.length - 1]!.top + TALL;
  const drawn = figures.map((f, i) => {
    if (!f) return null;
    const ratio = f.img.naturalHeight / f.img.naturalWidth;
    // Somebody cut off at the knee is matched by width: stretched to full height she would be a giant.
    const h = f.cropped ? Math.min(TALL, usual * ratio) : TALL;
    return { img: f.img, w: h / ratio, h, ...spots[i]!, cropped: f.cropped && h < TALL };
  });
  // Then the frame closes above the shortest crop, the way a photographer would step in.
  const crops = drawn.flatMap((d) => (d?.cropped ? [d.top + d.h - 3] : []));
  const height = crops.length ? Math.max(spots[spots.length - 1]!.top + TALL * 0.5, Math.min(...crops)) : floor + 75;

  canvas.width = Math.round(width * SHARP);
  canvas.height = Math.round(height * SHARP);
  const c = canvas.getContext("2d")!;
  c.scale(SHARP, SHARP);
  const wall = c.createRadialGradient(width / 2, height * 0.38, 0, width / 2, height * 0.45, Math.max(width * 0.62, height * 0.8));
  wall.addColorStop(0, "#dcd6cc");
  wall.addColorStop(1, "#a59c91");
  c.fillStyle = wall;
  c.fillRect(0, 0, width, height);
  const ground = c.createLinearGradient(0, floor - 190, 0, floor + 75);
  ground.addColorStop(0, "rgb(120 108 98 / 0)");
  ground.addColorStop(1, "rgb(120 108 98 / 0.35)");
  c.fillStyle = ground;
  c.fillRect(0, 0, width, height);

  // Back row first, and the edges before the middle, so the middle stands in front.
  const order = drawn.map((_, i) => i).sort((a, b) => Number(a >= back) - Number(b >= back) || Math.abs(spots[b]!.x - width / 2) - Math.abs(spots[a]!.x - width / 2));
  for (const i of order) {
    const d = drawn[i];
    if (!d) continue;
    const foot = d.top + d.h;
    if (!d.cropped) for (const [rx, ry, dark] of [[0.62, 34, 0.22], [0.4, 15, 0.42]] as const) {
      c.save();
      c.translate(d.x, foot - 8);
      c.scale(d.w * rx, ry);
      const s = c.createRadialGradient(0, 0, 0, 0, 0, 1);
      s.addColorStop(0, `rgb(38 26 30 / ${dark})`);
      s.addColorStop(1, "rgb(38 26 30 / 0)");
      c.fillStyle = s;
      c.fillRect(-1, -1, 2, 2);
      c.restore();
    }
    c.drawImage(d.img, d.x - d.w / 2, d.top, d.w, d.h);
  }
}

const loaded = new Map<string, Promise<HTMLImageElement | null>>();
function load(src: string) {
  let p = loaded.get(src);
  if (!p) {
    p = new Promise((resolve) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => { loaded.delete(src); resolve(null); };
      img.src = src;
    });
    loaded.set(src, p);
  }
  return p;
}

export const canStand = (c: Cell) => c.status === "done" && (c.cut === "ready" || c.cut === "cropped");

/** One design on everybody, or a mix where each person has their own. */
export type Look = { kind: "one"; design: Design } | { kind: "mix"; mix: Mix };

export function Together({ data, look, setLook, suggest, cell, cutSrc, onOpen, onSwap, choose, choosing }: {
  data: BoardData; look: Look; setLook: (id: string | "mix") => void;
  /** The fairest way to dress them, when she may see what people said. */
  suggest?: Mix | null; onSwap?: (member: string) => void; cell: (m: string, d: string) => Cell; cutSrc: (c: Cell) => string;
  onOpen: (member: string) => void; choose?: () => void; choosing?: boolean;
}) {
  const designs = data.designs.filter((d) => !d.ruledOut && data.members.some((m) => canStand(cell(m.id, d.id))));
  // Somebody whose preview is still coming already has a place, so the picture fills in and nobody shifts.
  const coming = (c: Cell) => c.status === "queued" || c.status === "rendering" || (c.status === "done" && !c.cut && data.cutting);
  const people = data.members.filter((m) => data.designs.some((d) => !d.ruledOut && (canStand(cell(m.id, d.id)) || coming(cell(m.id, d.id)))));
  const mix = look.kind === "mix" ? look.mix : null;
  const named = (id: string) => data.designs.find((d) => d.id === id)?.name ?? "";
  const wears = (m: string) => (look.kind === "one" ? look.design.id : (look.mix.wear[m] ?? look.mix.designs[0]!));
  const worn = (m: string) => cell(m, wears(m));
  const list = (words: string[]) => (words.length < 2 ? words.join("") : `${words.slice(0, -1).join(", ")} and ${words.at(-1)}`);
  const label = mix ? list(mix.designs.map((id, i) => (i ? named(id).toLowerCase() : named(id)))) : look.kind === "one" ? look.design.name : "";
  const figuresFor = (at: (m: string) => string) => people.map((m) => { const c = cell(m.id, at(m.id)); return canStand(c) ? { src: cutSrc(c), cropped: c.cut === "cropped" } : null; });
  const want = JSON.stringify(figuresFor(wears));
  const others = JSON.stringify(designs.flatMap((d) => figuresFor(() => d.id).flatMap((f) => f?.src ?? [])));

  const canvas = useRef<HTMLCanvasElement>(null);
  const showing = useRef<HTMLCanvasElement | null>(null);
  const [canShare, setCanShare] = useState(false);
  const [note, setNote] = useState("");
  useEffect(() => {
    setCanShare(Boolean(navigator.canShare?.({ files: [new File([""], "a.jpg", { type: "image/jpeg" })] })) && matchMedia("(pointer: coarse)").matches);
  }, []);

  const build = useCallback(async (json: string) => {
    const list = JSON.parse(json) as ({ src: string; cropped: boolean } | null)[];
    const figures = await Promise.all(list.map(async (f) => { const img = f && (await load(f.src)); return img ? { img, cropped: f.cropped } : null; }));
    const next = document.createElement("canvas");
    paint(next, figures);
    return next;
  }, []);

  useEffect(() => {
    let live = true, frame = 0;
    void build(want).then((next) => {
      const c = canvas.current;
      if (!live || !c) return;
      const old = showing.current;
      showing.current = next;
      c.width = next.width;
      c.height = next.height;
      const x = c.getContext("2d")!;
      const same = old && old.width === next.width && !matchMedia("(prefers-reduced-motion: reduce)").matches;
      const start = performance.now();
      const tick = (now: number) => {
        const t = same ? Math.min(1, Math.max(0, (now - start) / 450)) : 1;
        x.globalAlpha = 1;
        if (t < 1) x.drawImage(old!, 0, 0);
        x.globalAlpha = t;
        x.drawImage(next, 0, 0);
        if (t < 1) frame = requestAnimationFrame(tick);
      };
      tick(start);
    });
    return () => { live = false; cancelAnimationFrame(frame); };
  }, [want, build]);
  useEffect(() => { for (const src of JSON.parse(others) as string[]) void load(src); }, [others]);

  async function picture() {
    // Only the people who are in it, closed up: a gap means nothing to somebody who gets just the picture.
    const photo = await build(JSON.stringify((JSON.parse(want) as unknown[]).filter(Boolean)));
    await Promise.all([document.fonts.load('60px "Rozha One"'), document.fonts.load('30px "Hind"')]).catch(() => {});
    const out = document.createElement("canvas");
    const w = photo.width, band = Math.round(200 * SHARP);
    out.width = w;
    out.height = photo.height + band;
    const c = out.getContext("2d")!;
    c.fillStyle = "#fff";
    c.fillRect(0, 0, out.width, out.height);
    c.drawImage(photo, 0, 0);
    const y = photo.height, u = SHARP;
    c.fillStyle = "#1d5a43";
    c.fillRect(0, y, w, 15 * u);
    c.fillStyle = "#e2a11b";
    for (let i = 0; i * 20 * u < w; i++) { c.beginPath(); c.moveTo(i * 20 * u, y + 11 * u); c.lineTo((i + 0.5) * 20 * u, y); c.lineTo((i + 1) * 20 * u, y + 11 * u); c.fill(); }
    c.fillStyle = "#ae1347";
    c.fillRect(0, y + 11 * u, w, 5 * u);
    const line = (text: string, px: number, face: string, colour: string, at: number) => {
      let size = px * u;
      do c.font = `${size}px ${face}`; while (c.measureText(text).width > w - 100 * u && (size -= 2) > 14);
      c.fillStyle = colour;
      c.fillText(text, 50 * u, y + at * u);
    };
    line(data.name, 56, '"Rozha One", Georgia, serif', "#241a2b", 82);
    line(label, 34, "Hind, sans-serif", "#241a2b", 126);
    line("AI-generated try-on. Each person was made separately, so heights and sizes are not real.", 25, "Hind, sans-serif", "#675d6e", 170);
    const blob = await new Promise<Blob | null>((r) => out.toBlob(r, "image/jpeg", 0.9));
    if (!blob) throw new Error();
    return new File([blob], `${data.name} - ${label}.jpg`.replace(/[\\/:*?"<>|]/g, ""), { type: "image/jpeg" });
  }

  async function give(how: "share" | "save") {
    setNote("");
    try {
      const file = await picture();
      if (how === "share") return await navigator.share({ files: [file], text: `${data.name}: everyone in the ${label.toLowerCase()}` });
      const a = document.createElement("a");
      a.href = URL.createObjectURL(file);
      a.download = file.name;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
      setNote("Picture saved.");
    } catch (e) {
      if ((e as Error).name !== "AbortError") setNote("The picture couldn't be made. Try again.");
    }
  }

  const layout = useMemo(() => places(people.length), [people.length]);
  const inIt = people.filter((m) => canStand(worn(m.id)));
  const waiting = data.members.length - inIt.length;
  const apart = data.members.filter((m) => worn(m.id).cut === "none").map((m) => m.name);
  const oneRow = layout.back === 0;

  return (
    <section aria-labelledby="together" className="mb-10 scroll-mt-4" id="photo">
      <h2 id="together" className="font-display !text-2xl !font-normal">{mix && mix.designs.length > 1 ? "Alike, not identical" : `Everyone in the ${label.toLowerCase()}`}</h2>
      {(designs.length > 1 || mix) && (
        <div className="mt-3 flex flex-wrap gap-2" role="group" aria-label="Change the outfit"
          onKeyDown={(e) => {
            const by = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
            if (!by) return;
            const tabs = Array.from(e.currentTarget.querySelectorAll("button"));
            const next = tabs[(tabs.findIndex((b) => b.getAttribute("aria-pressed") === "true") + by + tabs.length) % tabs.length];
            next?.click();
            next?.focus();
          }}>
          {designs.map((d) => (
            <button key={d.id} className={`btn btn-small ${!mix && look.kind === "one" && d.id === look.design.id ? "border-ink bg-ink text-white hover:bg-ink" : ""}`}
              aria-pressed={look.kind === "one" && d.id === look.design.id} onClick={() => setLook(d.id)}>
              {d.name}{data.chosenDesignId === d.id && !Object.keys(data.chosenWear).length && " (chosen)"}
            </button>
          ))}
          {(mix || onSwap || Object.keys(data.chosenWear).length > 0) && (
            <button className={`btn btn-small ${mix ? "border-ink bg-ink text-white hover:bg-ink" : ""}`} aria-pressed={Boolean(mix)} onClick={() => setLook("mix")}>
              A mix{Object.keys(data.chosenWear).length > 0 && " (chosen)"}
            </button>
          )}
        </div>
      )}
      <figure className="mt-3">
        <div className="relative overflow-hidden bg-[#b9b1a6]">
          <canvas ref={canvas} className="block w-full" style={{ aspectRatio: "auto" }} role="img" width={layout.width} height={TOP + TALL + 75}
            aria-label={`AI-generated picture of ${inIt.map((m) => m.name).join(", ")} standing together in the ${label}`} />
          {oneRow && people.map((m, i) => canStand(worn(m.id)) && (
            <button key={m.id} className="absolute inset-y-0 focus-visible:!-outline-offset-4" aria-label={mix && onSwap ? `Change what ${m.name} wears, now the ${named(wears(m.id))}` : `Look closer at ${m.name}`}
              onClick={() => (mix && onSwap ? onSwap(m.id) : onOpen(m.id))}
              style={{ left: `${((layout.spots[i]!.x - PITCH / 2) / layout.width) * 100}%`, width: `${(PITCH / layout.width) * 100}%` }} />
          ))}
        </div>
        {oneRow ? (
          <div aria-hidden className={`relative ${mix ? "h-[4.5rem] sm:h-11" : "h-6"} text-center text-xs font-medium sm:text-sm`}>
            {people.map((m, i) => (
              <span key={m.id} className={`absolute px-0.5 pt-1 ${canStand(worn(m.id)) ? "" : "text-soft"}`}
                style={{ left: `${((layout.spots[i]!.x - PITCH / 2) / layout.width) * 100}%`, width: `${(PITCH / layout.width) * 100}%` }}><span className="block truncate">{m.name}</span>{mix && <span className="line-clamp-3 font-normal leading-tight text-soft sm:line-clamp-1">{named(wears(m.id))}</span>}</span>
            ))}
          </div>
        ) : (
          <p className="pt-1 text-sm">Back row: {people.slice(0, layout.back).map((m) => m.name).join(", ")}. Front row: {people.slice(layout.back).map((m) => m.name).join(", ")}.</p>
        )}
        <figcaption className="hint mt-2">
          AI-generated try-on. Each person was made separately, so heights and sizes are not real.
          {waiting - apart.length > 0 && ` ${inIt.length} of ${data.members.length} are in the picture so far.`}
          {apart.length > 0 && ` ${apart.join(" and ")} couldn't be separated from the background, so look for them below.`}
        </figcaption>
      </figure>
      {data.organizer && !data.chosenDesignId && <Verdict {...{ data, look, suggest, cell, named, list, setLook }} />}
      <div className="mt-3 flex flex-wrap items-center gap-3">
        {choose && !data.chosenDesignId && <button className="btn btn-main" disabled={choosing} onClick={choose}>{mix && mix.designs.length > 1 ? "Choose this mix" : "Choose this design"}</button>}
        {canShare && <button className="btn" onClick={() => give("share")}>Send this picture</button>}
        <button className="btn" onClick={() => give("save")}>Save this picture</button>
        <span role="status" className="text-sm text-soft">{note}</span>
      </div>
      {data.organizer && <p className="hint mt-2">A picture you send stays with whoever gets it, even if someone here deletes their photo later.</p>}
    </section>
  );
}

/** What people said about what they have on in this picture, and a way out when somebody said no. */
function Verdict({ data, look, suggest, cell, named, list, setLook }: {
  data: BoardData; look: Look; suggest?: Mix | null; cell: (m: string, d: string) => Cell;
  named: (id: string) => string; list: (words: string[]) => string; setLook: (id: string | "mix") => void;
}) {
  const who = (ids: string[]) => list(data.members.filter((m) => ids.includes(m.id)).map((m) => m.name));
  if (look.kind === "mix") {
    const { designs, against, unasked, wear } = look.mix;
    const parts = designs.map((d) => `${Object.values(wear).filter((x) => x === d).length} in the ${named(d).toLowerCase()}`);
    return (
      <div className="mt-3 max-w-prose rounded-md bg-cloth px-4 py-3">
        <p className="font-medium">{list(parts)}.</p>
        <p>
          {against.length > 0 ? <span className="text-rust">{who(against)} said no to what they have on. </span>
            : unasked.length === 0 ? "Everyone said yes to what they have on. "
            : Object.keys(wear).length > unasked.length ? "Nobody said no to what they have on. " : ""}
          {unasked.length > 0 && `${who(unasked)} ${unasked.length === 1 ? "hasn't" : "haven't"} said yet.`}
        </p>
        <p className="hint mt-1">Tap someone in the picture to change what they wear. It uses previews you already have, so it costs nothing.</p>
      </div>
    );
  }
  const no = data.members.filter((m) => cell(m.id, look.design.id).says?.verdict === "no").map((m) => m.id);
  if (no.length === 0) return null;
  const better = suggest && suggest.against.length < no.length ? suggest : null;
  return (
    <div className="mt-3 max-w-prose rounded-md bg-rust/10 px-4 py-3">
      <p><strong className="font-semibold text-rust">{who(no)} told you they wouldn't wear this.</strong>{!better && " There's no preview they said yes to, so try another design or talk to them."}</p>
      {better && (
        <button className="btn mt-2" onClick={() => setLook(better.designs.length > 1 ? "mix" : better.designs[0]!)}>
          {better.against.length > 0 ? "Show the mix with the fewest noes" : better.designs.length > 1 ? "Show a mix nobody said no to" : `Show the ${named(better.designs[0]!).toLowerCase()}: nobody said no to it`}
        </button>
      )}
    </div>
  );
}
