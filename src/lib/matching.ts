// Deterministic matching of typed or scanned text against the verified medicine list.
// No generative step: a medicine is only ever returned if it exists in the list.

export interface MedicineLite {
  id: string;
  name: string;
  brand: string;
  generic_name: string;
  composition: string;
  strength: string;
  dosage_form: string;
  category: string;
  requires_prescription: boolean;
}

export function normalize(s: string): string {
  return s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

function bigrams(s: string): string[] {
  const t = s.replace(/\s+/g, "");
  const out: string[] = [];
  for (let i = 0; i < t.length - 1; i++) out.push(t.slice(i, i + 2));
  return out;
}

function dice(a: string, b: string): number {
  const A = bigrams(a);
  const B = bigrams(b);
  if (A.length === 0 || B.length === 0) return 0;
  const counts = new Map<string, number>();
  for (const g of A) counts.set(g, (counts.get(g) ?? 0) + 1);
  let hits = 0;
  for (const g of B) {
    const c = counts.get(g) ?? 0;
    if (c > 0) {
      hits++;
      counts.set(g, c - 1);
    }
  }
  return (2 * hits) / (A.length + B.length);
}

function levenshtein(a: string, b: string): number {
  if (a === b) return 0;
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      cur.push(Math.min((prev[j] ?? 0) + 1, (cur[j - 1] ?? 0) + 1, (prev[j - 1] ?? 0) + cost));
    }
    prev = cur;
  }
  return prev[b.length] ?? 0;
}

/** 0..1 similarity between two strings after normalising. */
export function similarity(a: string, b: string): number {
  const x = normalize(a);
  const y = normalize(b);
  if (!x || !y) return 0;
  if (x === y) return 1;
  const lev = 1 - levenshtein(x, y) / Math.max(x.length, y.length);
  return Math.max(dice(x, y), lev);
}

function digits(s: string): string[] {
  return s.match(/\d+(?:\.\d+)?/g) ?? [];
}

/** Search-as-you-type suggestions across name, brand, generic name, composition and category. */
export function searchMedicines(query: string, medicines: MedicineLite[], limit = 8): MedicineLite[] {
  const q = normalize(query);
  if (q.length < 2) return [];
  const scored: { m: MedicineLite; score: number }[] = [];
  for (const m of medicines) {
    const fields = [m.name, m.generic_name, m.brand, m.composition, m.category].map(normalize);
    let score = 0;
    fields.forEach((f, i) => {
      const weight = 1 - i * 0.08;
      if (f.startsWith(q)) score = Math.max(score, weight);
      else if (f.includes(q)) score = Math.max(score, weight * 0.85);
    });
    if (score === 0) {
      const fuzzy = Math.max(similarity(q, m.name), similarity(q, m.generic_name));
      if (fuzzy >= 0.6) score = fuzzy * 0.7;
    }
    if (score > 0) scored.push({ m, score });
  }
  return scored
    .sort((a, b) => b.score - a.score || a.m.name.localeCompare(b.m.name))
    .slice(0, limit)
    .map((s) => s.m);
}

export interface MatchResult {
  medicine: MedicineLite | null;
  score: number;
  /** True when two or more different medicines fit about equally (e.g. a generic name with several brands). */
  ambiguous: boolean;
}

const MATCH_FLOOR = 0.55;

export function matchMedicine(text: string, strength: string, medicines: MedicineLite[]): MatchResult {
  const written = normalize(text);
  if (!written) return { medicine: null, score: 0, ambiguous: false };
  const wantedDigits = digits(`${text} ${strength}`);

  const scored = medicines
    .map((m) => {
      const nameNoDigits = normalize(m.name.replace(/\d+(\.\d+)?/g, ""));
      const writtenNoDigits = normalize(text.replace(/\d+(\.\d+)?/g, ""));
      let score = Math.max(
        similarity(written, m.name),
        similarity(writtenNoDigits, nameNoDigits),
        similarity(writtenNoDigits, m.generic_name) * 0.95,
      );
      const haveDigits = digits(`${m.name} ${m.strength}`);
      if (wantedDigits.length > 0 && haveDigits.length > 0) {
        const agrees = wantedDigits.some((d) => haveDigits.includes(d));
        score = agrees ? Math.min(1, score + 0.03) : score - 0.2;
      }
      return { m, score };
    })
    .sort((a, b) => b.score - a.score);

  const best = scored[0];
  if (!best || best.score < MATCH_FLOOR) return { medicine: null, score: best?.score ?? 0, ambiguous: false };
  const runnerUp = scored[1];
  const ambiguous = runnerUp !== undefined && best.score - runnerUp.score < 0.05;
  return { medicine: best.m, score: Math.max(0, Math.min(1, best.score)), ambiguous };
}

export type ConfidenceLevel = "high" | "medium" | "low" | "not_found";

/** Overall confidence (0-100) from how legible the writing was and how well it matched the list. */
export function combineConfidence(legibility: number, match: MatchResult): { confidence: number; level: ConfidenceLevel } {
  if (!match.medicine) return { confidence: 0, level: "not_found" };
  let confidence = Math.round(Math.max(0, Math.min(100, legibility)) * match.score);
  if (match.ambiguous) confidence = Math.min(confidence, 55);
  const level: ConfidenceLevel = confidence >= 80 ? "high" : confidence >= 60 ? "medium" : "low";
  return { confidence, level };
}

export interface ScanItem {
  writtenText: string;
  strength: string;
  dosage: string;
  medicineId: string | null;
  confidence: number;
  level: ConfidenceLevel;
  ambiguous: boolean;
}
