/**
 * The fairest way to dress a group: as few designs as possible, with nobody in something they said
 * no to. A vote can't do this. It picks one winner and the person who hated it still has to wear it.
 */
export type Feeling = "yes" | "no" | "unasked";
export interface Mix {
  wear: Record<string, string>;
  /** Used in this mix, the most worn first. */
  designs: string[];
  /** Wearing something they said no to, because they said no to everything they have a preview in. */
  against: string[];
  /** Haven't said what they think of what they'd wear. */
  unasked: string[];
}

/** `feel` answers null when that person has no preview in that design. People with no preview at all are left out. */
export function fairestMix(people: string[], designs: string[], feel: (person: string, design: string) => Feeling | null): Mix | null {
  const seen = people.filter((p) => designs.some((d) => feel(p, d)));
  if (seen.length === 0) return null;
  let best: { mix: Mix; score: number[] } | undefined;
  // Every order of every subset. With three designs that is fifteen, so there is no need to be clever.
  for (const order of orders(designs)) {
    const wear: Record<string, string> = {};
    let ok = true;
    for (const p of seen) {
      const d = order.find((x) => feel(p, x) && feel(p, x) !== "no") ?? order.find((x) => feel(p, x));
      if (!d) { ok = false; break; }
      wear[p] = d;
    }
    if (!ok) continue;
    const mix = describe(wear, feel);
    if (mix.designs.length < order.length) continue; // the same as a shorter order
    const biggest = seen.filter((p) => wear[p] === mix.designs[0]).length;
    const glad = seen.filter((p) => feel(p, wear[p]!) === "yes").length;
    const score = [mix.against.length, mix.designs.length, -biggest, -glad];
    if (!best || less(score, best.score)) best = { mix, score };
  }
  return best?.mix ?? null;
}

export function describe(wear: Record<string, string>, feel: (person: string, design: string) => Feeling | null): Mix {
  const count = new Map<string, number>();
  for (const d of Object.values(wear)) count.set(d, (count.get(d) ?? 0) + 1);
  const people = Object.keys(wear);
  return {
    wear, designs: [...count.keys()].sort((a, b) => count.get(b)! - count.get(a)!),
    against: people.filter((p) => feel(p, wear[p]!) === "no"),
    unasked: people.filter((p) => feel(p, wear[p]!) === "unasked"),
  };
}

function* orders(rest: string[], head: string[] = []): Generator<string[]> {
  if (head.length) yield head;
  for (const d of rest) yield* orders(rest.filter((x) => x !== d), [...head, d]);
}
const less = (a: number[], b: number[]) => { for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return a[i]! < b[i]!; return false; };
