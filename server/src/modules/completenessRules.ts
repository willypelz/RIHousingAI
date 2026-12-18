/** Pure rule-based completeness heuristics, kept separate from the route so they can be
 *  unit-tested. Each returns a concern with its evidence, or null when nothing is found. */

export interface Concern { detail: string; evidence: string; }

const collapse = (s: string) => s.replace(/\s+/g, ' ').trim();

/** Signature check on an application document's extracted text.
 *  Flags: no signature wording at all, an explicit "unsigned", or a signature label
 *  followed only by a blank line (underscores, dots, or nothing). A label followed by a
 *  name (e.g. "Owner (sign here): J. Smith") counts as signed. */
export function signatureConcern(rawText: string): Concern | null {
  const text = rawText.toLowerCase();
  const unsigned = text.match(/\bunsigned\b[^\n]{0,60}/);
  if (unsigned) {
    return { detail: 'The document describes itself as unsigned. Sign it before submission.',
      evidence: `Excerpt: "${collapse(unsigned[0])}"` };
  }
  const label = /\b(signature|signed|sign here)\b[^:\n_]{0,20}(?::[ \t]*(?:_{3,}|\.{3,}|-{3,})?|[ \t]*(?:_{3,}|\.{3,}))[ \t]*(?=\n|$)/;
  const blank = text.match(label);
  if (blank) {
    return { detail: 'A signature line appears to be blank. Verify the document is signed before submission.',
      evidence: `Excerpt: "${collapse(blank[0])}"` };
  }
  if (!/\b(signature|signed|sign here)\b/.test(text)) {
    return { detail: 'No signature-related text was detected in this application document. Verify it is signed before submission.',
      evidence: 'Extracted text contains no occurrence of "signature", "signed" or "sign here".' };
  }
  return null;
}

/** Unit-count consistency. Prefers an explicitly labelled total ("total units: 10",
 *  "10 total units", "(10 total)"). Without one, it accepts the registered count if any
 *  stated count equals it, or if the distinct stated counts add up to it (phased projects).
 *  Counts followed by "per" ("2 units per floor") are ignored. */
export function unitCountConcern(rawText: string, registeredUnits: number): Concern | null {
  const text = rawText.toLowerCase();
  const totals = [
    ...text.matchAll(/total\s+(?:number\s+of\s+)?(?:dwelling\s+|residential\s+)?units?\s*[:=]?\s*(\d+)/g),
    ...text.matchAll(/(\d+)\s+total\s+(?:dwelling\s+|residential\s+)?units?\b/g),
    ...text.matchAll(/\((\d+)\s+(?:units?\s+)?total\)/g),
  ].map(m => ({ n: Number(m[1]), excerpt: m[0] }));
  if (totals.length) {
    const wrong = totals.find(t => t.n !== registeredUnits);
    return wrong
      ? { detail: `Document states a total of ${wrong.n} units but the project is registered with ${registeredUnits} units.`,
          evidence: `Excerpt: "...${collapse(wrong.excerpt)}..." vs registered units: ${registeredUnits}.` }
      : null;
  }
  const counts = [...text.matchAll(/(\d+)\s*(?:dwelling\s+|residential\s+)?units?\b(?!\s+per\b)/g)]
    .map(m => ({ n: Number(m[1]), excerpt: m[0] }))
    .filter(c => c.n > 0);
  if (!counts.length) return null;
  if (counts.some(c => c.n === registeredUnits)) return null;
  const distinct = [...new Set(counts.map(c => c.n))];
  if (distinct.length > 1 && distinct.reduce((a, b) => a + b, 0) === registeredUnits) return null;
  return { detail: `Document mentions ${counts[0].n} units but the project is registered with ${registeredUnits} units.`,
    evidence: `Excerpt: "...${collapse(counts[0].excerpt)}..." vs registered units: ${registeredUnits}.` };
}

/** True when a model finding's quoted evidence actually occurs in the document text.
 *  Compares case- and whitespace-insensitively, after stripping surrounding quotes,
 *  ellipses and an "Excerpt:" prefix. Very short evidence (under 12 characters) never counts. */
export function evidenceInText(evidence: string, documentText: string): boolean {
  const norm = (s: string) => collapse(s.toLowerCase().replace(/[\u2018\u2019\u201c\u201d]/g, '"'));
  const quoted = [...evidence.matchAll(/"([^"]{12,})"/g)].map(m => m[1]);
  const candidates = quoted.length ? quoted : [evidence.replace(/^\s*excerpt:\s*/i, '')];
  const hay = norm(documentText);
  return candidates.some(c => {
    const needle = norm(c).replace(/^(\.\.\.|\u2026)+|(\.\.\.|\u2026)+$/g, '').trim();
    return needle.length >= 12 && hay.includes(needle);
  });
}
