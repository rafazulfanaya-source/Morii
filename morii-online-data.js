/* Morii Text Edition online vocabulary data layer.
 * OpenJLPT provides the complete public level catalogue. Its level assignments are
 * community estimates, not official JLPT lists. Indonesian meanings are sourced
 * separately and never fabricated from a foreign-language gloss.
 * Vocabulary images and photo discovery are not part of this edition.
 */

const OPENJLPT_VERSION = 'v0.3.0';
const OPENJLPT_COUNTS = Object.freeze({ N5: 674, N4: 630, N3: 1658, N2: 1776, N1: 3070 });
const OPENJLPT_TOTAL = 7808;
const OPENJLPT_POS_MISSING_COUNTS = Object.freeze({ N5: 0, N4: 0, N3: 0, N2: 5, N1: 6 });
const OPENJLPT_LICENSE = 'CC BY-SA 4.0';
const OPENJLPT_LICENSE_URL = 'https://creativecommons.org/licenses/by-sa/4.0/';
const OPENJLPT_REPOSITORY = 'https://github.com/evanclan/OpenJLPT';
const OPENJLPT_LOCAL_DATA = 'packaged-js';
const OPENJLPT_BUNDLE_FILES = Object.freeze({ N5: './morii-openjlpt-n5.js', N4: './morii-openjlpt-n4.js', N3: './morii-openjlpt-n3.js', N2: './morii-openjlpt-n2.js', N1: './morii-openjlpt-n1.js' });
const OPENJLPT_BUNDLE_PROMISES = new Map();

const KANJI_RE = /[\u3400-\u4DBF\u4E00-\u9FFF\uF900-\uFAFF]/u;
const FURIGANA_TOKEN_RE = /\{([^{}|]+)\|([^{}|]+)\}/gu;

function furiganaPlainText(markup) {
  return String(markup || '').replace(/\{([^{}|]+)\|([^{}|]+)\}/gu, '$1');
}

function parseFuriganaMarkup(markup) {
  const source = String(markup || '');
  const tokens = [];
  let cursor = 0, match;
  const pattern = /\{([^{}|]+)\|([^{}|]+)\}/gu;
  while ((match = pattern.exec(source))) {
    if (match.index > cursor) tokens.push({ type: 'text', value: source.slice(cursor, match.index) });
    tokens.push({ type: 'ruby', base: match[1], reading: match[2] });
    cursor = pattern.lastIndex;
  }
  if (cursor < source.length) tokens.push({ type: 'text', value: source.slice(cursor) });
  return tokens;
}

function validateFuriganaMarkup(japanese, markup) {
  const jp = String(japanese || '').trim();
  const furi = String(markup || '').trim();
  if (!jp || furiganaPlainText(furi) !== jp) return false;
  if (!KANJI_RE.test(jp)) return !furi || /\{[^{}|]+\|[^{}|]+\}/u.test(furi);
  if (!furi) return false;
  let cursor = 0, match;
  const token = /\{([^{}|]+)\|([^{}|]+)\}/gu;
  while ((match = token.exec(furi))) {
    if (KANJI_RE.test(furi.slice(cursor, match.index))) return false;
    if (!match[1].trim() || !match[2].trim()) return false;
    cursor = token.lastIndex;
  }
  return !KANJI_RE.test(furi.slice(cursor));
}

// Prefer a translated sentence whose Kanji already have complete source Furigana.
// This changes only which existing source example is shown first; it never invents readings.
function selectPreferredTranslatedExample(examples) {
  const candidates = (Array.isArray(examples) ? examples : []).filter(example =>
    example && String(example.jp || '').trim() && String(example.id || '').trim()
  );
  if (!candidates.length) return null;
  const completeKanjiExample = candidates.find(example =>
    KANJI_RE.test(String(example.jp || '')) && validateFuriganaMarkup(example.jp, example.furigana)
  );
  if (completeKanjiExample) return completeKanjiExample;
  const completeExample = candidates.find(example => validateFuriganaMarkup(example.jp, example.furigana));
  return completeExample || candidates[0];
}

const LEVELS = ['N5', 'N4', 'N3', 'N2', 'N1'];
function buildOpenJlptLevelUrl(level) {
  const normalized = String(level || '').toUpperCase();
  if (!LEVELS.includes(normalized)) throw new Error(`Level JLPT tidak dikenal: ${level}`);
  return OPENJLPT_BUNDLE_FILES[normalized];
}

