// Client-side search over the UUC instrument list (≈ under a few hundred rows).
// Ranks by ID first, then description/sub-type/parameter words, then typo-tolerant
// matches, so "a1", "U-A01", "tacho", "digital vernier" and "A101" all find something.

// Common lab shorthand → words that appear in instrument descriptions/parameters.
const ALIASES = {
  temp: ["temperature", "thermometer"],
  rpm: ["tachometer", "centrifuge"],
  dmm: ["multimeter"],
  rh: ["humidity", "hygrometer"],
  pg: ["pressure", "gauge"],
  ir: ["insulation", "resistance"],
};

function norm(text) {
  return String(text ?? "").toLowerCase().trim();
}

// "U-A01" → "a01"; "a-1" → "a1"
function idCore(id) {
  return norm(id).replace(/^u-?/, "").replace(/[\s-]/g, "");
}

// "a01" → "a1", so leading zeros don't matter
function idLoose(core) {
  return core.replace(/(^|[a-z])0+(\d)/g, "$1$2");
}

function editDistance(a, b, max) {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i += 1) {
    const cur = [i];
    let rowMin = i;
    for (let j = 1; j <= b.length; j += 1) {
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      rowMin = Math.min(rowMin, cur[j]);
    }
    if (rowMin > max) return max + 1;
    prev = cur;
  }
  return prev[b.length];
}

function wordsOf(instrument) {
  return norm(
    [instrument.description, instrument.sub_type, instrument.parameter, instrument.unit].join(" "),
  )
    .split(/[^a-z0-9%°]+/)
    .filter(Boolean);
}

function tokenScore(token, words, haystack) {
  if (haystack.includes(token)) return 3;
  const aliases = ALIASES[token];
  if (aliases && aliases.some((a) => haystack.includes(a))) return 2;
  if (token.length >= 4) {
    const max = token.length >= 7 ? 2 : 1;
    if (words.some((w) => editDistance(token, w.slice(0, token.length + max), max) <= max)) return 1;
  }
  return 0;
}

export function scoreInstrument(instrument, rawQuery) {
  const q = norm(rawQuery);
  if (!q) return 0;
  const core = idCore(instrument.id);
  const qCore = idCore(q);
  const description = norm(instrument.description);

  if (qCore && qCore === core) return 100;
  if (qCore && idLoose(qCore) === idLoose(core)) return 95;
  if (qCore && core.startsWith(qCore)) return 85;
  if (qCore && idLoose(core).startsWith(idLoose(qCore)) && /\d/.test(qCore)) return 80;
  if (description === q) return 75;
  if (description.startsWith(q)) return 65;

  const words = wordsOf(instrument);
  const haystack = `${core} ${words.join(" ")}`;
  const tokens = q.split(/\s+/).filter(Boolean);
  const scores = tokens.map((t) => tokenScore(t, words, haystack));
  if (scores.every((s) => s > 0)) {
    // 30–60 depending on how exact the word matches were
    const avg = scores.reduce((a, b) => a + b, 0) / scores.length;
    return 30 + avg * 10;
  }

  // Typo in an ID, e.g. "A101" → U-A01, "P1O" → U-P10
  if (
    /\d/.test(qCore) &&
    qCore.length >= 3 &&
    (editDistance(qCore, core, 1) <= 1 || editDistance(idLoose(qCore), idLoose(core), 1) <= 1)
  ) {
    return TYPO_SCORE;
  }
  return 0;
}

export const TYPO_SCORE = 20;

export function searchInstruments(instruments, query, limit = 8) {
  const ranked = instruments
    .map((instrument) => ({ instrument, score: scoreInstrument(instrument, query) }))
    .filter((r) => r.score > 0)
    .sort((a, b) => b.score - a.score || String(a.instrument.id).localeCompare(String(b.instrument.id)));
  // Near-miss ID suggestions are only useful when nothing matched properly.
  const hasRealMatch = ranked.some((r) => r.score > TYPO_SCORE);
  return ranked
    .filter((r) => !hasRealMatch || r.score > TYPO_SCORE)
    .slice(0, limit)
    .map((r) => ({ ...r.instrument, _score: r.score }));
}