async function loadBundledOpenJlptLevel(level) {
  const normalized = String(level || '').toUpperCase();
  const existing = typeof window !== 'undefined' ? window.MoriiBundledOpenJlpt?.[normalized] : null;
  if (Array.isArray(existing)) return existing;
  if (typeof document === 'undefined' || !document.createElement) throw new Error('Paket katalog cadangan tidak tersedia pada lingkungan ini.');
  if (OPENJLPT_BUNDLE_PROMISES.has(normalized)) return OPENJLPT_BUNDLE_PROMISES.get(normalized);
  const path = OPENJLPT_BUNDLE_FILES[normalized];
  if (!path) throw new Error(`Paket katalog cadangan ${normalized} tidak terdaftar.`);
  const task = new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = new URL(path, document.baseURI || location.href).href;
    script.async = true;
    script.onload = () => {
      const rows = typeof window !== 'undefined' ? window.MoriiBundledOpenJlpt?.[normalized] : null;
      if (Array.isArray(rows)) resolve(rows);
      else reject(new Error(`Paket katalog cadangan ${normalized} tidak membentuk data yang valid.`));
      script.remove();
    };
    script.onerror = () => { script.remove(); reject(new Error(`File paket katalog cadangan tidak dapat dibaca: ${path}`)); };
    (document.head || document.documentElement).appendChild(script);
  });
  OPENJLPT_BUNDLE_PROMISES.set(normalized, task);
  try { return await task; } finally { OPENJLPT_BUNDLE_PROMISES.delete(normalized); }
}

async function fetchOpenJlptLevel(level) {
  const normalized = String(level || '').toUpperCase();
  const url = buildOpenJlptLevelUrl(normalized);
  // One version-pinned JS bundle per level is the canonical offline-first source.
  // This removes duplicate JSON copies while retaining exact row-level validation.
  const sourceRows = await loadBundledOpenJlptLevel(normalized);
  const rows = sourceRows.map(source => {
    const { meanings, senses, notes, gloss, glosses, english, englishMeanings, englishGloss, englishGlosses, translation, translations, ...entry } = source || {};
    if (Array.isArray(entry.examples)) {
      entry.examples = entry.examples.map(example => {
        const { en, english, translation, translations, englishTranslation, gloss, glosses, ...japaneseExample } = example || {};
        return japaneseExample;
      });
    }
    return entry;
  });
  const expectedCount = OPENJLPT_COUNTS[normalized];
  if (!expectedCount || rows.length !== expectedCount) {
    throw new Error(`Katalog ${normalized} tidak lengkap: ${rows.length}/${expectedCount || 'jumlah tidak diketahui'} entri.`);
  }
  const seenPairs = new Set();
  const seenIds = new Set();
  for (let index = 0; index < rows.length; index++) {
    const row = rows[index];
    const word = String(row?.word || '').normalize('NFC').trim();
    const reading = String(row?.reading || '').normalize('NFC').trim();
    const id = String(row?.id || '').trim();
    const rowLevel = String(row?.level || '').toUpperCase();
    if (!row || typeof row !== 'object' || Array.isArray(row) || rowLevel !== normalized || !word || !reading || !id || (row.pos !== undefined && !Array.isArray(row.pos))) {
      throw new Error(`Entri ${normalized} #${index + 1} tidak lengkap atau level-nya tidak sesuai.`);
    }
    const pair = `${word}\u0000${reading}`;
    if (seenPairs.has(pair)) throw new Error(`Duplikasi kata + bacaan pada katalog ${normalized}: ${word} (${reading}).`);
    if (seenIds.has(id)) throw new Error(`ID sumber duplikat pada katalog ${normalized}: ${id}.`);
    seenPairs.add(pair); seenIds.add(id);
  }
  return { level: normalized, url, rows, expectedCount, retrievedCount: rows.length, source: 'packaged-js', fetchFailure: '' };
}

function photoConceptText(value) {
  if (typeof value === 'string' || typeof value === 'number') return String(value).trim();
  if (!value || typeof value !== 'object') return '';
  for (const key of ['text', 'meaning', 'value', 'term', 'translation', 'description']) {
    const candidate = value[key];
    if (typeof candidate === 'string' && candidate.trim()) return candidate.trim();
  }
  return '';
}

if (typeof window !== 'undefined') {
  window.MoriiOnlineData = {
    OPENJLPT_VERSION, OPENJLPT_COUNTS, OPENJLPT_TOTAL, OPENJLPT_POS_MISSING_COUNTS, OPENJLPT_LICENSE, OPENJLPT_LICENSE_URL, OPENJLPT_REPOSITORY, OPENJLPT_LOCAL_DATA,
    fetchOpenJlptLevel, fetchOpenJlptTingkat: fetchOpenJlptLevel, loadBundledOpenJlptLevel,
    furiganaPlainText, parseFuriganaMarkup, validateFuriganaMarkup, selectPreferredTranslatedExample
  };
}
