/* Mofira 2.0 development layer — progressive catalog, image pipeline, library details and settings. */
(() => {
  'use strict';
  const $q = (s, r = document) => r.querySelector(s);
  const $$q = (s, r = document) => [...r.querySelectorAll(s)];
  const escapeHTML = value => { const el = document.createElement('span'); el.textContent = String(value ?? ''); return el.innerHTML; };
  const capitalizeUiStart = value => {
    const text = String(value ?? '');
    return text.replace(/^(\s*[\p{P}\p{S}]*)(\p{Ll})/u, (_, prefix, first) => prefix + first.toLocaleUpperCase('id-ID'));
  };
  const JLPT_LEVELS = ['N5','N4','N3','N2','N1'];
  const CURATION_MODE = false; // DEV.52 Text Edition: vocabulary-photo curation permanently disabled.
  if (CURATION_MODE) document.documentElement.classList.add('morii-curation-mode');
  const DB_NAME = 'mofira-v2-assets';
  const DB_VERSION = 1;
  const STORE_IMAGES = 'images';
  const STORE_META = 'meta';
  const STORE_CATALOG = 'catalog';
  let dbPromise = null;
  let vocabCatalog = Object.create(null);
  let kanjiImageCatalog = Object.create(null);
  let imageObserver = null;
  let dictionaryItemsForSwipe = [];
  let dictionarySwipeIndex = 0;
  let downloadController = null;
  let downloadPaused = false;
  let downloadCancelled = false;
  let downloadResume = null;
  let downloadState = { status: 'idle', done: 0, total: 0, levelNames: [] };
  const objectUrls = new Map();
  const onlineLoadedLevels = new Set();
  const onlineLoadingLevels = new Set();
  const onlineLevelPromises = new Map();
  let onlineLegacyLookup = null;
  let onlineCatalogReviews = Object.create(null);
  let onlineCatalogError = '';
  let activeDictionaryItem = null;
  let activePhotoCandidates = [];
  let photoSearchToken = 0;
  let photoSearchAbortController = null;
  let photoBatchAbortController = null;
  const photoReviewSkippedIds = new Set();
  const suggestedPhotoPromises = new Map();
  let suggestedPhotoLookupsActive = 0;
  const suggestedPhotoWaiters = [];
  const SUGGESTED_PHOTO_CACHE_TTL = 30 * 24 * 60 * 60 * 1000;

  const original = {
    syncLessonSelect: window.syncLessonSelect,
    getVisibleCards: window.getVisibleCards,
    renderDeckToolbar: window.renderDeckToolbar,
    renderFlashcard: window.renderFlashcard,
    renderDictionary: window.renderDictionary,
    openDictionaryItem: window.openDictionaryItem,
    closeSheet: window.closeSheet,
    renderDokkaiList: window.renderDokkaiList,
    renderDokkaiHome: window.renderDokkaiHome,
    openDokkaiReading: window.openDokkaiReading,
    renderDokkai: window.renderDokkai,
    returnDokkaiList: window.returnDokkaiList,
    renderDokkaiReader: window.renderDokkaiReader,
    renderNavigationForMode: window.renderNavigationForMode,
    setScrollMode: window.setScrollMode,
    setFocusMode: window.setFocusMode,
    navigate: window.navigate,
    applySettings: window.applySettings,
    updateDokkaiReaderControls: window.updateDokkaiReaderControls,
    renderDokkaiInline: window.renderDokkaiInline
  };

  function openAssetDB() {
    if (dbPromise) return dbPromise;
    dbPromise = new Promise((resolve, reject) => {
      if (!('indexedDB' in window)) { reject(new Error('IndexedDB tidak tersedia')); return; }
      const request = indexedDB.open(DB_NAME, DB_VERSION);
      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains(STORE_IMAGES)) db.createObjectStore(STORE_IMAGES, { keyPath: 'key' });
        if (!db.objectStoreNames.contains(STORE_META)) db.createObjectStore(STORE_META, { keyPath: 'key' });
        if (!db.objectStoreNames.contains(STORE_CATALOG)) db.createObjectStore(STORE_CATALOG, { keyPath: 'key' });
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error || new Error('Gagal membuka database aset'));
    });
    return dbPromise;
  }
  async function idbGet(storeName, key) {
    const db = await openAssetDB();
    return new Promise((resolve, reject) => {
      const req = db.transaction(storeName, 'readonly').objectStore(storeName).get(key);
      req.onsuccess = () => resolve(req.result || null);
      req.onerror = () => reject(req.error);
    });
  }
  async function idbPut(storeName, value) {
    const db = await openAssetDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(storeName, 'readwrite');
      tx.objectStore(storeName).put(value);
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error || new Error('Transaksi dibatalkan'));
    });
  }
  async function idbDelete(storeName, key) {
    const db = await openAssetDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(storeName, 'readwrite');
      tx.objectStore(storeName).delete(key);
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => reject(tx.error);
    });
  }
  async function idbCleanupTextEditionPhotos(imageCatalog) {
    const db = await openAssetDB();
    return new Promise((resolve, reject) => {
      const deletedImageKeys = [];
      const tx = db.transaction([STORE_META, STORE_IMAGES], 'readwrite');
      const meta = tx.objectStore(STORE_META);
      const images = tx.objectStore(STORE_IMAGES);
      const metaCursorRequest = meta.openCursor();
      metaCursorRequest.onsuccess = () => {
        const cursor = metaCursorRequest.result;
        if (!cursor) return;
        const key = String(cursor.key || '');
        if (key === 'photo-review-skips' || key.startsWith('photo-candidates:') || key.startsWith('suggested-photo:')) cursor.delete();
        cursor.continue();
      };
      metaCursorRequest.onerror = () => { try { tx.abort(); } catch (_) {} };
      const imageCursorRequest = images.openCursor();
      imageCursorRequest.onsuccess = () => {
        const cursor = imageCursorRequest.result;
        if (!cursor) return;
        const deck = String(cursor.value?.deck || '').toLowerCase();
        if (deck !== 'kanji') { deletedImageKeys.push(String(cursor.key)); cursor.delete(); }
        cursor.continue();
      };
      imageCursorRequest.onerror = () => { try { tx.abort(); } catch (_) {} };
      if (imageCatalog && Object.keys(imageCatalog).length) {
        meta.put({ key: 'image-catalog', catalog: {}, kanjiCatalog: imageCatalog });
      }
      meta.put({ key: 'text-edition-photo-cleanup-v2', done: true, completedAt: Date.now() });
      tx.oncomplete = () => resolve(deletedImageKeys);
      tx.onerror = () => reject(tx.error || new Error('Pembersihan cache foto lama gagal.'));
      tx.onabort = () => reject(tx.error || new Error('Pembersihan cache foto lama dibatalkan.'));
    });
  }
  async function idbAll(storeName) {
    const db = await openAssetDB();
    return new Promise((resolve, reject) => {
      const req = db.transaction(storeName, 'readonly').objectStore(storeName).getAll();
      req.onsuccess = () => resolve(req.result || []);
      req.onerror = () => reject(req.error);
    });
  }
  function canonicalKey(word, reading) { return `${String(word || '').normalize('NFC').trim()}|${String(reading || '').normalize('NFC').trim()}`; }
  function hashText(text) {
    let hash = 2166136261;
    for (const char of String(text)) { hash ^= char.codePointAt(0); hash = Math.imul(hash, 16777619); }
    return (hash >>> 0).toString(36);
  }
  const POS_CODE_LABELS = {
    n: 'Kata benda', 'n-pr': 'Kata benda (nama diri)', 'n-pref': 'Kata benda (prefiks)', 'n-suf': 'Kata benda (sufiks)', 'n-t': 'Kata benda (teknis)',
    v1: 'Kata kerja', 'v1-s': 'Kata kerja', v5u: 'Kata kerja', v5k: 'Kata kerja', v5g: 'Kata kerja', v5s: 'Kata kerja',
    v5t: 'Kata kerja', v5n: 'Kata kerja', v5b: 'Kata kerja', v5m: 'Kata kerja', v5r: 'Kata kerja', v5u: 'Kata kerja',
    'v5u-s': 'Kata kerja', 'v5aru': 'Kata kerja', 'v5r-i': 'Kata kerja', 'v5k-s': 'Kata kerja', vk: 'Kata kerja',
    vs: 'Kata kerja', 'vs-i': 'Kata kerja', 'vs-s': 'Kata kerja', vt: 'Kata kerja', vi: 'Kata kerja', v5: 'Kata kerja',
    'adj-i': 'Kata sifat-i', 'adj-na': 'Kata sifat-na', 'adj-no': 'Kata sifat-no', 'adj-pn': 'Kata sifat (prenomina)', 'adj-nari': 'Kata sifat-na (klasik)',
    'adj-f': 'Kata sifat', 'adj-t': 'Kata sifat', 'adj-ix': 'Kata sifat-i', 'adj-kari': 'Kata sifat', 'adj-ku': 'Kata sifat',
    adv: 'Kata keterangan', 'adv-to': 'Kata keterangan', conj: 'Konjungsi', ctr: 'Kata bantu bilangan', exp: 'Ungkapan',
    int: 'Interjeksi', pron: 'Kata ganti', prt: 'Partikel', pref: 'Prefiks', suf: 'Sufiks', aux: 'Kata bantu',
    'aux-v': 'Kata bantu kerja', 'aux-adj': 'Kata bantu sifat', cop: 'Kopula', pn: 'Kata ganti penunjuk', 'n-adv': 'Kata benda/keterangan', num: 'Numeralia', vz: 'Kata kerja (zuru)'
  };
  function partOfSpeechLabel(entry) {
    const candidates = entry?.pos ?? entry?.partOfSpeech ?? entry?.typeLabel ?? '';
    const codes = (Array.isArray(candidates) ? candidates : String(candidates).split(/[;,\s]+/u))
      .map(value => String(value || '').trim().toLowerCase()).filter(Boolean);
    const direct = {
      noun: 'Kata benda', verb: 'Kata kerja', adjective: 'Kata sifat', 'i-adjective': 'Kata sifat-i',
      'na-adjective': 'Kata sifat-na', adverb: 'Kata keterangan', particle: 'Partikel', conjunction: 'Konjungsi',
      expression: 'Ungkapan', interjection: 'Interjeksi', pronoun: 'Kata ganti', proper_noun: 'Nama diri'
    };
    // Keep one primary POS label in compact list/detail surfaces. Full POS codes
    // remain in the source data for search and editorial review.
    for (const code of codes) {
      if (direct[code]) return direct[code];
      if (POS_CODE_LABELS[code]) return POS_CODE_LABELS[code];
      if (/^v(?:1|5|k|s)/u.test(code)) return 'Kata kerja';
      if (/^adj-/u.test(code)) return 'Kata sifat';
      if (/^n(?:$|-)/u.test(code)) return 'Kata benda';
    }
    const raw = String(entry?.partOfSpeech || entry?.typeLabel || '').trim();
    if (raw && !/^(kosakata|vocabulary|kata)$/i.test(raw) && !/^[a-z0-9_-]+(?:[,;\s]+[a-z0-9_-]+)*$/i.test(raw)) return raw;
    const meaning = String(entry?.meaning || '');
    const match = meaning.match(/\(([^()]*(?:kata benda|kata kerja|kata sifat|adverbia|partikel|konjungsi)[^()]*)\)\s*$/i);
    if (match) return match[1];
    return 'Jenis kata belum diverifikasi';
  }
  function meaningDraftFor(entry) {
    const key = canonicalKey(entry?.word, entry?.reading || entry?.rawReading);
    const jitendex = window.MoriiJitendexIDOverlay?.byPair?.[key];
    if (jitendex?.meaning) return {
      meaning: jitendex.meaning, status: 'draft-needs-human-review', source: 'Jitendex JP-ID',
      senses: jitendex.senses || [], concept: jitendex.concept || '', notes: jitendex.notes || []
    };
    const ownDraft = String(entry?.meaningIndonesianDraft || '').trim();
    if (ownDraft) return { meaning: ownDraft, status: entry?.meaningDraftStatus || 'draft-needs-human-review', source: entry?.meaningDraftSource || 'Morii vocabulary review' };
    const indexed = window.MoriiDictionaryReference?.indonesianDrafts?.[key];
    if (indexed?.meaning) return indexed;
    const legacy = Array.isArray(entry?.meaningDraftCandidates) ? entry.meaningDraftCandidates :
      (Array.isArray(entry?.meaningIndonesianCandidates) ? entry.meaningIndonesianCandidates : []);
    const candidate = legacy.map(value => String(value || '').trim()).find(Boolean);
    return candidate ? { meaning: candidate, status: 'draft-needs-human-review', source: 'Kosakata Morii versi lama' } : null;
  }
  function concisePrimaryMeanings(value) {
    const text = String(value || '').replace(/\s+/gu, ' ').trim();
    if (!text) return '';
    // Compact surfaces show only one primary gloss. Additional senses remain
    // in the source data and are selectively exposed in the dictionary detail.
    return (text.split(/\s*[;；]\s*|[\r\n]+/u).map(part => part.trim()).find(Boolean) || '');
  }
  function displayMeaning(entry) {
    const meaning = String(entry?.meaning || '').trim()
      .replace(/\s*\((?:[^()]*(?:kata benda|kata kerja|kata sifat|adverbia|partikel|konjungsi)[^()]*)\)\s*$/i, '')
      .trim();
    if (meaning) return concisePrimaryMeanings(meaning);
    const draft = meaningDraftFor(entry);
    return concisePrimaryMeanings(draft?.meaning) || 'Arti Indonesia belum tersedia';
  }
  function normalizeImportedEntry(entry) {
    if (!entry || typeof entry !== 'object' || Array.isArray(entry)) throw new Error('Ada entri yang bukan objek.');
    const word = String(entry.word || entry.kanji || '').trim();
    const reading = String(entry.reading || entry.kana || '').trim();
    const meaning = String(entry.meaning || '').trim();
    const level = String(entry.jlptLevel || entry.level || '').toUpperCase();
    if (Array.isArray(entry.images) && entry.images.length) throw new Error(`Foto untuk ${word || 'entri'} harus diimpor melalui katalog gambar terpisah agar lisensinya divalidasi.`);
    if (!word || !reading || !meaning) throw new Error(`Entri ${word || '(tanpa kata)'} wajib memiliki word, reading, dan meaning Indonesia.`);
    if (!JLPT_LEVELS.includes(level)) throw new Error(`Tingkat JLPT untuk ${word} harus N5, N4, N3, N2, atau N1.`);
    if (entry.meaningReviewed !== true || !String(entry.meaningReviewer || '').trim() || !isRealCalendarDate(entry.meaningReviewedAt)) {
      throw new Error(`Arti Indonesia untuk ${word} harus ditinjau manusia dan mencantumkan reviewer serta tanggal review valid.`);
    }
    const sourceName = String(entry.sourceName || '').trim();
    const sourceUrl = requireHttpsUrl(entry.sourceUrl, `Sumber data ${word}`);
    const sourceLicense = String(entry.sourceLicense || entry.license || '').trim();
    const sourceLicenseUrl = requireHttpsUrl(entry.sourceLicenseUrl || entry.licenseUrl, `URL lisensi data ${word}`);
    if (!sourceName || !sourceLicense) throw new Error(`Sumber dan lisensi data untuk ${word} wajib dicantumkan.`);
    const rawExamples = Array.isArray(entry.examples) ? entry.examples : (entry.example ? [{ jp: entry.example, id: entry.translation || '' }] : []);
    if (!rawExamples.length) throw new Error(`Entri ${word} wajib memiliki minimal satu contoh kalimat.`);
    const examples = rawExamples.map((example, index) => {
      const jp = String(example.jp || example.ja || '').trim();
      const id = String(example.id || example.indonesian || example.translation || '').trim();
      const reviewer = String(example.reviewer || entry.exampleReviewer || '').trim();
      const reviewedAt = example.reviewedAt || entry.exampleReviewedAt;
      const reviewed = example.reviewed === true || entry.exampleReviewed === true;
      const exSourceName = String(example.sourceName || entry.exampleSourceName || '').trim();
      const exSourceUrl = requireHttpsUrl(example.sourceUrl || entry.exampleSourceUrl, `Sumber contoh ${word} #${index + 1}`);
      const exLicense = String(example.license || entry.exampleLicense || '').trim();
      const exLicenseUrl = requireHttpsUrl(example.licenseUrl || entry.exampleLicenseUrl, `Lisensi contoh ${word} #${index + 1}`);
      if (!jp || !id || !reviewed || !reviewer || !isRealCalendarDate(reviewedAt) || !exSourceName || !exLicense) {
        throw new Error(`Contoh kalimat ${word} #${index + 1} harus memiliki terjemahan Indonesia, review manusia, sumber, dan lisensi.`);
      }
      const furigana = String(example.furigana || '').trim();
      if (!hasCompleteExampleFurigana(jp, furigana)) throw new Error(`Furigana contoh ${word} #${index + 1} harus tepat dan menandai setiap Kanji.`);
      return { ...example, jp, id, furigana, reviewed: true, reviewer, reviewedAt, sourceName: exSourceName, sourceUrl: exSourceUrl, license: exLicense, licenseUrl: exLicenseUrl };
    });
    const rawPos = entry.pos ?? entry.partOfSpeech ?? [];
    const partOfSpeech = partOfSpeechLabel({ ...entry, pos: rawPos });
    if (partOfSpeech === 'Jenis kata belum diverifikasi') throw new Error(`Jenis kata ${word} belum diverifikasi.`);
    const id = `jlpt-${hashText(canonicalKey(word, reading))}`;
    if ((Array.isArray(entry.images) && entry.images.length) || entry.image) throw new Error(`Foto untuk ${word} harus dimasukkan melalui katalog foto terpisah agar lisensinya tervalidasi.`);
    const images = [];
    return {
      ...entry, id, sourceEntryId: String(entry.sourceEntryId || entry.id || '').trim() || null, word, kanji: String(entry.kanji || word).trim(), reading, meaning,
      jlptLevel: level, partOfSpeech,
      example: String(examples[0]?.jp || '').trim(), translation: String(examples[0]?.id || '').trim(),
      examples, images, deck: 'vocabulary', lesson: 0, sourceLesson: null,
      source: { name: sourceName, url: sourceUrl, license: sourceLicense, licenseUrl: sourceLicenseUrl },
      license: sourceLicense
    };
  }
  function imageEntriesFor(item) {
    if (item?.deck === 'kanji') {
      const glyph = String(item.word || item.kanji || '').trim();
      return kanjiImageCatalog[glyph] || (Array.isArray(item.images) ? item.images : []);
    }
    const direct = vocabCatalog[item.id] || vocabCatalog[canonicalKey(item.word, readingText(item))] || vocabCatalog[item.word];
    if (direct) return Array.isArray(direct) ? direct : (direct.images || [direct]);
    return Array.isArray(item.images) ? item.images : [];
  }
  function approvedVocabularyImagesFor(item) {
    // Text Edition: vocabulary photos are not a supported asset type.
    return [];
  }
  function hasApprovedMainVocabularyPhoto(item) {
    return approvedVocabularyImagesFor(item).some(asset => asset.role === 'main' || asset.primary === true);
  }
  function primaryImageFor(item) {
    const images = item?.deck === 'vocabulary' ? approvedVocabularyImagesFor(item) : imageEntriesFor(item);
    return images.find(image => image && (image.role === 'main' || image.primary === true)) || images.find(image => image && image.role === 'thumbnail') || images.find(image => image && image.role === 'gallery') || images[0] || null;
  }
  function validAssetUrl(value) {
    try { const url = new URL(String(value || ''), location.href); return ['https:', 'blob:', 'data:'].includes(url.protocol) ? url.href : ''; }
    catch (_) { return ''; }
  }
  function requireHttpsUrl(value, label) {
    let url;
    try { url = new URL(String(value || '')); } catch (_) { throw new Error(`${label} harus berupa URL HTTPS yang valid.`); }
    if (url.protocol !== 'https:' || !url.hostname) throw new Error(`${label} wajib menggunakan HTTPS.`);
    return url.href;
  }
  function isRealCalendarDate(value) {
    if (!/^\d{4}-\d{2}-\d{2}$/u.test(String(value || ''))) return false;
    const [year, month, day] = String(value).split('-').map(Number);
    const date = new Date(Date.UTC(year, month - 1, day));
    return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
  }
  function catalogAssetId(asset) { return String(asset?.id || asset?.assetId || asset?.url || asset?.sourceUrl || ''); }
  function cacheKeyForAsset(asset) {
    const identity = catalogAssetId(asset);
    const source = String(asset?.url || asset?.downloadUrl || asset?.sourceUrl || '');
    return identity && source ? `${identity}|${source}` : identity;
  }
  async function cachedObjectUrl(asset) {
    const key = cacheKeyForAsset(asset);
    if (!key) return '';
    if (objectUrls.has(key)) return objectUrls.get(key);
    try {
      const cached = await idbGet(STORE_IMAGES, key);
      if (cached?.blob) {
        const url = URL.createObjectURL(cached.blob);
        objectUrls.set(key, url);
        return url;
      }
    } catch (_) { /* graceful fallback to network URL */ }
    return '';
  }
  async function optimizeImageBlob(blob) {
    if (!(blob instanceof Blob) || !blob.type.startsWith('image/')) throw new Error('Respons aset bukan berkas gambar.');
    if (blob.type === 'image/webp') return blob;
    if (!('createImageBitmap' in window)) return blob;
    let bitmap;
    try {
      bitmap = await createImageBitmap(blob);
      const canvas = document.createElement('canvas');
      canvas.width = bitmap.width; canvas.height = bitmap.height;
      const context = canvas.getContext('2d', { alpha: true });
      if (!context) return blob;
      context.drawImage(bitmap, 0, 0);
      const converted = await new Promise(resolve => canvas.toBlob(resolve, 'image/webp', 0.84));
      return converted instanceof Blob && converted.size > 0 && converted.size < blob.size ? converted : blob;
    } catch (_) { return blob; }
    finally { bitmap?.close?.(); }
  }
  async function cacheImageAsset(asset, blob) {
    if (!asset || !(blob instanceof Blob)) return false;
    const key = cacheKeyForAsset(asset);
    if (!key) return false;
    try {
      const optimized = await optimizeImageBlob(blob);
      await idbPut(STORE_IMAGES, {
        key, blob: optimized, bytes: optimized.size, mimeType: optimized.type,
        level: String(asset.jlptLevel || asset.level || ''), word: String(asset.word || ''),
        kanji: String(asset.kanji || asset.character || ''), reading: String(asset.reading || ''),
        sourceUrl: String(asset.sourceUrl || asset.url || ''), provider: String(asset.provider || ''),
        license: String(asset.license || ''), licenseUrl: String(asset.licenseUrl || ''),
        deck: String(asset.deck || 'vocabulary'), cachedAt: new Date().toISOString()
      });
      return true;
    } catch (error) { console.warn('Morii image cache:', error); return false; }
  }
  function setImagePlaceholder(img, message = 'Foto belum tersedia') {
    img.removeAttribute('src'); img.hidden = true;
    const placeholder = img.parentElement?.querySelector('.mofira-photo-placeholder');
    if (placeholder) { placeholder.hidden = false; placeholder.textContent = message; }
  }
  async function withSuggestedPhotoSlot(task) {
    if (suggestedPhotoLookupsActive >= 3) await new Promise(resolve => suggestedPhotoWaiters.push(resolve));
    suggestedPhotoLookupsActive++;
    try { return await task(); }
    finally { suggestedPhotoLookupsActive--; suggestedPhotoWaiters.shift()?.(); }
  }
  async function suggestedCommonsPhotoFor(item) {
    // Fuzzy Commons candidates belong to the human curation workflow only.
    // They must never be rendered as learner photos before semantic review.
    if (!CURATION_MODE) return null;
    const key = `suggested-photo:${item.id}`;
    const cached = await idbGet(STORE_META, key).catch(() => null);
    if (cached && Number(cached.expiresAt) > Date.now()) return cached.asset || null;
    if (suggestedPhotoPromises.has(key)) return suggestedPhotoPromises.get(key);
    const request = withSuggestedPhotoSlot(async () => {
      const search = window.MoriiOnlineData?.searchCommonsPhotoCandidates;
      if (typeof search !== 'function') return null;
      const result = await search(item, { limit: 8 });
      // Automatic learner-facing images must have a meaningful title/description
      // match and a reusable CC/PD license. Weak or unrelated results stay hidden.
      const asset = (result.candidates || []).find(candidate => Number(candidate.relevanceScore) >= 2) || null;
      await idbPut(STORE_META, { key, asset, expiresAt: Date.now() + SUGGESTED_PHOTO_CACHE_TTL }).catch(() => {});
      return asset;
    });
    suggestedPhotoPromises.set(key, request);
    try { return await request; }
    finally { suggestedPhotoPromises.delete(key); }
  }
  function showImageAttribution(asset) {
    const node = $('#sheetImageAttribution'); if (!node) return;
    node.replaceChildren();
    if (!asset) { node.hidden = true; return; }
    const text = document.createElement('span'); text.textContent = `${asset.provider || 'Wikimedia Commons'} · ${asset.artist || asset.creator || 'Kontributor'} · ${asset.license || 'Lisensi terbuka'}`;
    const source = document.createElement('a'); source.href = asset.sourceUrl; source.target = '_blank'; source.rel = 'noopener noreferrer'; source.textContent = 'Sumber';
    const license = document.createElement('a'); license.href = asset.licenseUrl; license.target = '_blank'; license.rel = 'noopener noreferrer'; license.textContent = 'Lisensi';
    node.append(text, source, license); node.hidden = false;
  }
  function applyImageAsset(img, item, asset, token) {
    const url = validAssetUrl(asset?.url || asset?.downloadUrl || asset?.sourceUrl);
    if (!url) { setImagePlaceholder(img, 'Sumber foto belum valid'); return; }
    img.alt = String(asset.alt || `${item.word || item.kanji || 'Kosakata'} — foto referensi`);
    img.loading = 'lazy'; img.decoding = 'async'; img.hidden = false;
    img.style.opacity = '0';
    const placeholder = img.parentElement?.querySelector('.mofira-photo-placeholder');
    if (placeholder) { placeholder.hidden = false; placeholder.textContent = 'Memuat foto…'; }
    const isCurrent = () => img.dataset.mofiraLoadToken === token;
    const loaded = () => {
      if (!isCurrent()) return;
      img.hidden = false; img.style.opacity = '1';
      if (placeholder) placeholder.hidden = true;
    };
    const failed = () => { if (isCurrent()) setImagePlaceholder(img, 'Foto gagal dimuat'); };
    img.onload = loaded; img.onerror = failed;
    (async () => {
      const cached = await cachedObjectUrl(asset);
      if (!isCurrent()) return;
      if (cached) { img.src = cached; return; }
      try {
        const response = await fetch(url, { mode: 'cors', credentials: 'omit' });
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        const blob = await response.blob();
        if (!blob.type.startsWith('image/')) throw new Error('Respons bukan gambar.');
        const stored = await cacheImageAsset({ ...asset, jlptLevel: item.jlptLevel || asset.jlptLevel, word: item.word || asset.word, reading: item.reading || asset.reading }, blob);
        if (!isCurrent()) return;
        if (stored) {
          const cachedAfterWrite = await cachedObjectUrl(asset);
          if (!isCurrent()) return;
          if (cachedAfterWrite) { img.src = cachedAfterWrite; return; }
        }
        const optimized = await optimizeImageBlob(blob);
        if (!isCurrent()) return;
        const objectUrl = URL.createObjectURL(optimized);
        objectUrls.set(cacheKeyForAsset(asset), objectUrl);
        img.src = objectUrl;
      } catch (_) {
        if (isCurrent()) img.src = url;
      }
    })();
  }
  function bindLazyImage(img, item, variant = 'main') {
    const assetList = item?.deck === 'vocabulary' ? approvedVocabularyImagesFor(item) : imageEntriesFor(item);
    const asset = variant === 'thumbnail'
      ? (assetList.find(a => a.role === 'thumbnail') || primaryImageFor(item))
      : primaryImageFor(item);
    const token = String((Number(img.dataset.mofiraLoadToken) || 0) + 1);
    img.dataset.mofiraLoadToken = token;
    if (!asset && item?.deck === 'vocabulary') {
      if (!CURATION_MODE) { setImagePlaceholder(img, 'Foto belum dikurasi untuk entri ini'); return; }
      const placeholder = img.parentElement?.querySelector('.mofira-photo-placeholder');
      if (placeholder) { placeholder.hidden = false; placeholder.textContent = 'Mencari kandidat untuk ditinjau…'; }
      suggestedCommonsPhotoFor(item).then(candidate => {
        if (img.dataset.mofiraLoadToken !== token) return;
        if (!candidate) { setImagePlaceholder(img, 'Belum ada kandidat foto yang dapat ditinjau'); return; }
        if (img.id === 'sheetImage') showImageAttribution(candidate);
        applyImageAsset(img, item, candidate, token);
      }).catch(() => {
        if (img.dataset.mofiraLoadToken === token) setImagePlaceholder(img, 'Kandidat foto belum dapat dimuat');
      });
      return;
    }
    if (!asset) { setImagePlaceholder(img); return; }
    if (img.id === 'sheetImage') showImageAttribution(asset);
    applyImageAsset(img, item, asset, token);
  }
  function ensureImageObserver() {
    if (imageObserver || !('IntersectionObserver' in window)) return imageObserver;
    imageObserver = new IntersectionObserver(entries => {
      entries.forEach(entry => {
        if (!entry.isIntersecting) return;
        const target = entry.target; imageObserver.unobserve(target);
        const payload = target.__mofiraImagePayload;
        if (payload?.img) bindLazyImage(payload.img, payload.item, payload.variant);
      });
    }, { root: $q('#mainContent'), rootMargin: '240px 0px', threshold: 0.01 });
    return imageObserver;
  }
  function observeImage(img, item, variant) {
    // Observe the visible placeholder/thumb box, not the image itself: the img
    // intentionally starts hidden and therefore may have a zero-size box.
    const target = img.parentElement || img;
    target.__mofiraImagePayload = { img, item, variant };
    if ('IntersectionObserver' in window && $('#mainContent')) ensureImageObserver().observe(target);
    else bindLazyImage(img, item, variant);
  }

  // JLPT selectors are used only for Kosakata. Kanji keeps its original Lesson 1–14 controls.
  window.syncLessonSelect = function(selector, type, selected = 'all') {
    const select = $q(selector); if (!select) return;
    if (type !== 'vocabulary') return original.syncLessonSelect(selector, type, selected);
    const options = [new Option('Semua', 'all'), ...JLPT_LEVELS.map(level => new Option(level, level))];
    const safe = ['all', ...JLPT_LEVELS].includes(String(selected)) ? String(selected) : 'all';
    select.replaceChildren(...options); select.value = safe;
  };
  window.getVisibleCards = function() {
    if (activeDeckType === 'vocabulary') {
      const level = String(activeLesson || 'all').toUpperCase();
      // IMPORTANT: use the active `cards` sequence, not deckBank.vocabulary.
      // The latter is canonical catalogue order and discards the user's shuffle.
      const source = Array.isArray(cards) ? cards : deckBank.vocabulary;
      return source.filter(card => level === 'ALL' || String(card.jlptLevel || card.level || '').toUpperCase() === level);
    }
    return original.getVisibleCards();
  };
  function syncVocabularyPageIdentity(isVocabulary) {
    const title = $('#flashTitle');
    if (title) {
      const dot = title.querySelector('.title-dot') || Object.assign(document.createElement('span'), { className: 'title-dot', textContent: '.' });
      title.replaceChildren(document.createTextNode(isVocabulary ? 'Kosakata' : 'Kartu Belajar'), dot);
    }
    const subtitle = $('.flash-intro .muted');
    if (subtitle) subtitle.textContent = isVocabulary
      ? 'Pelajari tulisan Jepang, bacaan, dan arti kosakata JLPT.'
      : 'Kenali, ingat, dan kuasai satu per satu.';
    const navLabel = $('#navFlashcard span:last-child');
    if (navLabel) navLabel.textContent = isVocabulary ? 'Kosakata' : 'Kartu Belajar';
  }
  function isCuratedJlptEntry(item) { return JLPT_LEVELS.includes(String(item?.jlptLevel || item?.level || '').toUpperCase()); }
  window.renderDeckToolbar = function() {
    syncLessonSelect('#flashLesson', activeDeckType, activeLesson);
    const isVocabulary = activeDeckType === 'vocabulary';
    syncVocabularyPageIdentity(isVocabulary);
    const selected = isVocabulary
      ? (activeLesson === 'all' ? 'SEMUA KOSAKATA' : `JLPT ${activeLesson}`)
      : (activeLesson === 'all' ? 'SEMUA PELAJARAN' : `PELAJARAN ${activeLesson}`);
    $('#flashDeckLabel').textContent = `${isVocabulary ? 'KOSAKATA' : 'KANJI'} · ${selected}`;
    $('#flashDeckLabel').removeAttribute('title');
    const select = $('#flashLesson');
    const field = select?.closest('.lesson-select-wrap');
    const caption = field?.querySelector('.mofira-picker-caption') || field?.querySelector(':scope > span');
    if (caption) caption.textContent = isVocabulary ? 'TINGKAT' : 'PELAJARAN';
    if (select) select.setAttribute('aria-label', isVocabulary ? 'Pilih tingkat JLPT kartu belajar' : 'Pilih pelajaran Kanji kartu belajar');
    const trigger = select?._mofiraPicker?.querySelector('.mofira-picker-trigger');
    if (trigger) trigger.setAttribute('aria-label', `${isVocabulary ? 'Pilih tingkat JLPT kartu belajar' : 'Pilih pelajaran Kanji kartu belajar'}: ${isVocabulary ? (activeLesson === 'all' ? 'Semua tingkat' : activeLesson) : (activeLesson === 'all' ? 'Semua pelajaran' : `Pelajaran ${activeLesson}`)}`);
    // Refresh the shared picker heading after the label tingkat/pelajaran yang terlihat changes.
    window.mofiraRefreshPickers?.();
    renderFocusMode();
  };

  function ensureFlashVisual() {
    // Text edition: make sure no legacy photo visual is left in the card DOM.
    $q('#vocabFlashVisual')?.remove();
    $q('#flashCard')?.classList.remove('vocab-image-mode', 'vocab-empty-level');
  }
  function renderVocabFlashcard(card) {
    ensureFlashVisual();
    const flash = $q('#flashCard');
    flash?.classList.remove('vocab-image-mode', 'vocab-empty-level', 'vocab-answer-only');
    const headword = String(card?.displayWord || card?.kanji || card?.word || '').trim();
    const reading = String(card?.reading || '').trim();
    const frontWord = $q('#cardWord');
    if (frontWord) {
      frontWord.textContent = headword || '—';
      const length = Math.max(1, Array.from(headword).length);
      frontWord.style.fontSize = `clamp(34px, ${Math.min(19, Math.max(10, 72 / length))}vw, ${length > 8 ? 46 : length > 5 ? 58 : 76}px)`;
    }
    const secondary = $q('#cardSecondary');
    if (secondary) { secondary.textContent = ''; secondary.hidden = true; }
    const category = $q('#cardCategory');
    if (category) category.textContent = `JLPT ${card?.jlptLevel || '—'} · KOSAKATA`;
    const frontType = $q('#frontCardType'); if (frontType) frontType.textContent = 'BELAJAR KOSAKATA';
    const footer = $q('#cardFooterLabel'); if (footer) footer.textContent = 'KOSAKATA JEPANG';

    const answerReading = $q('#answerReading');
    const hasSeparateReading = !!reading && normalizedAnswer(reading) !== normalizedAnswer(headword);
    if (answerReading) {
      answerReading.hidden = !hasSeparateReading;
      answerReading.textContent = hasSeparateReading ? reading : '';
      answerReading.setAttribute('aria-label', hasSeparateReading ? `Bacaan: ${reading}` : '');
    }
    const answerWord = $q('#answerWord');
    if (answerWord) { answerWord.textContent = ''; answerWord.hidden = true; }
    const extra = $q('#answerReadingExtra');
    if (extra) {
      const pos = partOfSpeechLabel(card || {});
      extra.textContent = pos && pos !== 'Jenis kata belum diverifikasi' ? pos : 'Kelas kata belum diverifikasi';
      extra.hidden = !extra.textContent;
    }
    const meaning = $q('#answerMeaning');
    if (meaning) meaning.textContent = capitalizeUiStart(displayMeaning(card || {}) || 'Arti Indonesia belum tersedia.');
    // Vocabulary flashcards use recall of the written form; examples remain in Kamus detail.
    const example = $q('#answerExample'); if (example) { example.hidden = true; example.textContent = ''; }
    const translation = $q('#answerTranslation'); if (translation) { translation.hidden = true; translation.textContent = ''; }
  }
  window.renderFlashcard = function() {
    ensureFlashVisual();
    const flash = $q('#flashCard');
    const importButton = $q('#vocabEmptyImport');
    if (activeDeckType !== 'vocabulary') {
      flash?.classList.remove('vocab-image-mode', 'vocab-empty-level', 'vocab-answer-only');
      if (importButton) importButton.hidden = true;
      return original.renderFlashcard();
    }
    const visible = getVisibleCards();
    if (!visible.length) {
      original.renderFlashcard();
      flash?.classList.remove('vocab-image-mode', 'vocab-empty-level', 'vocab-answer-only');
      const catalogReady = onlineCatalogLoadedCount() > 0;
      const word = $q('#cardWord'); if (word) word.textContent = '—';
      const meaning = $q('#answerMeaning');
      if (meaning) meaning.textContent = catalogReady ? 'Tidak ada kosakata pada filter ini.' : 'Katalog belum dimuat. Periksa koneksi, lalu muat ulang katalog dari Kamus.';
      if (!catalogReady) {
        let retry = $q('#vocabEmptyImport');
        if (!retry) {
          retry = document.createElement('button'); retry.id = 'vocabEmptyImport'; retry.type = 'button'; retry.className = 'vocab-empty-import';
          retry.textContent = 'Coba muat katalog lagi';
          retry.addEventListener('click', () => requestVocabularyCatalog(activeLesson || 'all').catch(error => showToast(error.message)));
          flash?.after(retry);
        }
        retry.hidden = false;
      } else if (importButton) importButton.hidden = true;
      return;
    }
    if (importButton) importButton.hidden = true;
    original.renderFlashcard();
    renderVocabFlashcard(visible[currentCard]);
  };

  function dictionaryLevelOptions(selected) { syncLessonSelect('#dictionaryLesson', 'vocabulary', selected); }
  const VOCAB_TOPIC_ORDER = [
    'Angka & jumlah', 'Warna', 'Waktu & kalender', 'Orang & keluarga',
    'Makanan & minuman', 'Tempat & transportasi', 'Sekolah & pekerjaan',
    'Alam & cuaca', 'Benda sehari-hari', 'Kosakata lainnya'
  ];
  const VOCAB_TOPIC_RULES = [
    ['Angka & jumlah', /\b(angka|nomor|bilangan|jumlah|menghitung|hitungan|pertama|kedua|ketiga|sekali|dua kali|setengah|seperempat|lusin|ratus|ribu|juta|banyak|sedikit|beberapa)\b/u, /[一二三四五六七八九十百千万億零〇]/u],
    ['Warna', /\b(warna|merah|biru|hijau|kuning|hitam|putih|ungu|merah muda|jingga|oranye|cokelat|abu-abu|emas|perak)\b/u, /(赤|青|白|黒|黄色|緑|紫|茶色|灰色)/u],
    ['Waktu & kalender', /\b(waktu|jam|menit|detik|hari|minggu|bulan|tahun|tanggal|hari ini|besok|kemarin|pagi|siang|sore|malam|akhir pekan|musim|kalender|senin|selasa|rabu|kamis|jumat|sabtu|minggu)\b/u, /(時間|時刻|今日|明日|昨日|朝|昼|夜|午前|午後|曜日|月曜日|火曜日|水曜日|木曜日|金曜日|土曜日|日曜日|先週|来週|毎日|月|年)/u],
    ['Orang & keluarga', /\b(orang|manusia|laki-laki|perempuan|anak|keluarga|ayah|ibu|orang tua|kakak|adik|kakek|nenek|teman|tamu|pelanggan|guru|murid|dokter)\b/u, /(人|家族|父|母|兄|姉|弟|妹|祖父|祖母|友達|先生|学生|医者)/u],
    ['Makanan & minuman', /\b(makanan|minuman|sarapan|makan siang|makan malam|nasi|beras|roti|daging|ikan|sayur|buah|apel|pisang|telur|susu|kopi|teh|air|sup|mi|kue|gula|garam|memasak|restoran)\b/u, /(食|飲|飯|米|肉|魚|野菜|果物|水|茶|牛乳|卵|料理|酒|パン|店)/u],
    ['Tempat & transportasi', /\b(tempat|lokasi|alamat|stasiun|bandara|kereta|bus|taksi|mobil|sepeda|jalan|jembatan|gedung|hotel|rumah sakit|toko|pasar|taman|kota|desa|negara|rumah|kamar|pintu masuk|pintu keluar)\b/u, /(場所|駅|空港|電車|列車|バス|車|自転車|道|道路|橋|建物|ホテル|病院|店|市場|公園|町|村|国|家|部屋|入口|出口)/u],
    ['Sekolah & pekerjaan', /\b(sekolah|kelas|pelajaran|belajar|pendidikan|buku|buku catatan|kertas|pena|pensil|kantor|perusahaan|bisnis|pekerjaan|kerja|rapat|ujian|tes|pekerjaan rumah|universitas|kampus)\b/u, /(学校|教室|授業|勉強|学習|本|ノート|紙|ペン|会社|仕事|職業|会議|試験|宿題|大学)/u],
    ['Alam & cuaca', /\b(alam|cuaca|hujan|salju|angin|awan|matahari|bulan|bintang|langit|gunung|sungai|laut|danau|pohon|bunga|tanaman|hutan|hewan|burung|anjing|kucing|bumi|api|batu)\b/u, /(天気|雨|雪|風|雲|太陽|月|星|空|山|川|海|湖|木|花|植物|森|動物|鳥|犬|猫|石)/u],
    ['Benda sehari-hari', /\b(benda|barang|alat|peralatan|perabot|pakaian|baju|sepatu|tas|payung|telepon|ponsel|komputer|kamera|mesin|kunci|pintu|jendela|meja|kursi|tempat tidur|kotak|botol|cangkir|piring|dapur|kamar mandi)\b/u, /(物|道具|家具|服|衣服|靴|鞄|傘|電話|携帯|コンピューター|機械|鍵|扉|窓|机|椅子|ベッド|箱|瓶|皿|台所|風呂)/u]
  ];
  function vocabularyTopicLabel(item) {
    const explicit = String(item?.topicLabel || item?.topic || item?.categoryLabel || '').trim();
    if (explicit && VOCAB_TOPIC_ORDER.includes(explicit)) return explicit;
    const glossValues = [
      ...(Array.isArray(item?.photoSearchTerms) ? item.photoSearchTerms : []),
      item?.meaningIndonesianDraft, item?.meaning, item?.photoConcept
    ];
    const gloss = glossValues.map(value => typeof value === 'string' ? value : String(value?.text || value?.meaning || '')).join(' ').toLocaleLowerCase('id');
    const word = String(item?.displayWord || item?.kanji || item?.word || '');
    for (const [label, indonesianPattern, japanesePattern] of VOCAB_TOPIC_RULES) {
      if (indonesianPattern.test(gloss) || japanesePattern.test(word)) return label;
    }
    return 'Kosakata lainnya';
  }
  function sortVocabularyEntries(entries) {
    const levelOrder = new Map(JLPT_LEVELS.map((level, index) => [level, index]));
    return entries.slice().sort((a, b) => {
      const level = (levelOrder.get(String(a.jlptLevel || '').toUpperCase()) ?? 9) - (levelOrder.get(String(b.jlptLevel || '').toUpperCase()) ?? 9);
      if (level) return level;
      return String(a.reading || a.word || '').localeCompare(String(b.reading || b.word || ''), 'ja') || String(a.word || '').localeCompare(String(b.word || ''), 'ja');
    });
  }
  function dictionaryVocabMatches() {
    const query = ($('#dictionarySearch')?.value || '').trim().toLocaleLowerCase('id');
    const level = activeDictionaryLesson || 'all';
    const matches = dictionary.filter(item => {
      if (item.deck !== 'vocabulary') return false;
      if (level !== 'all' && String(item.jlptLevel || '') !== level) return false;
      const examples = [item.example, item.translation, ...(item.examples || []).flatMap(example => [example.jp, example.id, example.translation])].filter(Boolean).join(' ');
      const haystack = `${item.displayWord || ''} ${item.word || ''} ${item.kanji || ''} ${item.reading || ''} ${item.rawReading || ''} ${item.meaning || ''} ${partOfSpeechLabel(item)} ${examples}`.toLocaleLowerCase('id');
      return !query || haystack.includes(query);
    });
    const grouped = new Map(VOCAB_TOPIC_ORDER.map(label => [label, []]));
    for (const item of matches) grouped.get(vocabularyTopicLabel(item)).push(item);
    return VOCAB_TOPIC_ORDER.flatMap(label => sortVocabularyEntries(grouped.get(label)));
  }
  function ensureDictionaryReviewFilter() {
    $('#dictionaryReviewFilter')?.closest('.morii-review-filter-row')?.remove();
    $q('#dictionaryReviewFilter')?.remove();
  }
  function ensureDictionaryPhotoQueue() {
    if (!CURATION_MODE) { $('#moriiPhotoQueueDashboard')?.remove(); return; }
    const list = $('#dictionaryList');
    if (!list || $('#moriiPhotoQueueDashboard')) return;
    const dashboard = document.createElement('section');
    dashboard.id = 'moriiPhotoQueueDashboard';
    dashboard.className = 'morii-photo-queue-dashboard';
    dashboard.hidden = activeDeckType !== 'vocabulary';
    dashboard.innerHTML = `
      <div class="morii-photo-queue-top"><span class="eyebrow">WORKSPACE KURASI</span><b>Progres foto kosakata</b><p id="moriiPhotoQueueStats">Memuat statistik katalog…</p></div>
      <div class="morii-photo-queue-metrics"><span><b id="moriiPhotoApprovedCount">0</b><small>Foto disetujui</small></span><span><b id="moriiPhotoPendingCount">0</b><small>Belum ada foto</small></span><span><b id="moriiPhotoCandidateCount">0</b><small>Entri dengan kandidat</small></span><span><b id="moriiPhotoFailedCount">0</b><small>Pencarian gagal</small></span></div>
      <div class="morii-photo-batch-size"><label for="moriiPhotoBatchSize">Jumlah per pencarian</label><select id="moriiPhotoBatchSize"><option value="5">5 entri</option><option value="10">10 entri</option><option value="25">25 entri</option></select></div>
      <div class="morii-photo-queue-actions"><button type="button" id="moriiPhotoQueueNext">Buka entri berikutnya</button><button type="button" id="moriiPhotoBatchSearch">Cari kandidat berikutnya</button><button type="button" id="moriiPhotoBatchCancel" disabled>Batalkan pencarian</button><button type="button" id="moriiPhotoResetSkipped">Ulangi entri yang dilewati</button></div>
      <progress id="moriiPhotoBatchProgress" max="5" value="0"></progress><p id="moriiPhotoQueueStatus" class="morii-online-note">Katalog gambar belum diperiksa.</p>`;
    const heading = $('#dictionarySectionTitle')?.closest('.dictionary-section-heading');
    if (heading) heading.after(dashboard); else list.before(dashboard);
    $('#moriiPhotoQueueNext').addEventListener('click', () => openNextPendingPhotoEntry(false).catch(error => showToast(error.message)));
    $('#moriiPhotoBatchSearch').addEventListener('click', () => batchSearchNextPhotoCandidates().catch(error => showToast(error.message)));
    $('#moriiPhotoBatchCancel').addEventListener('click', () => photoBatchAbortController?.abort());
    $('#moriiPhotoResetSkipped').addEventListener('click', async () => { photoReviewSkippedIds.clear(); await idbDelete(STORE_META, 'photo-review-skips'); await updatePhotoQueueDashboard(); showToast('Daftar entri yang dilewati sudah dikosongkan.'); });
  }
  async function updatePhotoQueueDashboard() {
    const root = $('#moriiPhotoQueueDashboard');
    if (!root || !CURATION_MODE) return;
    root.hidden = activeDeckType !== 'vocabulary';
    if (root.hidden) return;
    const entries = dictionary.filter(item => item.deck === 'vocabulary');
    const approved = entries.filter(item => hasApprovedMainVocabularyPhoto(item)).length;
    const metas = await idbAll(STORE_META).catch(() => []);
    const photoRows = metas.filter(row => String(row.key || '').startsWith('photo-candidates:'));
    const byId = new Map(photoRows.map(row => [String(row.key).slice('photo-candidates:'.length), row]));
    const rows = entries.map(item => byId.get(String(item.id))).filter(Boolean);
    const withCandidates = rows.filter(row => Array.isArray(row.candidates) && row.candidates.length > 0 && !row.searchError).length;
    const failed = rows.filter(row => !!row.searchError).length;
    const pending = entries.length - approved;
    $('#moriiPhotoApprovedCount').textContent = approved.toLocaleString('id-ID');
    $('#moriiPhotoPendingCount').textContent = pending.toLocaleString('id-ID');
    $('#moriiPhotoCandidateCount').textContent = withCandidates.toLocaleString('id-ID');
    $('#moriiPhotoFailedCount').textContent = failed.toLocaleString('id-ID');
    const countsByLevel = JLPT_LEVELS.map(level => `${level} ${entries.filter(item => item.jlptLevel === level).length.toLocaleString('id-ID')}`).join(' · ');
    $('#moriiPhotoQueueStats').textContent = `${entries.length.toLocaleString('id-ID')} entri tersedia · ${countsByLevel}. ${rows.length.toLocaleString('id-ID')} pernah dicari.`;
    const level = activeDictionaryLesson === 'all' ? 'semua level' : activeDictionaryLesson;
    $('#moriiPhotoQueueStatus').textContent = `Filter kamus: ${level}. ${withCandidates.toLocaleString('id-ID')} entri memiliki kandidat; ${failed.toLocaleString('id-ID')} pencarian gagal. Kandidat tidak disetujui otomatis.`;
  }
  function currentPhotoQueueEntries() {
    return sortVocabularyEntries(dictionary.filter(item => item.deck === 'vocabulary' &&
      (activeDictionaryLesson === 'all' || String(item.jlptLevel || '').toUpperCase() === String(activeDictionaryLesson).toUpperCase())));
  }
  async function openNextPendingPhotoEntry(skipCurrent = false) {
    const entries = currentPhotoQueueEntries();
    if (!entries.length) throw new Error('Katalog kosakata belum dimuat. Buka mode Kosakata dan muat katalog N5–N1.');
    if (skipCurrent && activeDictionaryItem?.deck === 'vocabulary') {
      photoReviewSkippedIds.add(String(activeDictionaryItem.id));
      await idbPut(STORE_META, { key: 'photo-review-skips', ids: [...photoReviewSkippedIds] });
    }
    const current = entries.findIndex(item => item.id === activeDictionaryItem?.id);
    for (let offset = 1; offset <= entries.length; offset++) {
      const index = (Math.max(-1, current) + offset) % entries.length;
      const item = entries[index];
      if (!hasApprovedMainVocabularyPhoto(item) && !photoReviewSkippedIds.has(String(item.id))) {
        openDictionaryItem(item);
        return item;
      }
    }
    throw new Error('Tidak ada entri foto yang tersisa pada filter ini. Hapus daftar Lewati jika ingin mengulang pemeriksaan.');
  }
  function downloadJsonFile(filename, payload) {
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a'); anchor.href = url; anchor.download = filename;
    document.body.append(anchor); anchor.click(); anchor.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1500);
  }
  function collectApprovedVocabularyPhotoAssets() {
    const assets = [];
    for (const entry of Object.values(vocabCatalog)) {
      for (const asset of entry?.images || []) {
        if (window.MoriiOnlineData?.isApprovedVocabularyPhotoAsset?.(asset)) {
          assets.push({ ...asset, entryId: entry.id || asset.entryId || '' });
        }
      }
    }
    const seen = new Set();
    return assets.filter(asset => { const key = `${asset.word}|${asset.reading}|${asset.url}`; if (seen.has(key)) return false; seen.add(key); return true; });
  }
  async function exportApprovedPhotoCatalog() {
    const assets = collectApprovedVocabularyPhotoAssets();
    if (!assets.length) throw new Error('Belum ada foto Kosakata yang disetujui untuk diekspor.');
    downloadJsonFile('morii-vocabulary-photos-approved.json', { schemaVersion: 1, generatedAt: new Date().toISOString(), provider: 'Wikimedia Commons', assets });
    showToast(`${assets.length.toLocaleString('id-ID')} foto terkurasi diekspor.`);
  }
  async function exportPhotoCandidateQueue() {
    const rows = await idbAll(STORE_META);
    const queue = rows.filter(row => String(row.key || '').startsWith('photo-candidates:')).map(row => ({ key: row.key, expiresAt: row.expiresAt || null, candidates: row.candidates || [] }));
    if (!queue.length) throw new Error('Belum ada kandidat foto yang tersimpan. Jalankan pencarian kandidat terlebih dahulu.');
    downloadJsonFile('morii-vocabulary-photo-candidate-queue.json', { schemaVersion: 1, generatedAt: new Date().toISOString(), queue });
    showToast(`${queue.length.toLocaleString('id-ID')} entri kandidat diekspor.`);
  }
  async function batchSearchNextPhotoCandidates() {
    if (photoBatchAbortController) throw new Error('Pencarian batch sedang berjalan.');
    const entries = currentPhotoQueueEntries();
    const metaRows = await idbAll(STORE_META).catch(() => []);
    const cached = new Set(metaRows.filter(row => String(row.key || '').startsWith('photo-candidates:') && Number(row.expiresAt || 0) > Date.now() && !row.searchError).map(row => String(row.key).slice('photo-candidates:'.length)));
    const batch = entries.filter(item => !hasApprovedMainVocabularyPhoto(item) && !cached.has(String(item.id)) && !photoReviewSkippedIds.has(String(item.id))).slice(0, Math.max(1, Math.min(25, Number($('#moriiPhotoBatchSize')?.value || 5))));
    if (!batch.length) throw new Error('Tidak ada entri baru untuk dicari pada filter ini.');
    const controller = new AbortController(); photoBatchAbortController = controller;
    const progress = $('#moriiPhotoBatchProgress'); if (progress) { progress.max = batch.length; progress.value = 0; }
    const button = $('#moriiPhotoBatchSearch'); const cancel = $('#moriiPhotoBatchCancel');
    if (button) button.disabled = true; if (cancel) cancel.disabled = false;
    const status = $('#moriiPhotoQueueStatus');
    let done = 0, withCandidates = 0, failed = 0;
    try {
      for (const item of batch) {
        if (controller.signal.aborted) break;
        try {
          const result = await window.MoriiOnlineData.searchCommonsPhotoCandidates(item, { limit: 8, perQueryLimit: 5, signal: controller.signal });
          await idbPut(STORE_META, { key: `photo-candidates:${item.id}`, candidates: result.candidates, queries: result.queries || [], searchedAt: new Date().toISOString(), expiresAt: Date.now() + 30 * 24 * 60 * 60 * 1000 });
          if (result.candidates.length) withCandidates++;
        } catch (error) {
          if (error?.name === 'AbortError') break;
          failed++;
          await idbPut(STORE_META, { key: `photo-candidates:${item.id}`, candidates: [], searchError: String(error?.message || error), searchedAt: new Date().toISOString(), expiresAt: Date.now() + 60 * 60 * 1000 }).catch(() => {});
        }
        done++;
        if (progress) progress.value = done;
        if (status) status.textContent = `Pencarian kandidat ${done}/${batch.length}. Ada foto berlisensi untuk ${withCandidates}; tidak ada kandidat/terjadi error: ${failed}. Hasil belum disetujui.`;
      }
    } finally {
      photoBatchAbortController = null;
      if (button) button.disabled = false; if (cancel) cancel.disabled = true;
      await updatePhotoQueueDashboard();
    }
    showToast(`Pencarian selesai: ${done} entri diproses, ${withCandidates} memiliki kandidat. Periksa satu per satu sebelum menyetujui.`);
  }

  function renderVocabularyDictionary() {
    const query = ($('#dictionarySearch')?.value || '').trim();
    dictionaryLevelOptions(activeDictionaryLesson || 'all');
    const matches = dictionaryVocabMatches();
    dictionaryItemsForSwipe = matches;
    dictionarySwipeIndex = 0;
    const list = $('#dictionaryList'); if (!list) return;
    $('#dictionaryEyebrow').textContent = query ? 'HASIL PENCARIAN' : 'KOLEKSI JLPT';
    $('#dictionarySectionTitle').textContent = query ? 'Hasil pencarian' : 'Kosakata';
    $('#clearSearch').hidden = !query;
    $('#resultCount').textContent = `${matches.length.toLocaleString('id-ID')} MATERI`;
    $('#dictionaryEmpty').hidden = matches.length > 0;
    list.hidden = matches.length === 0;
    if (!matches.length) {
      const isFirstImport = !query && activeDictionaryLesson === 'all' && vocabularyCards.length === 0;
      const title = isFirstImport ? 'Katalog Kosakata online belum dimuat' : (activeDictionaryLesson === 'all' ? 'Belum ada hasil' : `Katalog ${activeDictionaryLesson} belum tersedia`);
      const detail = isFirstImport
        ? (onlineCatalogError
            ? `Katalog gagal dimuat: ${onlineCatalogError} Periksa koneksi internet, lalu coba lagi.`
            : 'Katalog JLPT N5–N1 dimuat langsung dari sumber online. Pastikan perangkat terhubung ke internet.')
        : (query ? 'Coba kata lain atau periksa ejaan pencarianmu.' : `Belum ada entri untuk ${activeDictionaryLesson}.`);
      $('#dictionaryEmpty').querySelector('b').textContent = title;
      $('#dictionaryEmpty').querySelector('p').textContent = detail;
      let importButton = $('#dictionaryImportCatalog');
      if (isFirstImport && !importButton) {
        importButton = document.createElement('button'); importButton.id = 'dictionaryImportCatalog'; importButton.type = 'button';
        importButton.textContent = onlineCatalogError ? 'Coba muat katalog lagi' : 'Muat katalog online';
        importButton.addEventListener('click', async () => {
          importButton.disabled = true;
          importButton.textContent = 'Memuat katalog…';
          try {
            const result = await requestVocabularyCatalog(activeDictionaryLesson || 'all');
            showToast(`${result.entries.toLocaleString('id-ID')} kosakata berhasil dimuat.`);
          } catch (error) {
            showToast(error.message || 'Katalog gagal dimuat. Periksa koneksi internet.');
            renderDictionary();
          } finally {
            importButton.disabled = false;
            if (importButton.isConnected) importButton.textContent = onlineCatalogError ? 'Coba muat katalog lagi' : 'Muat katalog online';
          }
        });
        $('#dictionaryEmpty').append(importButton);
      }
      if (importButton) {
        importButton.hidden = !isFirstImport;
        if (!importButton.disabled) importButton.textContent = onlineCatalogError ? 'Coba muat katalog lagi' : 'Muat katalog online';
      }
    } else {
      const importButton = $('#dictionaryImportCatalog'); if (importButton) importButton.hidden = true;
    }
    const visible = matches.slice(0, dictionaryVisibleLimit);
    list.replaceChildren();
    let currentTopic = '';
    const topicCounts = new Map();
    matches.forEach(item => { const topic = vocabularyTopicLabel(item); topicCounts.set(topic, (topicCounts.get(topic) || 0) + 1); });
    visible.forEach(item => {
      const topic = vocabularyTopicLabel(item);
      if (topic !== currentTopic) {
        currentTopic = topic;
        const heading = document.createElement('div'); heading.className = 'dictionary-topic-heading';
        const label = document.createElement('b'); label.textContent = topic;
        const count = document.createElement('small'); count.textContent = `${(topicCounts.get(topic) || 0).toLocaleString('id-ID')} kosakata`;
        heading.append(label, count); list.append(heading);
      }
      const button = document.createElement('button'); button.type = 'button'; button.className = 'dictionary-item is-vocabulary';
      button.dataset.dictionaryId = item.id;
      const headword = String(item.displayWord || item.kanji || item.word || '').trim();
      const hasKanji = /[\u3400-\u4DBF\u4E00-\u9FFF\uF900-\uFAFF]/u.test(headword);
      const tile = document.createElement('span');
      tile.className = `dictionary-kanji ${hasKanji ? 'dictionary-kanji-tile' : 'dictionary-kana-tile'}`;
      const glyphCount = Math.max(1, Array.from(headword).length);
      const shellWidth = document.querySelector('.app-shell')?.clientWidth || window.innerWidth || 390;
      const maxTileWidth = Math.max(72, Math.min(160, Math.floor(shellWidth * .40)));
      // Match the Kanji dictionary tile geometry and typography in both decks.
      const tileFontSize = Math.max(11, Math.min(30, Math.floor((maxTileWidth - 18) / glyphCount)));
      const tileWidth = Math.max(72, Math.min(maxTileWidth, Math.ceil(glyphCount * tileFontSize + 18)));
      tile.textContent = headword;
      tile.title = headword;
      tile.setAttribute('aria-label', `Kosakata ${headword}`);
      tile.style.setProperty('--dict-tile-width', `${tileWidth}px`);
      tile.style.width = `${tileWidth}px`;
      tile.style.setProperty('font-size', `${tileFontSize}px`, 'important');

      const info = document.createElement('span'); info.className = 'dictionary-word-info';
      const top = document.createElement('span'); top.className = 'dictionary-word-top';
      const reading = String(item.reading || '').trim();
      // Keep the reading on the content column; JLPT and POS share a compact
      // right-hand metadata rail aligned to the trailing chevron.
      if (reading) {
        const word = document.createElement('b'); word.className = 'dictionary-outside-term'; word.textContent = reading; top.append(word);
      }
      const meaning = document.createElement('span'); meaning.className = 'dictionary-meaning';
      meaning.textContent = capitalizeUiStart(concisePrimaryMeanings(displayMeaning(item)));
      info.append(top, meaning);

      const sideMeta = document.createElement('span'); sideMeta.className = 'dictionary-side-meta';
      sideMeta.setAttribute('aria-label', `Tingkat ${String(item.jlptLevel || 'JLPT').toUpperCase()}, ${partOfSpeechLabel(item)}`);
      const level = document.createElement('span'); level.className = 'dictionary-level-pill';
      level.textContent = String(item.jlptLevel || 'JLPT').toUpperCase();
      const type = document.createElement('span'); type.className = 'dictionary-pos-pill';
      type.textContent = partOfSpeechLabel(item);
      sideMeta.append(level, type);

      const arrow = document.createElement('span'); arrow.className = 'dictionary-chevron'; arrow.textContent = '›';
      button.append(tile, info, sideMeta, arrow);
      button.addEventListener('click', () => {
        dictionarySwipeIndex = dictionaryItemsForSwipe.findIndex(entry => entry.id === item.id);
        openDictionaryItem(item);
      });
      list.append(button);
    });
    let more = $('#dictionaryLoadMore');
    if (!more) { more = document.createElement('button'); more.id = 'dictionaryLoadMore'; more.type = 'button'; more.className = 'dictionary-load-more'; list.after(more); more.addEventListener('click', () => { dictionaryVisibleLimit += 80; renderDictionary(); }); }
    more.hidden = visible.length >= matches.length || matches.length === 0;
    more.textContent = `Muat ${Math.min(80, matches.length - visible.length)} materi lagi · ${visible.length}/${matches.length}`;
    renderRecentSearches();
  }
  window.renderDictionary = function() {
    const isDokkaiMode = state.settings.focusMode === 'dokkai';
    const dictionaryDeckType = isDokkaiMode ? 'kanji' : activeDeckType;
    if (dictionaryDeckType !== 'vocabulary') {
      if (isDokkaiMode && activeDictionaryLesson !== 'all' && !lessonNumbers('kanji').map(String).includes(String(activeDictionaryLesson))) activeDictionaryLesson = 'all';
      const query = ($('#dictionarySearch')?.value || '').trim().toLocaleLowerCase('id');
      const lesson = activeDictionaryLesson || 'all';
      dictionaryItemsForSwipe = dictionary.filter(item => {
        if (item.deck !== 'kanji') return false;
        if (lesson !== 'all' && String(item.lesson) !== String(lesson)) return false;
        const haystack = `${item.displayWord || ''} ${item.word || ''} ${item.kanji || ''} ${item.reading || ''} ${item.rawReading || ''} ${item.meaning || ''} ${item.romaji || ''} ${item.onyomi || ''} ${item.kunyomi || ''}`.toLocaleLowerCase('id');
        return !query || haystack.includes(query);
      });
      return original.renderDictionary();
    }
    renderVocabularyDictionary();
  };

  function buildKanjiBreakdownForVocabulary(item) {
    const panel = $('#sheetKanjiReadings');
    const details = $('#sheetKanjiReadingDetails');
    const note = $('#sheetReadingUsageNote');
    const word = String(item?.displayWord || item?.kanji || item?.word || '');
    const glyphs = window.MoriiKanjiReadings?.uniqueKanjiFromWord
      ? window.MoriiKanjiReadings.uniqueKanjiFromWord(word)
      : (typeof uniqueKanjiFromWord === 'function' ? uniqueKanjiFromWord(word) : []);
    if (!panel) return;
    panel.hidden = glyphs.length === 0;
    if (!glyphs.length) {
      details?.replaceChildren();
      if (note) { note.hidden = true; note.textContent = ''; }
      return;
    }
    const heading = panel.querySelector('.sheet-reading-panel-head span');
    if (heading) heading.textContent = 'KANJI BREAKDOWN · ONYOMI / KUNYOMI';
    const renderer = window.MoriiKanjiReadings?.renderKanjiReadingPanel || window.renderKanjiReadingPanel;
    if (typeof renderer === 'function') {
      Promise.resolve(renderer({ ...item, word })).catch(() => {
        if (!details) return;
        const state = document.createElement('div'); state.className = 'sheet-reading-state';
        state.textContent = 'Data Onyomi dan Kunyomi belum berhasil dimuat. Coba buka kembali saat perangkat terhubung ke internet.';
        details.replaceChildren(state);
      });
    } else if (details) {
      const state = document.createElement('div'); state.className = 'sheet-reading-state';
      state.textContent = 'Modul bacaan Kanji belum tersedia.';
      details.replaceChildren(state);
    }
  }
  function ensureDictionaryHeader() {
    const sheet = $('#dictionarySheet');
    if (!sheet) return;
    let topbar = sheet.querySelector('.sheet-topbar');
    if (!topbar) {
      topbar = document.createElement('div'); topbar.className = 'sheet-topbar';
      const handle = sheet.querySelector('.sheet-handle');
      const close = sheet.querySelector('.sheet-close');
      sheet.insertBefore(topbar, sheet.firstElementChild);
      if (handle) topbar.append(handle);
      if (close) topbar.append(close);
    }
    if (sheet.dataset.moriiCloseWired !== 'true') {
      sheet.dataset.moriiCloseWired = 'true';
      sheet.addEventListener('click', event => {
        const close = event.target.closest('[data-close-sheet]');
        if (!close) return;
        event.preventDefault(); event.stopImmediatePropagation();
        window.closeSheet();
      }, true);
      const backdrop = $('#sheetBackdrop');
      backdrop?.addEventListener('click', event => {
        event.preventDefault(); event.stopImmediatePropagation();
        window.closeSheet();
      }, true);
    }
  }
  function ensureDictionaryImage() {
    const sheet = $('#dictionarySheet'); if (!sheet) return;
    ensureDictionaryHeader();
    if ($('#sheetImageWrap')) return;
    const wrap = document.createElement('div'); wrap.id = 'sheetImageWrap'; wrap.className = 'sheet-image-wrap';
    wrap.innerHTML = '<div class="sheet-image-frame"><img id="sheetImage" alt="" hidden><div class="mofira-photo-placeholder">Mencari foto yang sesuai…</div></div><div id="sheetImageAttribution" class="sheet-image-attribution" hidden></div><div id="sheetImageGallery" class="sheet-image-gallery"></div>';
    const heading = sheet.querySelector('.sheet-word-kicker');
    if (heading) sheet.insertBefore(wrap, heading); else sheet.prepend(wrap);
  }
  function ensureDictionaryReviewTools() {
    if (!CURATION_MODE) { $('#moriiVocabularyReview')?.remove(); return; }
    const sheet = $('#dictionarySheet'); if (!sheet || $('#moriiVocabularyReview')) return;
    const panel = document.createElement('section');
    panel.id = 'moriiVocabularyReview'; panel.className = 'morii-vocabulary-review'; panel.hidden = true;
    panel.innerHTML = `
      <div class="morii-review-heading"><span class="eyebrow">KAMUS MORII</span><h3>Arti, contoh & foto</h3><p id="moriiReviewStatus">Memuat metadata sumber…</p></div>
      <label><span>Arti bahasa Indonesia</span><textarea id="moriiMeaningInput" rows="2" placeholder="Tulis arti Indonesia yang sudah diperiksa"></textarea></label>
      <label><span>Kelas kata (POS)</span><input id="moriiPosInput" type="text" placeholder="Contoh: Kata benda / Kata kerja / Kata sifat-i"></label>
      <p id="moriiPosSourceStatus" class="morii-online-note"></p>
      <label><span>Contoh kalimat Jepang</span><textarea id="moriiExampleInput" rows="2" placeholder="Contoh Jepang yang sesuai dengan kata ini"></textarea></label>
      <label><span>Furigana contoh (format {漢字|かな})</span><textarea id="moriiExampleFuriganaInput" rows="2" placeholder="{学生|がくせい}です。"></textarea></label>
      <p id="moriiFuriganaReviewState" class="morii-online-note">Periksa bahwa setiap Kanji pada contoh memiliki Furigana yang tepat.</p>
      <label><span>Terjemahan contoh Indonesia</span><textarea id="moriiExampleTranslationInput" rows="2" placeholder="Terjemahan Indonesia yang sudah diperiksa"></textarea></label>
      <label><span>Nama reviewer</span><input id="moriiReviewerInput" type="text" maxlength="60" autocomplete="name" placeholder="Nama / inisial pemeriksa"></label>
      <button type="button" id="moriiSaveEntryReview" class="morii-review-primary">Simpan hasil review arti & contoh</button>
      <button type="button" id="moriiNextPendingEntry" class="morii-review-secondary">Buka entri berikutnya yang belum lengkap</button>
      <p id="moriiLearningReady" class="morii-online-note"></p>
      <div class="morii-source-note"><span>Referensi data</span><a id="moriiEntrySource" target="_blank" rel="noopener noreferrer">OpenJLPT · CC BY-SA 4.0</a><small id="moriiEntrySourceNote">Level JLPT merupakan klasifikasi referensi komunitas, bukan daftar resmi JLPT.</small></div>
      <section class="morii-photo-review" aria-labelledby="moriiPhotoHeading">
        <div class="morii-review-heading"><span class="eyebrow">KURASI VISUAL</span><h3 id="moriiPhotoHeading">Foto utama kosakata</h3><p id="moriiPhotoReviewStatus">Foto belum dikurasi untuk entri ini.</p></div>
        <label class="morii-photo-query-label"><span>Istilah pencarian tambahan (opsional)</span><input id="moriiPhotoManualQuery" type="search" maxlength="90" placeholder="Contoh: red apple fruit on table"></label>
        <button type="button" id="moriiFindPhoto" class="morii-review-primary">Cari kandidat foto berlisensi</button>
        <div id="moriiPhotoSearchQueries" class="morii-photo-search-queries" aria-live="polite"></div>
        <div id="moriiPhotoCandidates" class="morii-photo-candidates" aria-live="polite"></div>
        <fieldset class="morii-photo-approval-checks"><legend>Verifikasi sebelum menyetujui foto</legend>
          <label><input id="moriiPhotoCheckMeaning" type="checkbox"> Foto benar-benar menggambarkan arti/konteks kata ini.</label>
          <label><input id="moriiPhotoCheckPhotograph" type="checkbox"> Aset ini fotografi, bukan ilustrasi, logo, atau tangkapan layar.</label>
          <label><input id="moriiPhotoCheckLicense" type="checkbox"> Halaman sumber dan teks lisensi sudah diperiksa.</label>
          <label><input id="moriiPhotoCheckRedistribution" type="checkbox"> Ketentuan mengizinkan penggunaan dan redistribusi di aplikasi.</label>
        </fieldset>
        <div class="morii-photo-queue-actions">
          <button type="button" id="moriiPhotoNextPending" class="morii-review-secondary">Entri berikutnya tanpa foto</button>
          <button type="button" id="moriiPhotoSkipEntry" class="morii-review-secondary">Lewati entri ini</button>
          <button type="button" id="moriiPhotoExportApproved" class="morii-review-secondary">Ekspor foto yang disetujui</button>
          <button type="button" id="moriiPhotoExportCandidates" class="morii-review-secondary">Ekspor antrean kandidat</button>
        </div>
        <p class="morii-online-note">Hasil pencarian hanya kandidat. Foto tidak akan muncul untuk pelajar sebelum kecocokan makna, bentuk fotografi, lisensi, atribusi, dan hak redistribusi diperiksa manusia.</p>
      </section>`;
    const example = sheet.querySelector('.sheet-example');
    if (example && !$('#sheetExampleSource')) { const source = document.createElement('small'); source.id = 'sheetExampleSource'; source.className = 'sheet-example-source'; example.append(source); }
    const done = sheet.querySelector('.sheet-done');
    if (example) example.after(panel); else if (done) sheet.insertBefore(panel, done); else sheet.append(panel);
    $('#moriiSaveEntryReview').addEventListener('click', () => saveOnlineVocabularyReview().catch(error => showToast(error.message || 'Gagal menyimpan review.')));
    $('#moriiNextPendingEntry').addEventListener('click', () => openNextPendingVocabularyEntry());
    $('#moriiFindPhoto').addEventListener('click', () => searchPhotosForActiveEntry());
    $('#moriiPhotoNextPending').addEventListener('click', () => openNextPendingPhotoEntry(false).catch(error => showToast(error.message)));
    $('#moriiPhotoSkipEntry').addEventListener('click', () => openNextPendingPhotoEntry(true).catch(error => showToast(error.message)));
    $('#moriiPhotoExportApproved').addEventListener('click', () => exportApprovedPhotoCatalog().catch(error => showToast(error.message)));
    $('#moriiPhotoExportCandidates').addEventListener('click', () => exportPhotoCandidateQueue().catch(error => showToast(error.message)));
  }
  function ensureDictionaryNavigation() {
    const sheet = $('#dictionarySheet'); if (!sheet || $('#sheetEntryNavigation')) return;
    const nav = document.createElement('div'); nav.id = 'sheetEntryNavigation'; nav.className = 'sheet-entry-navigation';
    nav.innerHTML = '<button type="button" id="sheetPrev" aria-label="Entri sebelumnya">← Sebelumnya</button><span id="sheetEntryPosition"></span><button type="button" id="sheetNext" aria-label="Entri berikutnya">Berikutnya →</button>';
    const done = sheet.querySelector('.sheet-done'); sheet.insertBefore(nav, done);
    $('#sheetPrev').addEventListener('click', () => moveDictionaryEntry(-1));
    $('#sheetNext').addEventListener('click', () => moveDictionaryEntry(1));
    let x = 0, y = 0, swipeAllowed = false;
    const interactiveTarget = target => !!target?.closest('button,a,input,textarea,select,[contenteditable="true"]');
    sheet.addEventListener('touchstart', event => { swipeAllowed = !interactiveTarget(event.target); x = event.changedTouches[0].clientX; y = event.changedTouches[0].clientY; }, { passive: true });
    sheet.addEventListener('touchend', event => {
      if (!swipeAllowed) return;
      const dx = event.changedTouches[0].clientX - x, dy = event.changedTouches[0].clientY - y;
      if (Math.abs(dx) > 58 && Math.abs(dx) > Math.abs(dy) * 1.45) moveDictionaryEntry(dx < 0 ? 1 : -1);
      swipeAllowed = false;
    }, { passive: true });
    sheet.addEventListener('keydown', event => {
      if (interactiveTarget(event.target)) return;
      if (event.key === 'ArrowRight') { event.preventDefault(); moveDictionaryEntry(1); }
      if (event.key === 'ArrowLeft') { event.preventDefault(); moveDictionaryEntry(-1); }
    });
  }
  function updateDictionaryNavigation() {
    const prev = $('#sheetPrev'), next = $('#sheetNext'), label = $('#sheetEntryPosition');
    if (!prev || !next || !label) return;
    const count = dictionaryItemsForSwipe.length || 1;
    prev.disabled = dictionarySwipeIndex <= 0;
    next.disabled = dictionarySwipeIndex >= count - 1;
    label.textContent = `${Math.min(dictionarySwipeIndex + 1, count)} / ${count}`;
    $('#sheetEntryNavigation').hidden = dictionaryItemsForSwipe.length <= 1;
  }
  function moveDictionaryEntry(direction) {
    const activeIndex = dictionaryItemsForSwipe.findIndex(entry => entry.id === activeDictionaryItem?.id);
    if (activeIndex >= 0) dictionarySwipeIndex = activeIndex;
    const next = dictionarySwipeIndex + direction;
    if (next < 0 || next >= dictionaryItemsForSwipe.length) return;
    dictionarySwipeIndex = next;
    openDictionaryItem(dictionaryItemsForSwipe[next]);
  }
  window.openDictionaryItem = function(item) {
    ensureDictionaryImage(); ensureDictionaryNavigation(); ensureDictionaryReviewTools();
    if (item?.deck === 'vocabulary') item = enrichVocabularyWithJitendex(item);
    if (!dictionaryItemsForSwipe.length || !dictionaryItemsForSwipe.some(entry => entry.id === item.id)) dictionaryItemsForSwipe = [item];
    const idx = dictionaryItemsForSwipe.findIndex(entry => entry.id === item.id);
    if (idx >= 0) dictionarySwipeIndex = idx;
    activeDictionaryItem = item;
    original.openDictionaryItem(item);
    const isVocab = item.deck === 'vocabulary';
    const kanaReading = $('#sheetReading');
    if (kanaReading) kanaReading.hidden = !String(item.reading || '').trim();
    const sheetWord = $('#sheetWord'); if (sheetWord) sheetWord.textContent = item.displayWord || item.word || item.kanji || '';
    $('#sheetType').textContent = isVocab
      ? `${partOfSpeechLabel(item)}${item.jlptLevel ? ` · ${item.jlptLevel}` : ''}`
      : `${item.typeLabel} · PELAJARAN ${item.lesson}`;
    const imageWrap = $('#sheetImageWrap'), img = $('#sheetImage');
    const gallery = $('#sheetImageGallery'); if (gallery) gallery.replaceChildren();
    const imageCredit = $('#sheetImageAttribution'); if (imageCredit) { imageCredit.hidden = true; imageCredit.replaceChildren(); }
    if ($('#sheetMeaning')) $('#sheetMeaning').textContent = capitalizeUiStart(isVocab ? displayMeaning(item) : (item.meaning || 'Arti belum tersedia.'));
    const meaningStatus = $('#sheetMeaningStatus');
    // Editorial review flags stay in the review workflow/metadata, not in the normal learner-facing dictionary surface.
    if (meaningStatus) { meaningStatus.hidden = true; meaningStatus.textContent = ''; }
    if (isVocab) renderJitendexDictionaryDetails(item);
    else { const extra = $('#sheetDictionaryExtra'); if (extra) extra.hidden = true; }
    const headwordNote = $('#sheetHeadwordNote');
    if (headwordNote) { headwordNote.hidden = true; headwordNote.textContent = ''; }
    if (img) { img.hidden = true; img.removeAttribute('src'); img.dataset.mofiraLoadToken = String((Number(img.dataset.mofiraLoadToken) || 0) + 1); }
    if (isVocab) {
      // Vocabulary is intentionally text-only in this edition. Keep the image sheet
      // available for the existing Kanji detail feature, but never show/load vocab photos.
      if (imageWrap) imageWrap.hidden = true;
      if (img) { img.hidden = true; img.removeAttribute('src'); }
      if (gallery) gallery.replaceChildren();
      const example = $('.sheet-example');
      if (example) {
        example.hidden = false;
        const japaneseExample = item.example || item.examples?.[0]?.jp || 'Contoh kalimat belum tersedia dalam sumber untuk entri ini.';
        const activeExampleFurigana = item.exampleFurigana || item.examples?.[0]?.furigana || item.exampleFuriganaDraft || '';
        renderJapaneseFurigana($('#sheetExample'), japaneseExample, activeExampleFurigana, state.settings.vocabFurigana !== false);
        $('#sheetTranslation').textContent = item.translation || item.examples?.[0]?.id || item.examples?.[0]?.translation || 'Terjemahan Indonesia belum tersedia.';
        const exampleStatus = $('#sheetExampleStatus');
        if (exampleStatus) { exampleStatus.hidden = true; exampleStatus.textContent = ''; }
        const citation = exampleSourceDetails(item);
        const citationNode = $('#sheetExampleSource');
        if (citationNode) appendDictionaryCitation(citationNode, 'Sumber contoh', citation.sourceName, citation.sourceUrl, citation.license, citation.licenseUrl);
        renderAdditionalJitendexExamples(item);
      }
      buildKanjiBreakdownForVocabulary(item);
      if (CURATION_MODE) renderOnlineEntryReview(item);
    } else {
      if ($('#moriiVocabularyReview')) $('#moriiVocabularyReview').hidden = true;
      const kanjiAssets = item.deck === 'kanji' ? imageEntriesFor(item) : [];
      imageWrap.hidden = !kanjiAssets.length;
      const placeholder = imageWrap.querySelector('.mofira-photo-placeholder');
      if (placeholder) { placeholder.hidden = !!kanjiAssets.length; placeholder.textContent = 'Foto karakter belum tersedia'; }
      if (kanjiAssets.length && img) bindLazyImage(img, { ...item, images: kanjiAssets }, 'main');
      if (gallery) gallery.replaceChildren();
      if ($('.sheet-example')) $('.sheet-example').hidden = true;
      if ($('#sheetExampleStatus')) $('#sheetExampleStatus').hidden = true;
      if ($('#sheetExampleSource')) $('#sheetExampleSource').hidden = true;
      if ($('#sheetAdditionalExamples')) $('#sheetAdditionalExamples').hidden = true;
      if ($('#sheetDictionaryExtra')) $('#sheetDictionaryExtra').hidden = true;
      const panel = $('#sheetKanjiReadings'); if (panel) panel.querySelector('.sheet-reading-panel-head span').textContent = '音読み · ONYOMI / 訓読み · KUNYOMI';
    }
    updateDictionaryNavigation();
    const sheet = $('#dictionarySheet');
    sheet.hidden = false;
    const backdrop = $('#sheetBackdrop'); if (backdrop) backdrop.hidden = false;
    sheet.classList.toggle('is-vocabulary-detail', isVocab);
    sheet.scrollTop = 0;
    sheet.focus({ preventScroll: true });
  };
  window.closeSheet = function() {
    original.closeSheet();
    activeDictionaryItem = null;
    photoSearchToken += 1;
    if (photoSearchAbortController) { photoSearchAbortController.abort(); photoSearchAbortController = null; }
    const sheet = $('#dictionarySheet');
    const backdrop = $('#sheetBackdrop');
    if (sheet) { sheet.hidden = true; sheet.classList.remove('is-vocabulary-detail'); }
    if (backdrop) backdrop.hidden = true;
    const wrap = $('#sheetImageWrap'); if (wrap) wrap.hidden = true;
  };

  function coverSvg(item) {
    const renderer = window.MofiraCoverRenderer;
    return renderer?.render ? renderer.render(item) : '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 720 500"><rect width="720" height="500" fill="#26392f"/><path d="M0 370L180 180 340 350 510 160 720 390V500H0Z" fill="#8A9A79"/></svg>';
  }
  function svgDataUri(svg) { return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`; }
  function extractTitleFurigana(renderedHtml) {
    const template = document.createElement('template');
    template.innerHTML = String(renderedHtml || '');
    template.content.querySelectorAll('ruby').forEach(ruby => {
      const reading = ruby.querySelector('rt')?.textContent?.trim();
      ruby.replaceWith(document.createTextNode(reading || ruby.textContent || ''));
    });
    return template.content.textContent.replace(/\s+/gu, ' ').trim();
  }
  function detailSummary(item) {
    const source = item.summaryId || (item.paragraphs || []).slice(0, 2).map(paragraph => paragraph.id).filter(Boolean).join(' ');
    const plain = String(source || item.description || 'Bacaan untuk melatih pemahaman bahasa Jepang.').replace(/\s+/g, ' ').trim();
    return plain.length > 210 ? `${plain.slice(0, 207).trim()}…` : plain;
  }
  function ensureDokkaiDetailView() {
    if ($('#dokkaiDetailView')) return;
    const list = $('#dokkaiListView');
    const detail = document.createElement('div'); detail.id = 'dokkaiDetailView'; detail.className = 'dokkai-view dokkai-detail-view'; detail.hidden = true;
    detail.innerHTML = `
      <div class="dokkai-detail-nav"><button type="button" id="dokkaiDetailBack" class="dokkai-back-button">← Kembali ke perpustakaan</button><button type="button" id="dokkaiDetailPenanda" class="dokkai-bookmark-button">◇ Penanda</button></div>
      <div class="dokkai-detail-cover-frame"><img id="dokkaiDetailCover" alt="Ilustrasi sampul bacaan" loading="lazy"></div>
      <div class="dokkai-detail-heading"><p class="eyebrow" id="dokkaiDetailEyebrow">PELAJARAN 1 · BACAAN SINGKAT</p><h1 id="dokkaiDetailTitleJp"></h1><p class="dokkai-detail-furigana" id="dokkaiDetailFurigana"></p><h2 id="dokkaiDetailTitleId"></h2></div>
      <section class="dokkai-detail-summary"><span>GAMBARAN CERITA</span><p id="dokkaiDetailSummary"></p></section>
      <section class="dokkai-detail-meta" id="dokkaiDetailMeta"></section>
      <section class="dokkai-detail-learning"><span>YANG AKAN DILATIH</span><div id="dokkaiDetailSkills"></div></section>
      <div class="dokkai-detail-progress"><div><span>Progres membaca</span><b id="dokkaiDetailProgressLabel">Belum dibaca</b></div><div class="dokkai-detail-progress-track"><span id="dokkaiDetailProgress"></span></div></div>
      <button type="button" id="dokkaiStartReading" class="dokkai-start-reading">Mulai Baca <span>→</span></button>
      <p class="dokkai-detail-note" id="dokkaiDetailSerialNote"></p>
    `;
    list.after(detail);
    $('#dokkaiDetailBack').addEventListener('click', returnDokkaiList);
    $('#dokkaiDetailPenanda').addEventListener('click', () => {
      if (!activeDokkaiReadingId) return;
      toggleDokkaiBookmark(activeDokkaiReadingId); renderDokkaiDetail();
    });
    $('#dokkaiStartReading').addEventListener('click', () => { if (activeDokkaiReadingId) openDokkaiReading(activeDokkaiReadingId); });
  }
  function renderDokkaiDetail() {
    const item = getDokkaiReading(activeDokkaiReadingId); if (!item) return;
    ensureDokkaiDetailView();
    const renderedTitle = (window.renderDokkaiInline || original.renderDokkaiInline)(item.title || item.baseTitle || '', item.lesson);
    const plainTitle = item.titleId || item.baseTitle || item.title || 'Bacaan';
    const summary = detailSummary(item);
    const progress = state.progress.dokkai;
    const completed = progress.completed[item.id];
    const position = Number(progress.positions[item.id] || 0);
    const percent = completed ? 100 : Math.max(0, Math.min(99, Math.round(position / estimateReadingHeight(item) * 100)));

    const cover = $('#dokkaiDetailCover');
    if (cover) { cover.src = svgDataUri(coverSvg(item)); cover.alt = `Ilustrasi cerita ${plainTitle}`; }
    const eyebrow = $('#dokkaiDetailEyebrow');
    if (eyebrow) eyebrow.textContent = item.kind === 'serial' ? `CERITA BERSAMBUNG · BAB ${item.lesson}` : `PELAJARAN ${item.lesson} · ${String(item.levelLabel || item.level || 'BACAAN').toUpperCase()} BACAAN`;
    const titleJp = $('#dokkaiDetailTitleJp'); if (titleJp) titleJp.innerHTML = renderedTitle;
    const titleFurigana = $('#dokkaiDetailFurigana'); if (titleFurigana) titleFurigana.textContent = extractTitleFurigana(renderedTitle);
    const titleId = $('#dokkaiDetailTitleId') || $('#dokkaiDetailTitle'); if (titleId) titleId.textContent = plainTitle;
    const summaryNode = $('#dokkaiDetailSummary'); if (summaryNode) summaryNode.textContent = summary;

    const metadata = [
      ['Pelajaran', `Pelajaran ${item.lesson}`],
      ['Tingkat', item.kind === 'serial' ? 'Serial' : (item.levelLabel || item.level)],
      ['Genre', item.genre || '—'],
      ['Estimasi baca', `${item.minutes} menit`],
      ['Bagian', `${(item.paragraphs || []).length} paragraf`],
      ['Jenis cerita', item.kind === 'serial' ? 'Cerita bersambung' : 'Bacaan mandiri']
    ];
    const metaNode = $('#dokkaiDetailMeta');
    if (metaNode) {
      metaNode.innerHTML = metadata.map(([label, value]) => `<span><b>${escapeHTML(label)}</b> ${escapeHTML(value)}</span>`).join('');
    }
    const skillsNode = $('#dokkaiDetailSkills');
    if (skillsNode) {
      const skills = ['Pemahaman isi bacaan', 'Konteks kosakata', 'Membaca Kanji sesuai pelajaran', item.kind === 'serial' ? 'Mengikuti alur cerita bersambung' : 'Menyelesaikan bacaan mandiri'];
      skillsNode.innerHTML = skills.map(skill => `<span>${escapeHTML(skill)}</span>`).join('');
    }
    const progressLabel = completed ? `Selesai · ${completed.score}/5` : percent ? `${percent}% dibaca` : 'Belum dibaca';
    const progressNode = $('#dokkaiDetailProgress') || $('#dokkaiDetailProgressFill');
    if (progressNode) progressNode.style.width = `${percent}%`;
    const progressCopy = $('#dokkaiDetailProgressLabel') || $('#dokkaiDetailProgressCopy');
    if (progressCopy) progressCopy.textContent = progressLabel;

    const bookmark = typeof window.isDokkaiBookmarked === 'function'
      ? window.isDokkaiBookmarked(item.id)
      : (Array.isArray(progress.bookmarks) && progress.bookmarks.includes(item.id));
    const bookmarkNode = $('#dokkaiDetailPenanda') || $('#dokkaiDetailBookmark');
    if (bookmarkNode) {
      bookmarkNode.innerHTML = bookmark ? '◆ <span>Tersimpan</span>' : '◇ <span>Penanda</span>';
      bookmarkNode.setAttribute('aria-pressed', String(bookmark));
    }
    const startNode = $('#dokkaiStartReading') || $('#dokkaiDetailStart');
    if (startNode) startNode.innerHTML = position > 0 && !completed ? 'Lanjutkan membaca <span>→</span>' : completed ? 'Baca ulang <span>↻</span>' : 'Mulai membaca <span>→</span>';
    const note = $('#dokkaiDetailSerialNote');
    if (note) note.textContent = item.kind === 'serial' ? `${item.seriesTitle} · ${item.seriesSubtitle} · Bab ${item.lesson} dari 14` : 'Bacaan ini berdiri sendiri dan dapat dibaca sesuai tingkat yang dipilih.';
  }
  function syncDokkaiDetailSpacing() {
    const detail = $('#dokkaiDetailView');
    document.querySelector('.main-content')?.classList.toggle('is-dokkai-detail', !!detail && !detail.hidden);
  }
  window.openDokkaiDetail = function(id) {
    const item = getDokkaiReading(id); if (!item) return;
    if (state.settings.focusMode !== 'dokkai') setFocusMode('dokkai');
    activeDokkaiReadingId = id; dokkaiView = 'detail';
    ensureDokkaiDetailView();
    $('#dokkaiListView').hidden = true; $('#dokkaiDetailView').hidden = false;
    $('#dokkaiReaderView').hidden = true; $('#dokkaiQuizView').hidden = true; $('#dokkaiResultView').hidden = true;
    syncDokkaiDetailSpacing();
    renderDokkaiDetail(); navigate('dokkai'); mainContent.scrollTop = 0;
  };
  window.renderDokkaiList = function() {
    original.renderDokkaiList();
    $$('.dokkai-reading-card').forEach(card => {
      if (card.querySelector('.dokkai-card-cover')) return;
      const item = getDokkaiReading(card.dataset.readingId); if (!item) return;
      const content = document.createElement('span'); content.className = 'dokkai-card-copy';
      while (card.firstChild) content.append(card.firstChild);
      const cover = document.createElement('span'); cover.className = 'dokkai-card-cover';
      const img = document.createElement('img'); img.loading = 'lazy'; img.alt = `Sampul ${item.titleId || item.baseTitle || item.title}`; img.src = svgDataUri(coverSvg(item));
      cover.append(img); card.append(cover, content);
    });
  };
  window.openDokkaiReading = function(id) {
    ensureDokkaiDetailView();
    $('#dokkaiDetailView').hidden = true; syncDokkaiDetailSpacing();
    return original.openDokkaiReading(id);
  };
  window.returnDokkaiList = function() {
    ensureDokkaiDetailView(); $('#dokkaiDetailView').hidden = true; syncDokkaiDetailSpacing();
    return original.returnDokkaiList();
  };
  window.renderDokkai = function() {
    ensureDokkaiDetailView();
    if (dokkaiView === 'detail') {
      renderNavigationForMode();
      $('#dokkaiListView').hidden = true; $('#dokkaiDetailView').hidden = false;
      $('#dokkaiReaderView').hidden = true; $('#dokkaiQuizView').hidden = true; $('#dokkaiResultView').hidden = true;
      syncDokkaiDetailSpacing();
      renderDokkaiDetail(); return;
    }
    original.renderDokkai();
    $('#dokkaiDetailView').hidden = true; syncDokkaiDetailSpacing();
  };
  window.renderDokkaiReader = function() {
    // The live reader state is the single source of truth. Settings initialize it
    // on app startup and settings controls update it explicitly; never reset it here.
    original.renderDokkaiReader();
  };
  window.updateDokkaiReaderControls = function() {
    // Settings are the initial preference on entry; the reader's own controls own live state.
    original.updateDokkaiReaderControls();
  };
  // Capture the list-card click before the v1.8.4 reader shortcut so the library detail is shown first.
  $('#dokkaiListView')?.addEventListener('click', event => {
    const card = event.target.closest('[data-reading-id]');
    if (!card) return;
    event.preventDefault(); event.stopImmediatePropagation();
    openDokkaiDetail(card.dataset.readingId);
  }, true);
  // Honor the user's confirmation preference for destructive actions.
  $('#clearDataButton')?.addEventListener('click', event => {
    if (state.settings.confirmDestructive !== false) return;
    event.preventDefault(); event.stopImmediatePropagation(); clearAllData();
  }, true);
  // Haptics are emitted by the shared feedback() path to avoid double vibration.

  // A deliberately strict audit: any Kanji left outside a ruby annotation is reported, never guessed.
  function auditDokkaiFurigana() {
    const missing = [];
    let paragraphs = 0;
    const kanjiRe = /[\u3400-\u4DBF\u4E00-\u9FFF\uF900-\uFAFF]/gu;
    for (const item of DOKKAI_LIBRARY) {
      (item.paragraphs || []).forEach((paragraph, paragraphIndex) => {
        paragraphs++;
        const template = document.createElement('template');
        template.innerHTML = (window.renderDokkaiInline || original.renderDokkaiInline)(paragraph.jp || '', item.lesson);
        const walker = document.createTreeWalker(template.content, NodeFilter.SHOW_TEXT);
        let node;
        while ((node = walker.nextNode())) {
          if (node.parentElement?.closest('ruby,rt')) continue;
          const text = node.nodeValue || '';
          for (const match of text.matchAll(kanjiRe)) {
            missing.push({ id: item.id, lesson: item.lesson, paragraph: paragraphIndex + 1, character: match[0], excerpt: text.slice(Math.max(0, match.index - 12), Math.min(text.length, match.index + 18)) });
          }
        }
      });
    }
    const grouped = new Map();
    missing.forEach(entry => {
      const key = `${entry.id}|${entry.paragraph}|${entry.character}`;
      if (!grouped.has(key)) grouped.set(key, entry);
    });
    const report = { readingCount: DOKKAI_LIBRARY.length, paragraphCount: paragraphs, unmatchedKanjiOccurrences: missing.length, uniqueLocations: grouped.size, missing: [...grouped.values()], note: 'Audit otomatis menandai Kanji yang tidak terbungkus ruby setelah renderer berjalan. Kecocokan bacaan kontekstual tetap memerlukan verifikasi editorial.' };
    window.__MORII_DOKKAI_FURIGANA_AUDIT__ = report;
    return report;
  }
  window.MoriiQA = window.MoriiQA || {};
  window.MoriiQA.auditDokkaiFurigana = auditDokkaiFurigana;
  window.MoriiQA.getDokkaiCoverAudit = () => window.MoriiCoverRenderer?.audit ? window.MoriiCoverRenderer.audit(DOKKAI_LIBRARY) : { total: 0, distinctSubjects: 0, counts: {}, rows: [] };
  window.MoriiQA.getCatalogStatus = () => ({ vocabularyEntries: vocabularyCards.length, curatedJLPTEntries: vocabularyCards.filter(card => JLPT_LEVELS.includes(String(card.jlptLevel || '').toUpperCase())).length, unclassifiedLegacyEntries: 0, retiredLegacyVocabularyEntries: 0, vocabularyImageEntries: Object.keys(vocabCatalog).length, kanjiImageEntries: Object.keys(kanjiImageCatalog).length, dokkaiReadings: DOKKAI_LIBRARY.length });
  window.MoriiQA.exportImageLicenses = () => [...Object.values(vocabCatalog).flatMap(entry => entry.images || []), ...Object.values(kanjiImageCatalog).flatMap(images => images)];
  window.MoriiQA.importVocabulary = registerVocabularyEntries;
  window.MoriiQA.importImageCatalog = importImageCatalog;
  window.MoriiQA.exportApprovedVocabularyPhotoAssets = collectApprovedVocabularyPhotoAssets;
  window.MoriiQA.batchSearchNextPhotoCandidates = batchSearchNextPhotoCandidates;
  window.MoriiQA.getDownloadState = () => ({ ...downloadState });
  window.MoriiQA.getStoredImageSummary = async () => { const rows = await idbAll(STORE_IMAGES); return { count: rows.length, bytes: rows.reduce((n,row)=>n+(Number(row.bytes)||row.blob?.size||0),0), levels: [...new Set(rows.map(row=>row.level).filter(Boolean))] }; };

  // Manual overrides are imported only after editorial checking; they are applied before the existing renderer.
  let furiganaOverrides = {};
  function applyFuriganaOverrides(text) {
    let output = String(text || '');
    const entries = Object.entries(furiganaOverrides).sort((a,b) => Array.from(b[0]).length - Array.from(a[0]).length);
    entries.forEach(([word, value], index) => {
      const key = `mofira-furi-${index}`;
      const reading = typeof value === 'string' ? value : value?.reading;
      if (!reading) return;
      DOKKAI_TERM_MAP[key] = { kanji: word, kana: reading, meaning: '', lesson: Number(value?.lesson) || 1 };
      output = output.replaceAll(word, `{{${key}}}`);
    });
    return output;
  }
  window.importMoriiFuriganaOverrides = async file => {
    const parsed = JSON.parse(await file.text());
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new Error('File Furigana harus berupa objek JSON {"kata":"bacaan"}.');
    for (const [word, value] of Object.entries(parsed)) if (!word || !(typeof value === 'string' || typeof value?.reading === 'string')) throw new Error(`Override Furigana tidak valid: ${word}`);
    furiganaOverrides = { ...furiganaOverrides, ...parsed };
    await idbPut(STORE_META, { key: 'furigana-overrides', value: furiganaOverrides });
    showToast(`Override Furigana dimuat: ${Object.keys(parsed).length} entri.`);
    if (dokkaiView === 'reader') renderDokkaiReader();
    return Object.keys(parsed).length;
  };
  if (original.renderDokkaiInline) {
    window.renderDokkaiInline = function(text, lesson) { return original.renderDokkaiInline(applyFuriganaOverrides(text), lesson); };
  }

  function onlineCatalogLoadedCount() {
    return dictionary.filter(item => item.deck === 'vocabulary' && item.onlineSource === 'OpenJLPT').length;
  }
  function onlineCatalogReviewCounts() {
    const entries = dictionary.filter(item => item.deck === 'vocabulary' && item.onlineSource === 'OpenJLPT');
    return {
      entries: entries.length,
      dictionaryMatches: entries.filter(item => item.dictionaryMatchStatus === 'draft-needs-human-review').length,
      dictionaryUnmatched: entries.filter(item => item.dictionaryMatchStatus === 'no-exact-jitendex-match').length,
      dictionaryNearMatchLeads: entries.filter(item => Array.isArray(item.dictionaryNearMatchCandidates) && item.dictionaryNearMatchCandidates.length).length,
      meaningsDrafted: entries.filter(item => String(item.meaningIndonesianDraft || '').trim()).length,
      editorialDrafts: entries.filter(item => item.dictionaryEditorialDraftStatus === 'draft-needs-human-review').length,
      meaningsReviewed: entries.filter(item => item.meaningReviewed === true && String(item.meaning || '').trim()).length,
      examplesReviewed: entries.filter(item => item.exampleReviewed === true && !!String(item.translation || '').trim() && hasCompleteExampleFurigana(item.example || item.examples?.[0]?.jp || '', item.exampleFurigana || item.examples?.[0]?.furigana || '')).length,
      posReviewed: entries.filter(item => item.posReviewed === true && String(item.partOfSpeech || '').trim() && item.partOfSpeech !== 'Jenis kata belum diverifikasi').length,
      posMissingFromSource: entries.filter(item => item.posMissingFromSource === true).length,
      editorialContentReady: entries.filter(item => isVocabularyEditorialComplete(item)).length,
      editorialContentPending: entries.filter(item => !isVocabularyEditorialComplete(item)).length,
      photosApproved: entries.filter(item => hasApprovedMainVocabularyPhoto(item)).length,
      flashcardsReady: vocabularyCards.filter(item => item.learningReady === true).length
    };
  }
  function updateOnlineCatalogStatus() {
    const status = $('#moriiCatalogStats');
    if (status) {
      const c = onlineCatalogReviewCounts();
      status.textContent = `${c.entries.toLocaleString('id-ID')} / ${window.MoriiOnlineData?.OPENJLPT_TOTAL?.toLocaleString('id-ID') || '7.808'} kosakata dimuat · ${c.dictionaryMatches.toLocaleString('id-ID')} draf Jitendex · ${c.editorialDrafts.toLocaleString('id-ID')} draf editorial tambahan · ${c.dictionaryUnmatched.toLocaleString('id-ID')} antrean pencocokan manual · ${c.editorialContentReady.toLocaleString('id-ID')} materi teks terverifikasi / ${c.editorialContentPending.toLocaleString('id-ID')} masih berupa draf. Semua kosakata tersedia sebagai kartu teks; status review tetap ditampilkan terpisah.${onlineCatalogError ? ` · ${onlineCatalogError}` : ''}`;
    }
  }
  function ensureOnlineStatusFeedback() {
    if (window.__moriiOnlineFeedbackReady) return;
    window.__moriiOnlineFeedbackReady = true;
    window.addEventListener('offline', () => {
      updateOnlineCatalogStatus();
      if (currentPage === 'dictionary') showToast('Katalog dan draf Kamus tersedia dari paket lokal setelah cache aplikasi terpasang.');
    });
    window.addEventListener('online', () => {
      updateOnlineCatalogStatus();
      if (currentPage === 'dictionary') showToast('Koneksi kembali. Katalog dapat dimuat ulang.');
    });
  }
  function localIsoDate() {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth()+1).padStart(2,'0')}-${String(now.getDate()).padStart(2,'0')}`;
  }
  function legacyCandidateMap() {
    if (onlineLegacyLookup) return Promise.resolve(onlineLegacyLookup);
    onlineLegacyLookup = fetch('./morii-legacy-candidates.json', { cache: 'default', credentials: 'same-origin' })
      .then(response => { if (!response.ok) throw new Error(`Data referensi lama gagal dimuat (${response.status}).`); return response.json(); })
      .then(payload => {
        if (!payload || payload.schemaVersion !== 1 || !Array.isArray(payload.entries) || payload.entries.length !== 1343) {
          throw new Error('Referensi kosakata lama tidak lengkap atau formatnya tidak sesuai.');
        }
        const map = new Map();
        payload.entries.forEach(entry => {
          const key = canonicalKey(entry.word, entry.reading);
          if (entry.word && entry.reading && !map.has(key)) map.set(key, entry);
        });
        if (map.size !== 1343) throw new Error(`Referensi kosakata lama tidak unik: ${map.size}/1343 entri.`);
        return map;
      }).catch(error => { onlineLegacyLookup = null; console.warn('Morii: referensi kosakata lama tidak termuat.', error); return new Map(); });
    return onlineLegacyLookup;
  }
  function reviewForPair(word, reading) {
    return onlineCatalogReviews[canonicalKey(word, reading)] || {};
  }
  const MORII_FURIGANA_WORD_INDEX = (() => {
    const byFirst = new Map();
    const rows = Array.isArray(window.MoriiDokkaiReadingLexicon) ? window.MoriiDokkaiReadingLexicon : [];
    rows.forEach(row => {
      const word = String(row?.word || '').trim();
      const reading = String(row?.reading || '').trim();
      if (!word || !reading || Array.from(word).length < 2 || !/[\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff]/u.test(word)) return;
      const first = Array.from(word)[0];
      if (!byFirst.has(first)) byFirst.set(first, []);
      byFirst.get(first).push({ word, reading, source: row.source || '' });
    });
    byFirst.forEach(rowsForFirst => rowsForFirst.sort((a, b) => Array.from(b.word).length - Array.from(a.word).length));
    return byFirst;
  })();

  function renderJapaneseFurigana(target, japanese, markup, enabled = true) {
    if (!target) return;
    const jp = String(japanese || '').trim();
    const furi = String(markup || '').trim();
    target.replaceChildren();
    if (!jp) return;
    if (!enabled) { target.textContent = jp; return; }

    const parser = window.MoriiOnlineData?.parseFuriganaMarkup;
    const plainText = window.MoriiOnlineData?.furiganaPlainText;
    const sourceIsExact = !!(furi && typeof parser === 'function' && typeof plainText === 'function' && plainText(furi) === jp);
    const sourceTokens = sourceIsExact ? parser(furi) : [];
    const sourceRubyAt = new Map();
    let sourceCursor = 0;
    sourceTokens.forEach(token => {
      if (token.type === 'ruby') {
        sourceRubyAt.set(sourceCursor, { word: token.base, reading: token.reading });
        sourceCursor += token.base.length;
      } else sourceCursor += String(token.value || '').length;
    });

    const flushText = value => {
      if (!value) return;
      const previous = target.lastChild;
      if (previous && previous.nodeType === 3) previous.nodeValue += value;
      else target.append(document.createTextNode(value));
    };
    for (let i = 0; i < jp.length;) {
      const sourceRuby = sourceRubyAt.get(i) || null;
      const first = Array.from(jp.slice(i))[0];
      const lexical = (MORII_FURIGANA_WORD_INDEX.get(first) || []).find(row => jp.startsWith(row.word, i)) || null;
      // A whole lexical compound wins over a sequence of single-kanji ruby tokens.
      // Exact source markup wins only when it covers the same or a longer span.
      let chosen = lexical;
      if (sourceRuby && (!lexical || sourceRuby.word.length >= lexical.word.length)) chosen = sourceRuby;
      if (chosen) {
        const ruby = document.createElement('ruby');
        ruby.append(document.createTextNode(chosen.word));
        const rt = document.createElement('rt');
        rt.textContent = chosen.reading;
        ruby.append(rt);
        target.append(ruby);
        i += chosen.word.length;
      } else {
        flushText(first);
        i += first.length;
      }
    }
    target.dataset.furiganaAssist = sourceIsExact ? 'source-plus-lexicon' : 'lexicon-assist';
  }
  function appendDictionaryCitation(parent, label, sourceName, sourceUrl, license, licenseUrl) {
    if (!parent) return;
    parent.replaceChildren(document.createTextNode(`${label}: `));
    const source = document.createElement('a');
    source.href = sourceUrl || 'https://github.com/philiaspaceai/jitendex-jp-id';
    source.target = '_blank'; source.rel = 'noopener noreferrer';
    source.textContent = sourceName || 'Jitendex JP-ID';
    const licenseLink = document.createElement('a');
    licenseLink.href = licenseUrl || 'https://creativecommons.org/licenses/by-sa/4.0/';
    licenseLink.target = '_blank'; licenseLink.rel = 'noopener noreferrer';
    licenseLink.textContent = license || 'CC BY-SA 4.0';
    parent.append(source, document.createTextNode(' · '), licenseLink);
    parent.hidden = false;
  }
  function enrichVocabularyWithJitendex(item) {
    if (!item || item.deck !== 'vocabulary') return item;
    const key = canonicalKey(item.word || item.kanji, item.reading || item.rawReading);
    const source = window.MoriiJitendexIDOverlay?.byPair?.[key];
    if (!source) return item;
    const firstExample = window.MoriiOnlineData?.selectPreferredTranslatedExample?.(source.examples)
      || (source.examples || []).find(ex => ex?.jp && ex?.id);
    const exampleIsReviewed = item.exampleReviewed === true;
    const shouldUseSourceExample = !exampleIsReviewed && !!firstExample;
    const sourceWord = String(source.preferredHeadword || item.word || '');
    const currentDisplay = String(item.displayWord || item.kanji || item.word || '');
    const hasKanji = value => /[\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff]/u.test(String(value || ''));
    const displayWord = hasKanji(currentDisplay) ? currentDisplay : (hasKanji(sourceWord) ? sourceWord : currentDisplay);
    const forms = item.dictionaryForms?.length ? item.dictionaryForms : (source.alternateForms || []);
    const draftCandidates = [...new Set([source.meaning, ...(item.meaningDraftCandidates || [])].map(value => String(value || '').trim()).filter(Boolean))];
    const pos = item.pos?.length || item.posReviewed ? (item.pos || []) : (source.posCodes || []);
    const example = shouldUseSourceExample ? firstExample.jp : (item.example || firstExample?.jp || '');
    const translation = shouldUseSourceExample ? firstExample.id : (item.translation || firstExample?.id || '');
    return {
      ...item,
      displayWord, kanji: displayWord,
      headwordFormSource: item.headwordFormSource || 'Jitendex JP-ID',
      headwordFormNote: item.headwordFormNote || (displayWord !== String(item.word || '')
        ? (source.usuallyKana ? `Bentuk Kanji: ${displayWord}. Penulisan kana ${item.word} juga lazim.` : `Bentuk tertulis yang dirujuk: ${displayWord}.`)
        : ''),
      meaningIndonesianDraft: item.meaningIndonesianDraft || source.meaning,
      meaningDraftSource: item.meaningDraftSource || 'Jitendex JP-ID',
      meaningDraftStatus: item.meaningDraftStatus || 'draft-needs-human-review',
      meaningDraftCandidates: draftCandidates,
      dictionarySenses: item.dictionarySenses?.length ? item.dictionarySenses : (source.senses || []),
      dictionaryConcept: item.dictionaryConcept || source.concept || '',
      dictionaryNotes: item.dictionaryNotes?.length ? item.dictionaryNotes : (source.notes || []),
      dictionaryForms: forms,
      dictionarySourceName: item.dictionarySourceName || 'Jitendex JP-ID',
      dictionarySourceUrl: item.dictionarySourceUrl || 'https://github.com/philiaspaceai/jitendex-jp-id',
      dictionarySourceEntryUrl: item.dictionarySourceEntryUrl || source.sourceUrl || '',
      dictionarySourceLicense: item.dictionarySourceLicense || 'CC BY-SA 4.0',
      dictionarySourceLicenseUrl: item.dictionarySourceLicenseUrl || 'https://creativecommons.org/licenses/by-sa/4.0/',
      dictionaryMatchMethod: item.dictionaryMatchMethod || source.matchMethod || '',
      pos: pos,
      posCandidateSource: item.posCandidateSource || (pos.length ? 'Jitendex JP-ID' : ''),
      partOfSpeech: item.partOfSpeech && item.partOfSpeech !== 'Jenis kata belum diverifikasi'
        ? item.partOfSpeech : (pos.length ? partOfSpeechLabel({ pos }) : item.partOfSpeech),
      posMissingFromSource: item.posMissingFromSource === true || !item.pos?.length,
      example: example,
      exampleFurigana: shouldUseSourceExample ? (firstExample.furigana || '') : (item.exampleFurigana || firstExample?.furigana || ''),
      translation: translation,
      exampleReviewed: exampleIsReviewed,
      exampleDraftStatus: translation && !exampleIsReviewed ? 'draft-needs-human-review' : item.exampleDraftStatus || '',
      exampleSourceName: shouldUseSourceExample ? firstExample.sourceName : (item.exampleSourceName || firstExample?.sourceName || ''),
      exampleSourceUrl: shouldUseSourceExample ? firstExample.sourceUrl : (item.exampleSourceUrl || firstExample?.sourceUrl || ''),
      exampleLicense: shouldUseSourceExample ? firstExample.license : (item.exampleLicense || firstExample?.license || ''),
      exampleLicenseUrl: shouldUseSourceExample ? firstExample.licenseUrl : (item.exampleLicenseUrl || firstExample?.licenseUrl || ''),
      exampleTatoebaId: shouldUseSourceExample ? firstExample.tatoebaId : (item.exampleTatoebaId || firstExample?.tatoebaId || ''),
      jitendexExamples: item.jitendexExamples?.length ? item.jitendexExamples : (source.examples || []),
      source: item.source || source.source || null,
      learningReady: item.learningReady === true && isVocabularyEntryComplete(item)
    };
  }
  function renderJitendexDictionaryDetails(item) {
    const root = $('#sheetDictionaryExtra');
    const concept = $('#sheetDictionaryConcept');
    const senses = $('#sheetDictionarySenses');
    const notes = $('#sheetDictionaryNotes');
    const forms = $('#sheetDictionaryForms');
    const source = $('#sheetDictionarySource');
    if (!root) return;
    // The main meaning panel and compact surfaces show one primary gloss.
    // The detail sheet may expose at most two distinct additional senses.
    [concept, senses, forms, notes, source].forEach(node => {
      if (node) {
        node.hidden = true;
        if (node !== source) node.replaceChildren?.();
      }
    });
    const primary = displayMeaning(item).toLocaleLowerCase('id');
    const additionalSenses = [];
    for (const sense of (Array.isArray(item?.dictionarySenses) ? item.dictionarySenses : [])) {
      const glosses = Array.isArray(sense?.glosses) ? sense.glosses : [sense?.meaning || sense?.gloss || ''];
      for (const gloss of glosses) {
        const candidate = String(gloss || '').split(/\s*[;；]\s*/u).map(part => part.trim()).find(Boolean) || '';
        const normalized = candidate.toLocaleLowerCase('id');
        if (candidate && normalized !== primary && !additionalSenses.some(existing => existing.toLocaleLowerCase('id') === normalized)) {
          additionalSenses.push(candidate);
          break;
        }
      }
      if (additionalSenses.length >= 2) break;
    }
    if (additionalSenses.length && senses) {
      const title = document.createElement('span'); title.className = 'sheet-extra-label'; title.textContent = 'MAKNA LAIN';
      const list = document.createElement('ul');
      additionalSenses.forEach(value => { const li = document.createElement('li'); li.textContent = value; list.append(li); });
      senses.append(title, list); senses.hidden = false;
    }
    const noteList = Array.isArray(item?.dictionaryNotes) ? item.dictionaryNotes.filter(Boolean) : [];
    if (noteList.length && notes) {
      const title = document.createElement('span');
      title.className = 'sheet-extra-label';
      title.textContent = 'CATATAN PEMAKAIAN';
      notes.append(title);
      const list = document.createElement('ul');
      noteList.forEach(note => {
        const li = document.createElement('li');
        li.textContent = String(note);
        list.append(li);
      });
      notes.append(list);
      notes.hidden = false;
    }
    if (item?.dictionarySourceName && source) {
      appendDictionaryCitation(source, 'Sumber arti', item.dictionarySourceName, item.dictionarySourceUrl, item.dictionarySourceLicense, item.dictionarySourceLicenseUrl);
    }
    root.hidden = ![notes, source].some(node => node && !node.hidden);
  }
  function renderAdditionalJitendexExamples(item) {
    const root = $('#sheetAdditionalExamples');
    if (!root) return;
    // One carefully selected Japanese-Indonesian example is enough in the detail sheet.
    // Additional source examples are preserved in the catalogue for future editorial use.
    root.replaceChildren();
    root.hidden = true;
  }

  function exampleSourceDetails(item) {
    const id = item?.exampleTatoebaId || item?.examples?.[0]?.tatoeba_id || null;
    const sourceName = item?.exampleSourceName || item?.examples?.[0]?.sourceName || (id ? 'Tatoeba' : 'OpenJLPT');
    const sourceUrl = item?.exampleSourceUrl || item?.examples?.[0]?.sourceUrl || (id ? `https://tatoeba.org/en/sentences/show/${encodeURIComponent(id)}` : item?.sourceUrl || 'https://github.com/evanclan/OpenJLPT');
    const license = item?.exampleLicense || item?.examples?.[0]?.license || (id ? 'CC BY 2.0 FR' : 'CC BY-SA 4.0');
    const licenseUrl = item?.exampleLicenseUrl || item?.examples?.[0]?.licenseUrl || (id ? 'https://creativecommons.org/licenses/by/2.0/fr/' : 'https://creativecommons.org/licenses/by-sa/4.0/');
    return { sourceName, sourceUrl, license, licenseUrl, id };
  }
  function stripNonIndonesianGlossFields(record) {
    if (!record || typeof record !== 'object' || Array.isArray(record)) return {};
    const cleaned = { ...record };
    [
      'meanings', 'senses', 'notes', 'gloss', 'glosses', 'english', 'englishMeaning',
      'englishMeanings', 'englishGloss', 'englishGlosses', 'englishReferenceOnly',
      'englishGlossReference', 'en', 'enMeaning', 'enTranslation', 'foreignGloss'
    ].forEach(key => { delete cleaned[key]; });
    if (Array.isArray(cleaned.examples)) {
      cleaned.examples = cleaned.examples.map(example => {
        if (!example || typeof example !== 'object' || Array.isArray(example)) return example;
        const safe = { ...example };
        ['en', 'english', 'englishTranslation', 'gloss', 'glosses', 'foreignTranslation'].forEach(key => { delete safe[key]; });
        return safe;
      });
    }
    return cleaned;
  }

  function removeForeignFieldsFromStoredRecord(record) {
    if (!record || typeof record !== 'object' || Array.isArray(record)) return;
    const fields = ['meanings','senses','notes','gloss','glosses','english','englishMeaning','englishMeanings','englishGloss','englishGlosses','englishReferenceOnly','englishGlossReference','en','enMeaning','enTranslation','foreignGloss'];
    fields.forEach(key => { try { delete record[key]; } catch (_) {} });
    if (Array.isArray(record.examples)) record.examples.forEach(example => {
      if (!example || typeof example !== 'object') return;
      ['en','english','englishTranslation','translationEn','gloss','glosses','foreignTranslation'].forEach(key => { try { delete example[key]; } catch (_) {} });
    });
  }

  function cleanStoredVocabularyCollections() {
    [dictionary, vocabularyCards, deckBank?.vocabulary].forEach(collection => {
      if (Array.isArray(collection)) collection.forEach(removeForeignFieldsFromStoredRecord);
    });
  }

  function buildOnlineVocabularyIndexes() {
    const cards = new Map();
    const dictionaryEntries = new Map();
    for (const card of vocabularyCards) {
      const key = canonicalKey(card?.word, card?.reading);
      if (key && !cards.has(key)) cards.set(key, card);
    }
    for (const item of dictionary) {
      if (item?.deck !== 'vocabulary') continue;
      const key = canonicalKey(item.word, item.reading);
      if (key && !dictionaryEntries.has(key)) dictionaryEntries.set(key, item);
    }
    return { cards, dictionary: dictionaryEntries };
  }
  function mapOpenJlptEntry(row, level, legacy, indexes) {
    const key = canonicalKey(row.word, row.reading);
    const reviewed = reviewForPair(row.word, row.reading);
    const existingCard = indexes.cards.get(key);
    const existingDictionary = indexes.dictionary.get(key);
    const id = existingCard?.id || existingDictionary?.id || `openjlpt-${String(row.id || hashText(key))}`;
    const exampleSource = Array.isArray(row.examples) ? row.examples.find(example => example?.ja || example?.furigana) : null;
    const dictionaryReference = window.MoriiDictionaryReference || {};
    const jitendex = window.MoriiJitendexIDOverlay?.byPair?.[key] || null;
    // Keep unmatched OpenJLPT rows visible as editorial records instead of
    // throwing ReferenceError while mapping every catalogue entry.
    const unmatched = window.MoriiJitendexIDOverlay?.unmatchedByPair?.[key] || null;
    const editorialDraft = window.MoriiUnmatchedEditorialDrafts?.byPair?.[key] || null;
    const indonesianDraft = jitendex?.meaning
      ? { meaning: jitendex.meaning, status: 'draft-needs-human-review', source: 'Jitendex JP-ID', pos: partOfSpeechLabel({ pos: jitendex.posCodes || [] }) }
      : (dictionaryReference.indonesianDrafts?.[key] || null);
    const existingExampleApproved = existingCard?.exampleReviewed === true && !!String(existingCard?.translation || '').trim();
    const reviewedExampleJp = String(reviewed.exampleJp || (existingExampleApproved ? existingCard?.example : '') || '').trim();
    const jitendexExample = !reviewedExampleJp
      ? (window.MoriiOnlineData?.selectPreferredTranslatedExample?.(jitendex?.examples) ||
        (jitendex?.examples || []).find(example => String(example.jp || '').trim() && String(example.id || '').trim()))
      : null;
    const meaning = String(reviewed.meaning || (existingCard?.meaningReviewed === true ? existingCard.meaning : '')).trim();
    const meaningReviewed = reviewed.meaningReviewed === true || (existingCard?.meaningReviewed === true && !!meaning);
    const exampleJp = reviewedExampleJp || String(jitendexExample?.jp || exampleSource?.ja || '').trim();
    const matchingOpenJlptExample = (Array.isArray(row.examples) ? row.examples : []).find(sourceExample =>
      String(sourceExample?.ja || '').trim() === exampleJp && String(sourceExample?.furigana || '').trim());
    const exampleFurigana = String(reviewed.exampleFurigana ||
      (jitendexExample && exampleJp === jitendexExample.jp ? jitendexExample.furigana : '') ||
      matchingOpenJlptExample?.furigana ||
      (exampleSource?.ja === exampleJp ? exampleSource?.furigana : '') || '').trim();
    const exampleTranslation = String(reviewed.exampleTranslation || (existingExampleApproved ? existingCard.translation : '') || (jitendexExample?.id || '')).trim();
    const exampleReviewed = reviewed.exampleReviewed === true || existingExampleApproved;
    const posReviewed = reviewed.posReviewed === true || existingCard?.posReviewed === true;
    const rowPos = Array.isArray(row.pos) ? row.pos : [];
    const effectivePos = jitendex?.posCodes?.length ? jitendex.posCodes : rowPos;
    const preferredForm = (jitendex?.preferredHeadword && jitendex.preferredHeadword !== row.word ? jitendex.preferredHeadword : '')
      || dictionaryReference.preferredByJmdictIdReading?.[String(row.jmdict_id || '')]?.[String(row.reading || '')]
      || '';
    const displayWord = /[\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff]/u.test(String(row.word || ''))
      ? String(row.word || '').trim() : (jitendex?.usuallyKana ? String(row.word || '').trim() : (preferredForm || String(row.word || '').trim()));
    const legacyDrafts = Array.isArray(legacy?.meaningIndonesianCandidates) ? legacy.meaningIndonesianCandidates : [];
    const draftCandidates = [...new Set([jitendex?.meaning, indonesianDraft?.meaning, editorialDraft?.meaning, editorialDraft?.suggestedMeaning, ...legacyDrafts].map(value => String(value || '').trim()).filter(Boolean))];
    const preferredFormNote = preferredForm && preferredForm !== String(row.word || '').trim()
      ? (jitendex?.usuallyKana
        ? `Bentuk Kanji: ${preferredForm}. Penulisan kana ${String(row.word || '').trim()} juga lazim.`
        : `Bentuk tertulis yang dirujuk: ${preferredForm}.`)
      : '';
    const jitendexExamples = (jitendex?.examples || []).filter(example => example.jp && example.id);
    const chosenExample = jitendexExample || null;
    const exampleSourceName = chosenExample?.sourceName || (exampleSource?.tatoeba_id ? 'Tatoeba' : 'OpenJLPT');
    const exampleSourceUrl = chosenExample?.sourceUrl || (exampleSource?.tatoeba_id
      ? `https://tatoeba.org/en/sentences/show/${encodeURIComponent(exampleSource.tatoeba_id)}`
      : `https://github.com/evanclan/OpenJLPT/blob/v0.3.0/data/json/vocab/${level.toLowerCase()}.json`);
    const exampleLicense = chosenExample?.license || (exampleSource?.tatoeba_id ? 'CC BY 2.0 FR' : 'CC BY-SA 4.0');
    const exampleLicenseUrl = chosenExample?.licenseUrl || (exampleSource?.tatoeba_id ? 'https://creativecommons.org/licenses/by/2.0/fr/' : 'https://creativecommons.org/licenses/by-sa/4.0/');
    const exampleTatoebaId = chosenExample?.tatoebaId || exampleSource?.tatoeba_id || null;
    const entry = {
      ...stripNonIndonesianGlossFields(existingDictionary),
      ...stripNonIndonesianGlossFields(existingCard),
      id, sourceEntryId: String(row.id || ''), sourceJmdictId: row.jmdict_id || jitendex?.jmdictId || null,
      word: String(row.word || '').trim(), kanji: displayWord, displayWord,
      headwordFormSource: preferredForm ? (jitendex ? 'Jitendex JP-ID' : 'JMdict / EDRDG') : '',
      headwordFormNote: preferredFormNote || (preferredForm && preferredForm !== String(row.word || '').trim() ? 'Bentuk tertulis alternatif tersedia.' : ''),
      reading: String(row.reading || '').trim(), rawReading: String(row.reading || '').trim(),
      meaning, meaningReviewed, meaningReviewer: reviewed.meaningReviewer || existingCard?.meaningReviewer || '',
      meaningReviewedAt: reviewed.meaningReviewedAt || existingCard?.meaningReviewedAt || '',
      meaningDraftCandidates: draftCandidates,
      meaningIndonesianDraft: jitendex?.meaning || indonesianDraft?.meaning || editorialDraft?.meaning || legacyDrafts[0] || '',
      meaningDraftSource: jitendex?.meaning ? 'Jitendex JP-ID' : (indonesianDraft?.source || (editorialDraft?.meaning ? editorialDraft.source : (legacyDrafts.length ? 'Kosakata Morii versi lama' : ''))),
      meaningDraftStatus: jitendex?.meaning || editorialDraft?.meaning ? 'draft-needs-human-review' : (indonesianDraft?.status || (legacyDrafts.length ? 'draft-needs-human-review' : '')),
      dictionaryEditorialDraftNote: editorialDraft?.note || '',
      dictionaryEditorialDraftSuggestedMeaning: editorialDraft?.suggestedMeaning || '',
      dictionaryEditorialDraftStatus: editorialDraft?.status || '',
      dictionarySenses: jitendex?.senses || [], dictionaryConcept: jitendex?.concept || '',
      dictionaryNotes: jitendex?.notes || [], dictionaryForms: jitendex?.alternateForms || [],
      dictionarySourceName: jitendex ? 'Jitendex JP-ID' : '',
      dictionarySourceUrl: jitendex ? 'https://github.com/philiaspaceai/jitendex-jp-id' : '',
      dictionarySourceEntryUrl: jitendex?.sourceUrl || '',
      dictionarySourceLicense: jitendex ? 'CC BY-SA 4.0' : '',
      dictionarySourceLicenseUrl: jitendex ? 'https://creativecommons.org/licenses/by-sa/4.0/' : '',
      posCandidateSource: jitendex?.posCodes?.length ? 'Jitendex JP-ID' : (rowPos.length ? 'OpenJLPT' : (editorialDraft?.partOfSpeech ? 'Draf editorial Morii (perlu review)' : '')),
      dictionaryMatchMethod: jitendex?.matchMethod || '',
      dictionaryMatchStatus: jitendex ? 'draft-needs-human-review' : 'no-exact-jitendex-match',
      dictionaryMatchReviewed: false,
      dictionaryUnmatchedReason: unmatched?.manualReviewReason || '',
      dictionaryNearMatchCandidates: Array.isArray(unmatched?.nearMatchCandidates) ? unmatched.nearMatchCandidates : [],
      dictionaryEditorialRiskNotes: [...new Set([...(Array.isArray(unmatched?.editorialRiskNotes) ? unmatched.editorialRiskNotes : []), ...(Array.isArray(editorialDraft?.riskNotes) ? editorialDraft.riskNotes : [])])],
      legacySourceLessons: legacy?.legacyProvenance?.sourceLessons || [],
      legacyReconciliationStatus: legacy?.reconciliation?.status || (legacy ? 'manual-review-no-exact-match' : ''),
      legacyMatchedLevel: legacy?.reconciliation?.matchedLevel || '',
      legacyMatchedSourceEntryId: legacy?.reconciliation?.sourceEntryId || '',
      legacyReconciliationMethod: legacy?.reconciliation?.method || '',
      pos: posReviewed ? [] : effectivePos,
      posMissingFromSource: !rowPos.length,
      partOfSpeech: String(reviewed.partOfSpeech || existingCard?.partOfSpeech || existingDictionary?.partOfSpeech || indonesianDraft?.pos || editorialDraft?.partOfSpeech || partOfSpeechLabel({ pos: effectivePos })).trim(),
      posReviewed, jlptLevel: level, deck: 'vocabulary', lesson: 0,
      example: exampleJp, exampleFurigana,
      exampleFuriganaDraft: (!exampleFurigana && jitendexExample?.furiganaDraft) ? jitendexExample.furiganaDraft : '',
      exampleFuriganaDraftComplete: jitendexExample?.furiganaDraftComplete === true,
      exampleFuriganaDraftSource: jitendexExample?.furiganaDraftSource || '',
      translation: exampleTranslation,
      exampleReviewed, exampleReviewer: reviewed.exampleReviewer || '', exampleReviewedAt: reviewed.exampleReviewedAt || '',
      exampleTatoebaId, exampleSourceName, exampleSourceUrl, exampleLicense, exampleLicenseUrl,
      exampleDraftStatus: exampleTranslation && !exampleReviewed ? 'draft-needs-human-review' : '',
      examples: exampleJp ? [{ jp: exampleJp, furigana: exampleFurigana, id: exampleTranslation, reviewed: exampleReviewed, sourceName: exampleSourceName, sourceUrl: exampleSourceUrl, license: exampleLicense, licenseUrl: exampleLicenseUrl, tatoeba_id: exampleTatoebaId }] : [],
      jitendexExamples,
      photoSearchTerms: [...new Set([jitendex?.meaning, indonesianDraft?.meaning, ...legacyDrafts].map(value => String(value || '').trim()).filter(Boolean))],
      remoteSourceId: String(row.id || ''), onlineSource: 'OpenJLPT', sourceName: 'OpenJLPT',
      sourceUrl: `https://github.com/evanclan/OpenJLPT/blob/${window.MoriiOnlineData?.OPENJLPT_VERSION || 'v0.3.0'}/data/json/vocab/${level.toLowerCase()}.json`,
      sourceLicense: 'CC BY-SA 4.0', sourceLicenseUrl: 'https://creativecommons.org/licenses/by-sa/4.0/',
      sourceStatus: 'community-jlpt-reference-not-official', learningReady: false
    };
    entry.learningReady = isVocabularyEntryComplete(entry);
    return entry;
  }
  function upsertOnlineDictionaryEntry(entry, indexes) {
    const key = canonicalKey(entry.word, entry.reading);
    let existing = indexes.dictionary.get(key);
    if (existing) Object.assign(existing, entry, { id: existing.id || entry.id });
    else {
      existing = { ...entry, type: 'vocabulary', typeLabel: 'KOSAKATA' };
      dictionary.push(existing);
      indexes.dictionary.set(key, existing);
    }
    return existing;
  }
  function furiganaPlainText(markup) {
    const helper = window.MoriiOnlineData?.furiganaPlainText;
    return typeof helper === 'function' ? helper(markup) : String(markup || '').replace(/\{([^{}|]+)\|([^{}|]+)\}/gu, '$1');
  }
  function hasCompleteExampleFurigana(japanese, markup) {
    const helper = window.MoriiOnlineData?.validateFuriganaMarkup;
    if (typeof helper === 'function') return helper(japanese, markup);
    const jp = String(japanese || '').trim(), furi = String(markup || '').trim();
    if (!jp || furiganaPlainText(furi) !== jp) return false;
    const kanji = /[\u3400-\u4DBF\u4E00-\u9FFF\uF900-\uFAFF]/u;
    if (!kanji.test(jp)) return !furi || /\{[^{}|]+\|[^{}|]+\}/u.test(furi);
    if (!furi) return false;
    let cursor = 0, match; const token = /\{([^{}|]+)\|([^{}|]+)\}/gu;
    while ((match = token.exec(furi))) { if (kanji.test(furi.slice(cursor, match.index))) return false; if (!match[1].trim() || !match[2].trim()) return false; cursor = token.lastIndex; }
    return !kanji.test(furi.slice(cursor));
  }
  function isVocabularyEditorialComplete(entry) {
    return entry?.meaningReviewed === true && !!String(entry.meaning || '').trim() &&
      entry?.posReviewed === true && !!String(entry.partOfSpeech || '').trim() && entry.partOfSpeech !== 'Jenis kata belum diverifikasi' &&
      entry?.exampleReviewed === true && !!String(entry.example || entry.examples?.[0]?.jp || '').trim() &&
      !!String(entry.translation || entry.examples?.[0]?.id || '').trim() &&
      hasCompleteExampleFurigana(entry.example || entry.examples?.[0]?.jp || '', entry.exampleFurigana || entry.examples?.[0]?.furigana || '');
  }
  function isVocabularyEntryComplete(entry) {
    // Completeness now means editorial text review only; vocabulary study is not photo-gated.
    return isVocabularyEditorialComplete(entry);
  }
  function syncReviewedLearningCard(entry, indexes) {
    const key = canonicalKey(entry.word, entry.reading);
    const reviewed = isVocabularyEntryComplete(entry);
    entry.learningReady = reviewed;
    const existing = indexes.cards.get(key);
    const card = { ...entry, category: `JLPT ${entry.jlptLevel || entry.level || ''}`, deck: 'vocabulary', learningReady: reviewed };
    if (existing) Object.assign(existing, card, { id: existing.id });
    else { vocabularyCards.push(card); indexes.cards.set(key, card); }
    return reviewed;
  }
  function loadOnlineDataModule() {
    // The browser data layer is a classic script loaded before this app script.
    // Avoid dynamic import(): it fails in several PWA/WebView preview contexts
    // where the calling script is CORS-cross-origin and its base URL is about:blank.
    const module = window.MoriiOnlineData;
    if (module && typeof module.fetchOpenJlptLevel === 'function') return Promise.resolve(module);
    return Promise.reject(new Error('Modul data online Morii tidak tersedia. Pastikan morii-online-data.js termuat sebelum mofira-v2.js.'));
  }
  async function loadOnlineVocabularyUnlocked(requestedLevel = 'all') {
    const levels = requestedLevel === 'all' ? ['N5','N4','N3','N2','N1'] : [String(requestedLevel).toUpperCase()];
    const invalid = levels.filter(level => !JLPT_LEVELS.includes(level));
    if (invalid.length) throw new Error(`Tingkat JLPT tidak valid: ${invalid.join(', ')}`);
    const legacy = await legacyCandidateMap();
    let onlineData;
    try {
      onlineData = await loadOnlineDataModule();
    } catch (error) {
      onlineCatalogError = String(error?.message || 'Modul data online Morii gagal dimuat.');
      updateOnlineCatalogStatus();
      if (activeDeckType === 'vocabulary') renderDictionary();
      throw error;
    }
    let added = 0;
    const failedLevels = [];
    // Avoid repeated Array.find() scans for every catalogue row. A growing
    // 7,808-entry deck would otherwise approach quadratic work at startup.
    const indexes = buildOnlineVocabularyIndexes();
    onlineCatalogError = '';
    updateOnlineCatalogStatus();
    for (const level of levels) {
      if (onlineLoadedLevels.has(level)) continue;
      if (onlineLevelPromises.has(level)) { try { await onlineLevelPromises.get(level); } catch (error) { failedLevels.push({ level, message: String(error?.message || error || 'gagal dimuat') }); } continue; }
      const pending = (async () => {
        onlineLoadingLevels.add(level); updateOnlineCatalogStatus();
        try {
          // Muat pengayaan Indonesia hanya untuk tingkat yang sedang dibuka.
          // Jika pengayaan gagal, katalog Jepang tetap dapat dimuat dan status arti tetap kosong.
          const dictionaryOverlay = window.MoriiJitendexIDOverlay;
          if (dictionaryOverlay && typeof dictionaryOverlay.loadLevel === 'function') {
            try { await dictionaryOverlay.loadLevel(level); }
            catch (overlayError) { console.warn(`Morii: pengayaan arti Indonesia ${level} belum tersedia.`, overlayError); }
          }
          const result = await onlineData.fetchOpenJlptLevel(level);
          if (result.expectedCount && result.rows.length !== result.expectedCount) {
            throw new Error(`Katalog ${level} tidak lengkap: ${result.rows.length}/${result.expectedCount} entri. Data tidak dimasukkan.`);
          }
          for (let rowIndex = 0; rowIndex < result.rows.length; rowIndex++) {
            const row = result.rows[rowIndex];
            const old = legacy.get(canonicalKey(row.word, row.reading));
            const entry = mapOpenJlptEntry(row, level, old, indexes);
            const dictEntry = upsertOnlineDictionaryEntry(entry, indexes);
            syncReviewedLearningCard(dictEntry, indexes);
            added++;
            if ((rowIndex + 1) % 120 === 0) await new Promise(resolve => window.setTimeout(resolve, 0));
          }
          onlineLoadedLevels.add(level);
          onlineCatalogError = '';
          if (activeDeckType === 'vocabulary') {
            syncVocabularyDeckOrder();
            if (currentPage === 'flashcard') renderFlashcard();
            if (currentPage === 'dictionary') renderDictionary();
          }
          refreshHomeJlpt(); updateOnlineCatalogStatus();
          return result.rows.length;
        } catch (error) {
          onlineCatalogError = String(error?.message || 'Katalog online gagal dimuat. Periksa koneksi internet.');
          updateOnlineCatalogStatus();
          if (activeDeckType === 'vocabulary') renderDictionary();
          throw error;
        } finally {
          onlineLoadingLevels.delete(level); updateOnlineCatalogStatus();
        }
      })();
      onlineLevelPromises.set(level, pending);
      try { await pending; } catch (error) { failedLevels.push({ level, message: String(error?.message || error || 'gagal dimuat') }); } finally { onlineLevelPromises.delete(level); }
    }
    if (activeDeckType === 'vocabulary') {
      syncVocabularyDeckOrder();
      if (currentPage === 'flashcard') renderFlashcard();
      if (currentPage === 'dictionary') renderDictionary();
    }
    refreshHomeJlpt();
    if (failedLevels.length) onlineCatalogError = `Level gagal dimuat: ${failedLevels.map(item => `${item.level} (${item.message})`).join('; ')}. Level lain tetap dapat dipakai; tekan muat ulang untuk mencoba lagi.`;
    updateOnlineCatalogStatus();
    if (failedLevels.length && !onlineLoadedLevels.size) throw new Error(onlineCatalogError);
    return { levels, loadedLevels: [...onlineLoadedLevels], entries: onlineCatalogLoadedCount(), added, failedLevels };
  }
  // Serialize catalogue mutations across levels. This keeps the lookup indexes
  // coherent when a learner selects a level while an idle-time background load
  // is already running.
  let onlineVocabularyLoadChain = Promise.resolve();
  function loadOnlineVocabulary(requestedLevel = 'all') {
    const run = onlineVocabularyLoadChain.then(() => loadOnlineVocabularyUnlocked(requestedLevel));
    onlineVocabularyLoadChain = run.catch(() => undefined);
    return run;
  }
  let vocabularyBackgroundQueue = [];
  let vocabularyBackgroundRunning = false;
  let vocabularyBackgroundTimer = 0;
  function scheduleBackgroundVocabularyLevels(priorityLevel = 'N5') {
    const priority = String(priorityLevel || 'N5').toUpperCase();
    const order = [priority, ...JLPT_LEVELS.filter(level => level !== priority)];
    vocabularyBackgroundQueue = order.filter(level => !onlineLoadedLevels.has(level));
    if (vocabularyBackgroundRunning || !vocabularyBackgroundQueue.length) return;
    vocabularyBackgroundRunning = true;
    const scheduleNext = (next, delay = 2600) => {
      vocabularyBackgroundTimer = window.setTimeout(() => {
        if (typeof window.requestIdleCallback === 'function') {
          window.requestIdleCallback(() => next(), { timeout: 9000 });
        } else next();
      }, delay);
    };
    const next = async () => {
      if (!vocabularyBackgroundQueue.length) { vocabularyBackgroundRunning = false; return; }
      // Large Jitendex bundles are parsed only while Vocabulary is foregrounded
      // and the browser is idle; the first selected level remains interactive.
      if (document.hidden || state.settings.focusMode !== 'vocabulary') {
        scheduleNext(next, 1800);
        return;
      }
      const level = vocabularyBackgroundQueue.shift();
      try { await loadOnlineVocabulary(level); }
      catch (error) { console.warn(`Morii: pemuatan latar ${level} ditunda.`, error); }
      scheduleNext(next, 3200);
    };
    scheduleNext(next, 2600);
  }
  async function requestVocabularyCatalog(level = 'all') {
    const selected = String(level || 'all').toUpperCase();
    const priority = selected === 'ALL' ? 'N5' : selected;
    if (!JLPT_LEVELS.includes(priority)) throw new Error(`Tingkat JLPT tidak valid: ${level}`);
    const result = await loadOnlineVocabulary(priority);
    scheduleBackgroundVocabularyLevels(priority);
    return result;
  }
  window.loadMoriiOnlineVocabulary = requestVocabularyCatalog;
  window.getMoriiVocabularyCoverage = () => ({ ...onlineCatalogReviewCounts(), loadedLevels: [...onlineLoadedLevels], expectedTotal: window.MoriiOnlineData?.OPENJLPT_TOTAL || 7808 });
  function openNextPendingVocabularyEntry() {
    const items = dictionaryItemsForSwipe.filter(item => item.deck === 'vocabulary');
    if (!items.length) { showToast('Muat katalog JLPT terlebih dahulu.'); return; }
    const current = items.findIndex(item => item.id === activeDictionaryItem?.id);
    for (let offset = 1; offset <= items.length; offset++) {
      const index = (Math.max(-1, current) + offset) % items.length;
      const item = items[index];
      if (!isVocabularyEditorialComplete(item)) {
        dictionarySwipeIndex = dictionaryItemsForSwipe.findIndex(row => row.id === item.id);
        openDictionaryItem(item);
        return;
      }
    }
    showToast('Semua materi teks pada filter ini sudah ditinjau.');
  }
  function renderOnlineEntryReview(item) {
    const panel = $('#moriiVocabularyReview');
    if (!panel || !item || item.deck !== 'vocabulary') return;
    panel.hidden = false;
    activeDictionaryItem = item;
    const meaningInput = $('#moriiMeaningInput');
    const posInput = $('#moriiPosInput');
    const exampleInput = $('#moriiExampleInput');
    const furiganaInput = $('#moriiExampleFuriganaInput');
    const translationInput = $('#moriiExampleTranslationInput');
    const reviewerInput = $('#moriiReviewerInput');
    if (meaningInput) meaningInput.value = item.meaning || item.meaningIndonesianDraft || item.meaningDraftCandidates?.[0] || '';
    if (posInput) posInput.value = item.posReviewed ? (item.partOfSpeech || '') : (item.partOfSpeech === 'Jenis kata belum diverifikasi' ? '' : (item.partOfSpeech || ''));
    if (exampleInput) exampleInput.value = item.example || '';
    if (furiganaInput) furiganaInput.value = item.exampleFurigana || item.exampleFuriganaDraft || '';
    if (translationInput) translationInput.value = item.translation || '';
    if (reviewerInput && !reviewerInput.value) reviewerInput.value = String(item.exampleReviewer || item.meaningReviewer || state.profile?.nickname || '').trim();
    const note = $('#moriiReviewStatus');
    if (note) note.textContent = item.meaningReviewed && item.exampleReviewed
      ? `Arti dan contoh ditinjau pada ${item.meaningReviewedAt || item.exampleReviewedAt || 'tanggal tersimpan'}.`
      : item.dictionaryMatchStatus === 'no-exact-jitendex-match'
        ? `Belum ada pasangan kata dan bacaan yang cocok tepat di Jitendex JP-ID.${item.dictionaryNearMatchCandidates?.length ? ` Ada ${item.dictionaryNearMatchCandidates.length} kandidat dekat yang ditampilkan sebagai petunjuk editorial saja; bukan arti yang sudah terverifikasi.` : ' Tidak ada kandidat yang dapat dipastikan.'}`
        : item.dictionarySourceName
          ? 'Kandidat arti, rincian makna, catatan, dan contoh tersedia dari Jitendex JP-ID. Periksa kembali kecocokan dengan entri ini sebelum menyetujuinya.'
          : item.dictionaryEditorialDraftStatus
            ? 'Draf arti editorial sementara tersedia dari gloss OpenJLPT. Draf ini bukan padanan Jitendex dan wajib ditinjau sebelum disetujui.'
            : item.meaningDraftCandidates?.length
            ? `Ada kandidat arti dari materi kosakata lama: ${item.meaningDraftCandidates.join(' / ')}. Periksa konteks sebelum menyetujui.`
            : 'Sumber menyediakan ejaan, bacaan, kelas kata, dan contoh Jepang; arti Indonesia perlu dilengkapi melalui peninjauan.';
    const posStatus = $('#moriiPosSourceStatus');
    if (posStatus) posStatus.textContent = item.posMissingFromSource && item.posCandidateSource === 'Jitendex JP-ID'
      ? 'Kelas kata kandidat dilengkapi dari Jitendex JP-ID; periksa konteks sebelum menyetujuinya.'
      : item.posMissingFromSource
        ? (item.posReviewed ? `Sumber tidak menyediakan kelas kata; klasifikasi manual tersimpan sebagai ${item.partOfSpeech}.` : 'Sumber belum menyediakan kelas kata untuk entri ini. Tentukan kelas kata secara manual sebelum menyimpan review.')
        : 'Kelas kata dari metadata sumber ditampilkan sebagai kandidat; periksa konteks sebelum menyetujuinya.';
    const photoStatus = $('#moriiPhotoReviewStatus');
    const assets = approvedVocabularyImagesFor(item);
    const mainAsset = assets.find(asset => asset.role === 'main' || asset.primary === true) || null;
    if (photoStatus) photoStatus.textContent = mainAsset
      ? `Foto utama disetujui: ${mainAsset.provider || 'Wikimedia Commons'} · ${mainAsset.license || 'lisensi tercatat'}.`
      : assets.length
        ? `${assets.length} foto tambahan disetujui, tetapi foto utama untuk Flashcard belum dipilih.`
        : `Belum ada foto utama untuk ${item.word} (${item.reading}). Cari kandidat lalu periksa makna, jenis foto, lisensi, dan atribusinya.`;
    ['moriiPhotoCheckMeaning','moriiPhotoCheckPhotograph','moriiPhotoCheckLicense','moriiPhotoCheckRedistribution'].forEach(id => { const input = $(`#${id}`); if (input) input.checked = false; });
    const queryPanel = $('#moriiPhotoSearchQueries'); if (queryPanel) queryPanel.textContent = '';
    const manualQueryInput = $('#moriiPhotoManualQuery'); if (manualQueryInput) manualQueryInput.value = '';
    const candidatesPanel = $('#moriiPhotoCandidates');
    if (candidatesPanel) {
      candidatesPanel.replaceChildren();
      idbGet(STORE_META, `photo-candidates:${item.id}`).then(cached => {
        if (!cached || !candidatesPanel.isConnected || activeDictionaryItem?.id !== item.id) return;
        showPhotoCandidates(cached.candidates || [], photoSearchToken);
        const queryPanel = $('#moriiPhotoSearchQueries');
        if (queryPanel && cached.queries?.length) queryPanel.textContent = `Istilah dicoba: ${cached.queries.map(row => `${row.query} (${row.status})`).join(' · ')}`;
        if (cached.searchError) {
          const note = document.createElement('p'); note.className = 'morii-online-note is-error'; note.textContent = `Pencarian terakhir gagal: ${cached.searchError}`;
          candidatesPanel.prepend(note);
        }
      }).catch(() => {});
    }
    const credit = $('#moriiApprovedPhotoCredit');
    if (credit) {
      credit.replaceChildren();
      if (assets.length) {
        const asset = assets.find(row => row.role === 'main') || assets[0];
        const text = document.createElement('span');
        text.textContent = `${asset.attributionRequired === false ? '' : `Foto oleh ${asset.artist || asset.creator || asset.attribution || 'kreator tidak tercatat'} · `}${asset.license || 'Lisensi tercatat'}. `;
        const sourceLink = document.createElement('a'); sourceLink.href = asset.sourceUrl; sourceLink.target = '_blank'; sourceLink.rel = 'noopener noreferrer'; sourceLink.textContent = 'Sumber foto';
        const licenseLink = document.createElement('a'); licenseLink.href = asset.licenseUrl; licenseLink.target = '_blank'; licenseLink.rel = 'noopener noreferrer'; licenseLink.textContent = 'Lisensi';
        credit.append(text, sourceLink, document.createTextNode(' · '), licenseLink);
      } else { credit.textContent = 'Kredit dan lisensi ditampilkan di sini setelah foto disetujui.'; }
    }
    const findButton = $('#moriiFindPhoto'); if (findButton) findButton.textContent = assets.length ? 'Cari / ganti foto' : 'Cari foto untuk kata ini';
    const ready = $('#moriiLearningReady');
    if (ready) ready.textContent = isVocabularyEditorialComplete(item)
      ? (mainAsset
        ? 'Materi teks dan foto utama sudah ditinjau. Entri siap masuk Flashcard Kosakata.'
        : 'Materi teks sudah ditinjau. Pilih foto utama yang sesuai dan selesaikan empat pemeriksaan agar Flashcard aktif.')
      : (mainAsset
        ? 'Foto utama sudah disetujui. Review arti Indonesia, kelas kata, contoh Jepang, Furigana lengkap, dan terjemahan sebelum mengaktifkan Flashcard.'
        : 'Belum lengkap: review arti Indonesia, kelas kata, contoh, Furigana, terjemahan, dan foto utama sebelum mengaktifkan Flashcard.');
    const source = $('#moriiEntrySource');
    if (source) { source.href = item.sourceUrl || window.MoriiOnlineData?.OPENJLPT_REPOSITORY || 'https://github.com/evanclan/OpenJLPT'; source.textContent = `${item.sourceName || 'OpenJLPT'} · ${item.sourceLicense || 'CC BY-SA 4.0'}`; }
    const sourceNote = $('#moriiEntrySourceNote');
    if (sourceNote) sourceNote.textContent = `ID sumber: ${item.remoteSourceId || item.sourceEntryId || item.id}. Klasifikasi JLPT adalah estimasi komunitas. Contoh: ${exampleSourceDetails(item).sourceName} (${exampleSourceDetails(item).license}).`;
    const furiganaState = $('#moriiFuriganaReviewState');
    if (furiganaState) furiganaState.textContent = hasCompleteExampleFurigana(item.example || '', item.exampleFurigana || '')
      ? 'Furigana sumber/review sudah menutupi seluruh Kanji.'
      : item.exampleFuriganaDraft
        ? (item.exampleFuriganaDraftComplete ? 'Usulan otomatis dari headword-bacaan Jitendex tersedia. Periksa setiap bacaan sebelum menyetujui.' : 'Usulan otomatis hanya menutup sebagian Kanji. Lengkapi dan periksa semua bacaan sebelum menyetujui.')
        : 'Furigana belum lengkap. Semua Kanji dalam contoh harus ditandai sebelum disetujui.';
  }
  async function saveOnlineVocabularyReview() {
    const item = activeDictionaryItem;
    if (!item || item.deck !== 'vocabulary') return;
    const meaning = String($('#moriiMeaningInput')?.value || '').trim();
    const partOfSpeech = String($('#moriiPosInput')?.value || '').trim();
    const exampleJp = String($('#moriiExampleInput')?.value || '').trim();
    const exampleFurigana = String($('#moriiExampleFuriganaInput')?.value || '').trim();
    const exampleTranslation = String($('#moriiExampleTranslationInput')?.value || '').trim();
    const reviewer = String($('#moriiReviewerInput')?.value || '').trim();
    if (!meaning) { showToast('Isi arti bahasa Indonesia yang sudah diverifikasi.'); return; }
    if (!partOfSpeech || partOfSpeech === 'Jenis kata belum diverifikasi') { showToast('Isi kelas kata dalam bahasa Indonesia dan periksa kembali.'); return; }
    if (!exampleJp || !exampleTranslation) { showToast('Isi satu contoh Jepang dan terjemahan Indonesianya yang sudah diperiksa.'); return; }
    if (!hasCompleteExampleFurigana(exampleJp, exampleFurigana)) { showToast('Furigana harus sama persis dengan kalimat dan menandai setiap Kanji. Periksa format {漢字|かな}.'); return; }
    if (!reviewer) { showToast('Isi nama atau inisial reviewer terlebih dahulu.'); return; }
    if (!confirm('Pastikan arti, kelas kata, contoh Jepang, semua Furigana, dan terjemahan Indonesia sudah diperiksa. Simpan sebagai hasil review manusia?')) return;
    const date = localIsoDate();
    const review = {
      word: item.word, reading: item.reading,
      meaning, meaningReviewed: true, meaningReviewer: reviewer, meaningReviewedAt: date,
      partOfSpeech, posReviewed: true, posReviewer: reviewer, posReviewedAt: date,
      exampleJp, exampleTranslation, exampleFurigana,
      exampleReviewed: true, exampleReviewer: reviewer, exampleReviewedAt: date
    };
    const key = canonicalKey(item.word, item.reading);
    onlineCatalogReviews[key] = review;
    item.meaning = meaning; item.meaningReviewed = true; item.meaningReviewer = review.meaningReviewer; item.meaningReviewedAt = date;
    item.partOfSpeech = partOfSpeech; item.pos = []; item.posReviewed = true; item.example = exampleJp; item.translation = exampleTranslation;
    item.exampleReviewed = true; item.exampleReviewer = review.exampleReviewer; item.exampleReviewedAt = date; item.exampleFurigana = exampleFurigana;
    item.examples = [{ jp: exampleJp, furigana: exampleFurigana, id: exampleTranslation, reviewed: true, reviewer: review.exampleReviewer, reviewedAt: date, ...exampleSourceDetails(item) }];
    const meta = await idbGet(STORE_META, 'online-catalog-reviews').catch(() => null);
    const reviews = { ...(meta?.reviews || {}), [key]: review };
    await idbPut(STORE_META, { key: 'online-catalog-reviews', reviews });
    const card = vocabularyCards.find(row => canonicalKey(row.word, row.reading) === key);
    if (card) Object.assign(card, item);
    const ready = syncReviewedLearningCard(item);
    if (activeDeckType === 'vocabulary') { syncVocabularyDeckOrder(); renderFlashcard(); renderDictionary(); }
    renderOnlineEntryReview(item);
    updateHomeStats(); refreshHomeJlpt(); persist();
    showToast(ready ? 'Arti dan contoh tersimpan. Entri siap dipelajari.' : 'Review arti dan contoh tersimpan. Pilih foto utama untuk mengaktifkan kartu belajar.');
  }
  function escapeInline(value) { return escapeHTML(String(value || '')); }
  function showPhotoCandidates(candidates, token) {
    if (token !== photoSearchToken) return;
    const panel = $('#moriiPhotoCandidates'); if (!panel) return;
    activePhotoCandidates = candidates;
    panel.replaceChildren();
    if (!candidates.length) {
      const note = document.createElement('p'); note.className = 'morii-online-note';
      note.textContent = 'Tidak ada foto berlisensi yang memenuhi filter awal. Coba istilah pencarian lain atau periksa sumber foto secara manual.';
      panel.append(note); return;
    }
    candidates.forEach((candidate, index) => {
      const card = document.createElement('article'); card.className = `morii-photo-candidate${index === 0 ? ' is-top-match' : ''}`;
      const image = document.createElement('img'); image.src = candidate.url; image.alt = candidate.alt; image.loading = 'lazy';
      const copy = document.createElement('div'); copy.className = 'morii-photo-candidate-copy';
      const title = document.createElement('b'); title.textContent = candidate.title;
      const relevance = document.createElement('small'); relevance.className = 'morii-photo-relevance'; relevance.textContent = candidate.matchLabel || (index === 0 ? 'Kandidat paling relevan' : 'Kandidat terkait');
      const description = document.createElement('p'); description.textContent = candidate.description || candidate.alt;
      const license = document.createElement('small'); license.textContent = `${candidate.license} · ${candidate.artist}${candidate.shareAlikeRequired ? ' · adaptasi wajib tetap CC BY-SA' : ''}`;
      const matched = document.createElement('small'); matched.textContent = candidate.matchedQueries?.length ? `Ditemukan melalui: ${candidate.matchedQueries.join(' · ')}` : `Ukuran ${candidate.width}×${candidate.height} · ${candidate.mime}`;
      const source = document.createElement('a'); source.href = candidate.sourceUrl; source.target = '_blank'; source.rel = 'noopener noreferrer'; source.textContent = 'Lihat sumber asli ↗';
      const licenseLink = document.createElement('a'); licenseLink.href = candidate.licenseUrl; licenseLink.target = '_blank'; licenseLink.rel = 'noopener noreferrer'; licenseLink.textContent = 'Lisensi ↗';
      const choose = document.createElement('button'); choose.type = 'button'; choose.textContent = 'Gunakan foto ini';
      choose.addEventListener('click', () => approveCommonsPhoto(candidate));
      copy.append(relevance, title, description, license, matched, source, licenseLink, choose);
      card.append(image, copy); panel.append(card);
    });
  }
  async function searchPhotosForActiveEntry() {
    if (!CURATION_MODE) return;
    const item = activeDictionaryItem;
    if (!item || item.deck !== 'vocabulary') return;
    const button = $('#moriiFindPhoto'); const panel = $('#moriiPhotoCandidates');
    const manualQuery = String($('#moriiPhotoManualQuery')?.value || '').trim();
    const token = ++photoSearchToken;
    photoSearchAbortController?.abort();
    photoSearchAbortController = new AbortController();
    const controller = photoSearchAbortController;
    if (button) { button.disabled = true; button.textContent = 'Mencari foto…'; }
    if (panel) { panel.replaceChildren(); const note = document.createElement('p'); note.className = 'morii-online-note'; note.textContent = 'Mencari foto kandidat dari Wikimedia Commons. Semua hasil tetap harus diperiksa sebelum digunakan.'; panel.append(note); }
    try {
      const cached = await idbGet(STORE_META, `photo-candidates:${item.id}`).catch(() => null);
      let candidates = !manualQuery && !cached?.manualQuery && !cached?.searchError && Array.isArray(cached?.candidates) && cached.candidates.length > 0 && cached?.expiresAt > Date.now() ? cached.candidates : null;
      let queryLog = !manualQuery && !cached?.manualQuery && cached?.queries ? cached.queries : [];
      if (!candidates) {
        const response = await window.MoriiOnlineData.searchCommonsPhotoCandidates({
          id: item.id, sourceEntryId: item.sourceEntryId || item.remoteSourceId || item.id,
          remoteSourceId: item.remoteSourceId || item.sourceEntryId || item.id,
          word: item.word, displayWord: item.displayWord || item.word, kanji: item.kanji,
          reading: item.reading, jlptLevel: item.jlptLevel,
          meaningIndonesianDraft: item.meaningIndonesianDraft || item.meaning,
          meaning: item.meaning, photoSearchTerms: item.photoSearchTerms || []
        }, { limit: 8, perQueryLimit: 5, signal: controller.signal, manualQuery });
        candidates = response.candidates;
        queryLog = response.queries || [];
        await idbPut(STORE_META, { key: `photo-candidates:${item.id}`, candidates, queries: queryLog, manualQuery, searchError: '', searchedAt: new Date().toISOString(), expiresAt: Date.now() + 30 * 24 * 60 * 60 * 1000 }).catch(() => {});
      }
      const queryPanel = $('#moriiPhotoSearchQueries');
      if (queryPanel) queryPanel.textContent = queryLog.length ? `Istilah dicoba: ${queryLog.map(row => `${row.query} (${row.status})`).join(' · ')}` : '';
      showPhotoCandidates(candidates, token);
    } catch (error) {
      if (error?.name !== 'AbortError' && token === photoSearchToken) {
        await idbPut(STORE_META, { key: `photo-candidates:${item.id}`, candidates: [], queries: [], manualQuery, searchError: String(error?.message || error), searchedAt: new Date().toISOString(), expiresAt: Date.now() + 60 * 60 * 1000 }).catch(() => {});
        if (panel) { panel.replaceChildren(); const note = document.createElement('p'); note.className = 'morii-online-note is-error'; note.textContent = error.message || 'Foto tidak dapat dimuat. Periksa koneksi internet.'; panel.append(note); }
      }
    } finally {
      if (button && token === photoSearchToken) { button.disabled = false; button.textContent = approvedVocabularyImagesFor(item).length ? 'Cari / ganti foto' : 'Cari foto untuk kata ini'; }
    }
  }
  async function approveCommonsPhoto(candidate) {
    const item = activeDictionaryItem;
    if (!item || !candidate) return;
    const reviewer = String($('#moriiReviewerInput')?.value || '').trim();
    if (!reviewer) { showToast('Isi nama atau inisial reviewer sebelum menyetujui foto.'); return; }
    const checks = [
      ['moriiPhotoCheckMeaning','kecocokan makna'], ['moriiPhotoCheckPhotograph','jenis fotografi'],
      ['moriiPhotoCheckLicense','lisensi dan sumber'], ['moriiPhotoCheckRedistribution','hak penggunaan dan redistribusi']
    ];
    const missing = checks.filter(([id]) => !document.getElementById(id)?.checked).map(([,label]) => label);
    if (missing.length) { showToast(`Lengkapi pemeriksaan foto terlebih dahulu: ${missing.join(', ')}.`); return; }
    if (!window.MoriiOnlineData?.isReusableCommonsLicense?.(candidate.license, candidate.licenseUrl)) { showToast('Lisensi kandidat tidak lolos filter penggunaan ulang.'); return; }
    const accepted = confirm(`Setujui foto “${candidate.title}” untuk ${item.word} (${item.reading})?\n\nKreator: ${candidate.artist}\nLisensi: ${candidate.license}\nReviewer: ${reviewer}\n\nPastikan semua empat kotak verifikasi memang benar.`);
    if (!accepted) return;
    const asset = {
      ...candidate,
      id: candidate.id,
      deck: 'vocabulary', word: item.word, reading: item.reading, jlptLevel: item.jlptLevel,
      role: 'main', semanticMatchConfirmed: true, photographConfirmed: true,
      imageReviewed: true, imageReviewer: reviewer, imageReviewedAt: localIsoDate(),
      licenseReviewConfirmed: true, redistributionAllowed: true,
      attribution: candidate.attribution || candidate.artist,
      attributionRequired: candidate.attributionRequired !== false,
      reviewStatus: 'learner-confirmed-and-approved'
    };
    const assets = imageEntriesFor(item).filter(row => row.role !== 'main');
    assets.unshift(asset);
    vocabCatalog[item.id] = { id: item.id, word: item.word, reading: item.reading, jlptLevel: item.jlptLevel, images: assets };
    item.images = assets;
    const dictionaryItem = dictionary.find(row => row.deck === 'vocabulary' && row.id === item.id);
    if (dictionaryItem) dictionaryItem.images = assets;
    const card = vocabularyCards.find(row => canonicalKey(row.word, row.reading) === canonicalKey(item.word, item.reading));
    if (card) card.images = assets;
    const meta = await idbGet(STORE_META, 'image-catalog').catch(() => null);
    await idbPut(STORE_META, { key: 'image-catalog', catalog: { ...(meta?.catalog || {}), ...vocabCatalog }, kanjiCatalog: { ...(meta?.kanjiCatalog || kanjiImageCatalog) } });
    const ready = syncReviewedLearningCard(item);
    renderOnlineEntryReview(item);
    if (activeDeckType === 'vocabulary') { syncVocabularyDeckOrder(); renderFlashcard(); renderDictionary(); }
    refreshHomeJlpt(); persist(); refreshImagePackageUi();
    showToast(ready ? 'Foto tersimpan dengan atribusi. Entri siap dipelajari.' : 'Foto tersimpan dengan atribusi. Verifikasi arti dan contoh untuk mengaktifkan kartu belajar.');
  }

  // Import and persist curated JLPT data without guessing the old Lesson-to-level mapping.
  async function registerVocabularyEntries(rawEntries, persistCatalog = true) {
    if (!Array.isArray(rawEntries) || !rawEntries.length) throw new Error('Katalog tidak berisi entri.');
    const seen = new Set();
    const normalized = rawEntries.map(normalizeImportedEntry);
    for (const entry of normalized) {
      const key = canonicalKey(entry.word, entry.reading);
      if (seen.has(key)) throw new Error(`Duplikasi kosakata ditemukan: ${entry.word} (${entry.reading}).`);
      seen.add(key);
    }
    const cardIndex = new Map(vocabularyCards.map(card => [canonicalKey(card.word, card.reading), card]));
    const dictionaryIndex = new Map(dictionary.filter(item => item.deck === 'vocabulary').map(item => [canonicalKey(item.word, item.reading), item]));
    let added = 0, updated = 0;
    for (let index = 0; index < normalized.length; index++) {
      const entry = normalized[index];
      const key = canonicalKey(entry.word, entry.reading);
      const existingCard = cardIndex.get(key);
      let card;
      if (existingCard) {
        Object.assign(existingCard, entry, { id: existingCard.id, lesson: 0, sourceLesson: null });
        card = existingCard; updated++;
      } else {
        card = { ...entry, category: `JLPT ${entry.jlptLevel}` };
        vocabularyCards.push(card); cardIndex.set(key, card); added++;
      }
      if (entry.images?.length) vocabCatalog[card.id] = { ...entry, id: card.id, images: entry.images };
      const existingDictionary = dictionaryIndex.get(key);
      const dictionaryEntry = { id: card.id, word: card.word, kanji: card.kanji, reading: card.reading, rawReading: card.reading, meaning: card.meaning, type: 'vocabulary', typeLabel: 'KOSAKATA', partOfSpeech: card.partOfSpeech, jlptLevel: card.jlptLevel, deck: 'vocabulary', lesson: 0, example: card.example, translation: card.translation, examples: card.examples, images: card.images };
      if (existingDictionary) Object.assign(existingDictionary, dictionaryEntry);
      else { dictionary.push(dictionaryEntry); dictionaryIndex.set(key, dictionaryEntry); }
      if ((index + 1) % 120 === 0) await new Promise(resolve => window.setTimeout(resolve, 0));
    }
    if (persistCatalog) await idbPut(STORE_CATALOG, { key: 'jlpt-entries', entries: normalized });
    if (activeDeckType === 'vocabulary') { syncVocabularyDeckOrder(); renderFlashcard(); renderDictionary(); }
    updateHomeStats(); refreshHomeJlpt(); persist(); refreshImagePackageUi();
    return { added, updated, total: normalized.length };
  }
  window.importMoriiJLPTCatalog = registerVocabularyEntries;
  async function restoreImportedCatalog() {
    try {
      const saved = await idbGet(STORE_CATALOG, 'jlpt-entries');
      if (saved?.entries?.length) await registerVocabularyEntries(saved.entries, false);
      const reviewMeta = await idbGet(STORE_META, 'online-catalog-reviews');
      if (reviewMeta?.reviews) onlineCatalogReviews = { ...reviewMeta.reviews };
      const imageMeta = await idbGet(STORE_META, 'image-catalog');
      // Text Edition permanently clears obsolete vocabulary-photo cache once,
      // keeping Kanji detail images. A single cursor transaction avoids one
      // IndexedDB transaction per old image on every app launch.
      vocabCatalog = Object.create(null);
      if (imageMeta?.kanjiCatalog) kanjiImageCatalog = { ...kanjiImageCatalog, ...imageMeta.kanjiCatalog };
      const photoCleanup = await idbGet(STORE_META, 'text-edition-photo-cleanup-v2');
      if (!photoCleanup?.done) {
        const removedImageKeys = await idbCleanupTextEditionPhotos(kanjiImageCatalog);
        for (const key of removedImageKeys) {
          const objectUrl = objectUrls.get(key);
          if (objectUrl) { URL.revokeObjectURL(objectUrl); objectUrls.delete(key); }
        }
      }
      const furiMeta = await idbGet(STORE_META, 'furigana-overrides');
      if (furiMeta?.value) furiganaOverrides = furiMeta.value;
      if (activeDeckType === 'vocabulary') { renderFlashcard(); renderDictionary(); }
      renderNavigationForMode(); refreshHomeJlpt();
    } catch (error) { console.warn('Mofira: katalog lokal belum dapat dibuka.', error); }
  }

  async function importImageCatalog(file) {
    const parsed = JSON.parse(await file.text());
    const assets = Array.isArray(parsed) ? parsed : parsed.assets;
    if (!Array.isArray(assets) || !assets.length) throw new Error('Format katalog gambar harus memiliki assets berisi minimal satu aset.');
    const next = { ...vocabCatalog };
    const nextKanji = { ...kanjiImageCatalog };
    const errors = [];
    let valid = 0;
    assets.forEach((asset, index) => {
      try {
        if (!asset || typeof asset !== 'object' || Array.isArray(asset)) throw new Error('Aset harus berupa objek.');
        const deck = String(asset.deck || '').toLowerCase();
        if (deck === 'vocabulary') throw new Error('Edisi teks Morii tidak menerima foto Kosakata.');
        if (deck !== 'kanji') throw new Error('Hanya aset gambar detail Kanji yang masih didukung.');
        const url = requireHttpsUrl(asset.url || asset.downloadUrl, 'URL gambar');
        const sourceUrl = requireHttpsUrl(asset.sourceUrl, 'URL sumber asli');
        const licenseUrl = requireHttpsUrl(asset.licenseUrl, 'URL lisensi');
        const provider = String(asset.provider || asset.sourceName || '').trim();
        const license = String(asset.license || '').trim();
        const alt = String(asset.alt || '').trim();
        if (!provider || !license || !alt) throw new Error('provider, license, dan alt wajib diisi.');
        if (asset.imageReviewed !== true || asset.semanticMatchConfirmed !== true || asset.photographConfirmed !== true || !String(asset.imageReviewer || '').trim() || !isRealCalendarDate(asset.imageReviewedAt)) {
          throw new Error('Foto wajib lolos review manusia: kecocokan makna, jenis fotografi, reviewer, dan tanggal review yang valid.');
        }
        if (typeof asset.attributionRequired !== 'boolean') throw new Error('attributionRequired harus dinyatakan true atau false.');
        if (asset.attributionRequired === true && !String(asset.attribution || '').trim()) throw new Error('Atribusi wajib tetapi teks attribution kosong.');
        const id = String(asset.id || `img-${hashText(`${deck}|${url}`)}`);
        if (deck === 'kanji') {
          const glyph = String(asset.kanji || asset.character || '').trim();
          if (!glyph || Array.from(glyph).length !== 1 || !/[\u3400-\u4DBF\u4E00-\u9FFF\uF900-\uFAFF]/u.test(glyph)) throw new Error('Aset Kanji harus menargetkan tepat satu karakter Kanji.');
          const current = nextKanji[glyph] || [];
          const merged = new Map(current.map(item => [catalogAssetId(item), item]));
          merged.set(id, { ...asset, id, url, sourceUrl, licenseUrl, provider, license, deck, kanji: glyph, role: 'detail' });
          nextKanji[glyph] = [...merged.values()];
          valid++;
          return;
        }
        const word = String(asset.word || '').trim();
        const reading = String(asset.reading || '').trim();
        const level = String(asset.jlptLevel || asset.level || '').toUpperCase();
        if (!word || !reading || !JLPT_LEVELS.includes(level)) throw new Error('Foto Kosakata wajib memiliki word, reading, dan jlptLevel N5–N1.');
        const role = String(asset.role || '').toLowerCase();
        if (!['main', 'thumbnail', 'gallery'].includes(role)) throw new Error('role foto Kosakata harus main, thumbnail, atau gallery.');
        if (!window.MoriiOnlineData?.isApprovedVocabularyPhotoAsset?.({ ...asset, deck, role, url, sourceUrl, licenseUrl, provider, license, word, reading, jlptLevel: level })) {
          throw new Error('Foto Kosakata impor harus memiliki empat persetujuan review, kreator, lisensi yang dapat digunakan ulang, URL HTTPS, dan tanggal reviewer valid.');
        }
        const entryKey = String(asset.entryId || canonicalKey(word, reading));
        const currentEntry = next[entryKey];
        const currentImages = currentEntry?.images || (Array.isArray(currentEntry) ? currentEntry : []);
        const merged = new Map(currentImages.map(item => [catalogAssetId(item), item]));
        merged.set(id, { ...asset, id, url, sourceUrl, licenseUrl, provider, license, deck, word, reading, jlptLevel: level, role });
        next[entryKey] = { id: entryKey, word, reading, jlptLevel: level, images: [...merged.values()] };
        valid++;
      } catch (error) { errors.push(`Aset ${index + 1}: ${error.message}`); }
    });
    if (errors.length) throw new Error(`Katalog tidak diimpor karena ${errors.length} aset tidak valid. ${errors.slice(0, 4).join(' ')}`);
    vocabCatalog = next;
    kanjiImageCatalog = nextKanji;
    await idbPut(STORE_META, { key: 'image-catalog', catalog: vocabCatalog, kanjiCatalog: kanjiImageCatalog });
    if (activeDeckType === 'vocabulary') { renderFlashcard(); renderDictionary(); }
    refreshImagePackageUi();
    return valid;
  }
  window.importMoriiImageCatalog = importImageCatalog;

  function collectPackageAssets(levels) {
    const entries = dictionary.filter(item => item.deck === 'vocabulary' && levels.includes(item.jlptLevel));
    const assets = [];
    entries.forEach(item => approvedVocabularyImagesFor(item).forEach(asset => {
      const url = validAssetUrl(asset.url || asset.downloadUrl);
      if (url && !assets.some(existing => catalogAssetId(existing) === catalogAssetId(asset))) assets.push({ ...asset, url, jlptLevel: item.jlptLevel, word: item.word, reading: item.reading });
    }));
    return assets;
  }
  function formatBytes(bytes) {
    const n = Math.max(0, Number(bytes) || 0);
    if (n < 1024) return `${n} B`;
    if (n < 1024 ** 2) return `${(n / 1024).toFixed(1)} KB`;
    if (n < 1024 ** 3) return `${(n / (1024 ** 2)).toFixed(1)} MB`;
    return `${(n / (1024 ** 3)).toFixed(2)} GB`;
  }
  function renderDownloadManager() {
    const root = $('#mofiraDownloadManager'); if (!root) return;
    const selected = $$q('[data-image-level]:checked', root).map(input => input.value);
    const assets = collectPackageAssets(selected);
    const estimated = assets.reduce((sum, asset) => sum + (Number(asset.bytes || asset.sizeBytes || asset.estimatedBytes) || 0), 0);
    $('#mofiraDownloadEstimate').textContent = assets.length
      ? `${assets.length} aset · ${estimated ? formatBytes(estimated) : 'ukuran belum tersedia dari katalog'}`
      : 'Belum ada foto berlisensi yang dipetakan ke tingkat terpilih.';
    $('#mofiraDownloadSelected').textContent = selected.length ? selected.join(' · ') : 'Belum memilih level';
    $('#mofiraDownloadButton').disabled = !assets.length || downloadState.status === 'running' || !selected.length;
    $('#mofiraPauseButton').disabled = downloadState.status !== 'running';
    $('#mofiraResumeButton').disabled = downloadState.status !== 'paused';
    $('#mofiraCancelButton').disabled = !['running','paused'].includes(downloadState.status);
    const pct = downloadState.total ? Math.round(downloadState.done / downloadState.total * 100) : 0;
    $('#mofiraDownloadProgress').style.width = `${pct}%`;
    $('#mofiraDownloadStatus').textContent = downloadState.status === 'running' ? `Mengunduh ${downloadState.done}/${downloadState.total} · ${pct}%`
      : downloadState.status === 'paused' ? `Dijeda · ${downloadState.done}/${downloadState.total}`
      : downloadState.status === 'complete' ? `Selesai · ${downloadState.done} gambar tersimpan`
      : downloadState.status === 'cancelled' ? `Dibatalkan · ${downloadState.done} gambar tersimpan`
      : downloadState.status === 'error' ? 'Ada aset yang gagal diunduh; periksa sumber dan CORS.' : 'Download opsional · Lazy loading tetap aktif.';
  }
  async function refreshImagePackageUi() {
    renderDownloadManager();
    const size = $('#mofiraAssetStorageSize'); if (!size) return;
    try {
      const rows = await idbAll(STORE_IMAGES);
      const total = rows.reduce((sum, row) => sum + (Number(row.bytes) || row.blob?.size || 0), 0);
      size.textContent = `${formatBytes(total)} · ${rows.length} gambar tersimpan`;
      const estimate = await navigator.storage?.estimate?.();
      const capacity = $('#mofiraAssetStorageTrack');
      if (capacity) capacity.style.width = estimate?.quota ? `${Math.min(100, total / estimate.quota * 100)}%` : '0%';
      const quota = estimate?.quota ? ` · kuota origin ${formatBytes(estimate.quota)}` : '';
      $('#mofiraAssetStorageNote').textContent = `Cache gambar sementara${quota}. Katalog dan foto tetap memerlukan internet; cache ini hanya mempercepat pemuatan ulang.`;
    } catch (_) { size.textContent = 'Penyimpanan gambar belum dapat dibaca.'; }
  }
  async function waitForResume() {
    while (downloadPaused && !downloadCancelled) await new Promise(resolve => { downloadResume = resolve; });
  }
  async function startPackageDownload() {
    const root = $('#mofiraDownloadManager');
    const levels = $$q('[data-image-level]:checked', root).map(input => input.value);
    const assets = collectPackageAssets(levels);
    if (!assets.length) { showToast('Belum ada aset gambar berlisensi untuk level yang dipilih.'); return; }
    downloadCancelled = false; downloadPaused = false; downloadState = { status: 'running', done: 0, total: assets.length, levelNames: levels };
    downloadController = new AbortController(); renderDownloadManager();
    try {
      for (const asset of assets) {
        if (downloadCancelled) break;
        await waitForResume();
        if (downloadCancelled) break;
        const key = cacheKeyForAsset(asset);
        const existing = await idbGet(STORE_IMAGES, key).catch(() => null);
        if (!existing) {
          const response = await fetch(asset.url, { mode: 'cors', credentials: 'omit', signal: downloadController.signal });
          if (!response.ok) throw new Error(`HTTP ${response.status} pada ${asset.url}`);
          const blob = await response.blob();
          if (!blob.type.startsWith('image/')) throw new Error(`Aset bukan gambar: ${asset.url}`);
          const stored = await cacheImageAsset(asset, blob);
          if (!stored) throw new Error(`Gagal menyimpan gambar ke IndexedDB: ${asset.url}`);
        }
        downloadState.done++; renderDownloadManager();
      }
      downloadState.status = downloadCancelled ? 'cancelled' : 'complete';
    } catch (error) {
      downloadState.status = downloadCancelled ? 'cancelled' : 'error';
      if (!downloadCancelled) console.warn('Mofira paket gambar:', error);
    } finally {
      downloadController = null; downloadPaused = false; downloadCancelled = false;
      renderDownloadManager(); refreshImagePackageUi();
      if (downloadState.status === 'complete') showToast('Paket gambar selesai disimpan.');
    }
  }
  function pausePackageDownload() { if (downloadState.status !== 'running') return; downloadPaused = true; downloadState.status = 'paused'; renderDownloadManager(); }
  function resumePackageDownload() { if (!downloadPaused) return; downloadPaused = false; downloadState.status = 'running'; const resolve = downloadResume; downloadResume = null; resolve?.(); renderDownloadManager(); }
  function cancelPackageDownload() { if (!['running','paused'].includes(downloadState.status)) return; downloadCancelled = true; downloadPaused = false; downloadController?.abort(); const resolve = downloadResume; downloadResume = null; resolve?.(); downloadState.status = 'cancelled'; renderDownloadManager(); }
  async function clearImageCache(level = null) {
    const rows = await idbAll(STORE_IMAGES);
    const targets = rows.filter(row => !level || row.level === level);
    for (const row of targets) { await idbDelete(STORE_IMAGES, row.key); const url = objectUrls.get(row.key); if (url) { URL.revokeObjectURL(url); objectUrls.delete(row.key); } }
    refreshImagePackageUi();
    showToast(level ? `${level}: cache gambar dihapus.` : 'Cache gambar lokal dihapus.');
  }

  function applyOnlineSettingsCopy() {
    $('#mofiraDownloadManager')?.remove();
    $('#mofiraImportImages')?.remove();
    $('#mofiraImagesFile')?.remove();
    $('#moriiPhotoQueueDashboard')?.remove();
  }

  // Settings: preserve original controls and add a vertical, functional personalization hub.
  function addSettingsEnhancements() {
    const grid = $('.settings-grid'); if (!grid || $('#mofiraAdvancedSettings')) return;
    const panel = document.createElement('div'); panel.id = 'mofiraAdvancedSettings';
    panel.innerHTML = `
      <section class="settings-group mofira-settings-section"><div class="settings-group-title"><span class="settings-group-icon">Aa</span><span><b>Preferensi tampilan</b><small>Atur kenyamanan membaca dan ruang layar</small></span></div><div class="settings-group-body">
        <label class="mofira-setting-control"><span><b>Ukuran teks</b><small>Menyesuaikan teks utama aplikasi</small></span><select id="mofiraTextScale"><option value="0.92">Lebih kecil</option><option value="1">Normal</option><option value="1.08">Besar</option><option value="1.16">Sangat besar</option></select></label>
        <label class="mofira-setting-control"><span><b>Kepadatan tampilan</b><small>Jarak antarbagian dalam aplikasi</small></span><select id="mofiraDensity"><option value="comfortable">Nyaman</option><option value="compact">Ringkas</option></select></label>
        <div class="setting-note">Tema aktif: Subtle Forest · matte dark dengan transisi gradasi yang lembut.</div>
      </div></section>
      <section class="settings-group mofira-settings-section"><div class="settings-group-title"><span class="settings-group-icon">学</span><span><b>Preferensi belajar</b><small>Pengaturan kosakata dan pembacaan</small></span></div><div class="settings-group-body">
        <div class="setting-row"><span class="setting-copy"><b>Furigana di detail Kosakata</b><small>Tampilkan bacaan Kanji pada entri Kosakata</small></span><button class="switch" data-setting="vocabFurigana" role="switch" aria-checked="false" aria-label="Furigana Kosakata"><span></span></button></div>
        <div class="setting-row"><span class="setting-copy"><b>Furigana Dokkai</b><small>Preferensi terakhir diterapkan saat membuka bacaan</small></span><button class="switch" data-setting="dokkaiFurigana" role="switch" aria-checked="false" aria-label="Furigana Dokkai"><span></span></button></div>
        <div class="setting-row"><span class="setting-copy"><b>Terjemahan Dokkai</b><small>Tampilkan terjemahan di bawah paragraf Jepang</small></span><button class="switch" data-setting="dokkaiTranslation" role="switch" aria-checked="false" aria-label="Terjemahan Dokkai"><span></span></button></div>
        <label class="mofira-setting-control"><span><b>Ukuran teks Dokkai</b><small>Ukuran bacaan pada halaman membaca</small></span><select id="mofiraDokkaiText"><option value="0.95">Kecil</option><option value="1">Normal</option><option value="1.08">Besar</option><option value="1.16">Sangat besar</option></select></label>
        <label class="mofira-setting-control"><span><b>Jarak baris Dokkai</b><small>Jarak antarbaris teks Jepang</small></span><select id="mofiraDokkaiLine"><option value="1.8">Rapat</option><option value="2.05">Nyaman</option><option value="2.3">Lega</option></select></label>
      </div></section>
      <section class="settings-group mofira-settings-section"><div class="settings-group-title"><span class="settings-group-icon">♪</span><span><b>Audio & interaksi</b><small>Atur intensitas umpan balik</small></span></div><div class="settings-group-body">
        <label class="mofira-setting-control"><span><b>Volume ambient</b><small id="mofiraAmbientValue">100%</small></span><input id="mofiraAmbientVolume" type="range" min="0" max="100" step="5" value="100"></label>
        <label class="mofira-setting-control"><span><b>Volume efek suara</b><small id="mofiraSoundEffectsValue">100%</small></span><input id="mofiraSoundEffectsVolume" type="range" min="0" max="100" step="5" value="100"></label>
        <div class="setting-row"><span class="setting-copy"><b>Haptic feedback</b><small>Getaran ringan pada perangkat yang mendukung</small></span><button class="switch is-on" data-setting="hapticsEnabled" role="switch" aria-checked="true" aria-label="Haptic feedback"><span></span></button></div>
        <div class="setting-row"><span class="setting-copy"><b>Konfirmasi tindakan penting</b><small>Minta konfirmasi sebelum reset data</small></span><button class="switch is-on" data-setting="confirmDestructive" role="switch" aria-checked="true" aria-label="Konfirmasi tindakan penting"><span></span></button></div>
      </div></section>
      <section class="settings-group mofira-settings-section"><div class="settings-group-title"><span class="settings-group-icon">⌁</span><span><b>Database & pemeriksaan materi</b><small>Katalog JLPT online, impor tambahan dan audit Furigana</small></span></div><div class="settings-group-body">
        <p class="mofira-muted-note" id="mofiraLegacyReconciliationSummary">Kosakata lama Lesson 1–45: 658 dari 1.343 pasangan cocok persis dengan OpenJLPT dan dipetakan ke levelnya; 685 tetap antrean manual. Entri lama yang cocok menjadi kandidat arti pada entri JLPT yang sama, bukan duplikasi.</p>
        <div class="mofira-import-actions"><button type="button" id="mofiraImportJLPT">Impor katalog tambahan (.json)</button><button type="button" id="mofiraExportLegacyQueue" class="mofira-outline-button">Ekspor antrean Lesson 1–45 (.csv)</button><button type="button" id="mofiraImportFurigana">Impor koreksi Furigana (.json)</button></div>
        <input type="file" id="mofiraJLPTFile" accept="application/json,.json" hidden><input type="file" id="mofiraFuriganaFile" accept="application/json,.json" hidden>
        <div class="mofira-audit-panel"><div class="mofira-audit-copy"><b>Audit otomatis Furigana Dokkai</b><small>Memeriksa semua bacaan yang ada di aplikasi dan menandai Kanji yang belum terbungkus Furigana.</small></div><button type="button" id="mofiraRunFuriganaAudit">Jalankan audit</button><p id="mofiraFuriganaAuditResult">Belum dijalankan pada sesi ini.</p></div>
      </div></section>
      <section class="settings-group mofira-settings-section"><div class="settings-group-title"><span class="settings-group-icon">©</span><span><b>Lisensi & sumber aset</b><small>Transparansi referensi pembelajaran</small></span></div><div class="settings-group-body">
        <p class="mofira-muted-note">Setiap dataset dan materi pihak ketiga memiliki sumber, atribusi, serta ketentuan lisensi yang perlu dipertahankan.</p>
        <button type="button" id="mofiraShowLicenses" class="mofira-outline-button" aria-expanded="false" aria-controls="mofiraLicenseList">Lihat daftar lisensi & sumber</button>
        <div id="mofiraLicenseList" class="mofira-license-list" hidden></div>
        <p class="mofira-muted-note">Bacaan Onyomi/Kunyomi kini disertakan secara lokal dari KANJIDIC2/EDRDG (CC BY-SA 4.0), sehingga tidak bergantung pada API eksternal untuk karakter yang tercakup. Bentuk tertulis alternatif dicocokkan per ID entri dan bacaan dari JMdict/EDRDG. Draf arti Indonesia tetap ditandai hingga diverifikasi.</p>
      </div></section>
    `;
    grid.append(panel);
    $$q('[data-setting]', panel).forEach(button => button.addEventListener('click', event => {
      event.stopPropagation();
      const key = button.dataset.setting; state.settings[key] = !state.settings[key];
      if (key === 'dokkaiFurigana') state.progress.dokkai.furigana = !!state.settings[key];
      if (key === 'dokkaiTranslation') state.progress.dokkai.translation = !!state.settings[key];
      applySettings(); persist();
      if (dokkaiView === 'reader' && (key === 'dokkaiFurigana' || key === 'dokkaiTranslation')) renderDokkaiReader();
      if (key === 'vocabFurigana' && activeDeckType === 'vocabulary') { renderDictionary(); if (activeDictionaryItem?.deck === 'vocabulary') renderJapaneseFurigana($('#sheetExample'), activeDictionaryItem.example || '', activeDictionaryItem.exampleFurigana || '', state.settings.vocabFurigana !== false); }
      if (key === 'hapticsEnabled' && navigator.vibrate && state.settings[key]) navigator.vibrate(8);
      if (key === 'ambientMusic') { if (state.settings[key]) startAmbientMusic(false); else stopAmbientMusic(); }
    }));
    $$q('[data-clear-cache-level]', panel).forEach(button => button.addEventListener('click', () => clearImageCache(button.dataset.clearCacheLevel)));
    $('#mofiraTextScale').value = String(state.settings.textScale || 1);
    $('#mofiraDensity').value = state.settings.uiDensity || 'comfortable';
    $('#mofiraDokkaiText').value = String(state.settings.dokkaiTextScale || 1);
    $('#mofiraDokkaiLine').value = String(state.settings.dokkaiLineHeight || 2.05);
    $('#mofiraAmbientVolume').value = String(state.settings.ambientVolume ?? 100);
    $('#mofiraAmbientValue').textContent = `${$('#mofiraAmbientVolume').value}%`;
    $('#mofiraSoundEffectsVolume').value = String(state.settings.soundEffectsVolume ?? 100);
    $('#mofiraSoundEffectsValue').textContent = `${$('#mofiraSoundEffectsVolume').value}%`;
    const storeSetting = (key, value) => { state.settings[key] = value; applySettings(); persist(); };
    $('#mofiraTextScale').addEventListener('change', e => { storeSetting('textScale', Number(e.target.value)); showToast('Ukuran teks diperbarui.'); });
    $('#mofiraDensity').addEventListener('change', e => { storeSetting('uiDensity', e.target.value); showToast('Kepadatan tampilan diperbarui.'); });
    $('#mofiraDokkaiText').addEventListener('change', e => { storeSetting('dokkaiTextScale', Number(e.target.value)); applyDokkaiTypography(); });
    $('#mofiraDokkaiLine').addEventListener('change', e => { storeSetting('dokkaiLineHeight', Number(e.target.value)); applyDokkaiTypography(); });
    $('#mofiraAmbientVolume').addEventListener('input', e => {
      setAmbientVolume(Number(e.target.value));
      $('#mofiraAmbientValue').textContent = `${e.target.value}%`;
      persist();
    });
    $('#mofiraSoundEffectsVolume').addEventListener('input', e => {
      setSoundEffectsVolume(Number(e.target.value));
      $('#mofiraSoundEffectsValue').textContent = `${e.target.value}%`;
      persist();
    });
    $('#mofiraImportJLPT').addEventListener('click', () => $('#mofiraJLPTFile').click());
    $('#mofiraImportFurigana').addEventListener('click', () => $('#mofiraFuriganaFile').click());
    $('#mofiraExportLegacyQueue').addEventListener('click', async () => {
      try {
        const map = await legacyCandidateMap();
        const entries = [...map.values()];
        const exact = entries.filter(entry => entry.reconciliation?.status === 'exact-openjlpt-match').length;
        const pending = entries.filter(entry => entry.reconciliation?.status !== 'exact-openjlpt-match');
        const summary = $('#mofiraLegacyReconciliationSummary');
        if (summary) summary.textContent = `Rekonsiliasi aktual: ${exact.toLocaleString('id-ID')} cocok persis dengan katalog JLPT; ${pending.length.toLocaleString('id-ID')} pasangan tidak cocok persis dan perlu pemeriksaan manual.`;
        const cell = value => `"${String(value ?? '').replace(/"/g, '""')}"`;
        const rows = [['Kosakata','Bacaan','Kandidat arti Indonesia','Lesson sumber','Status pencocokan','Alasan/metode'], ...pending.map(entry => [entry.word,entry.reading,(entry.meaningIndonesianCandidates||[]).join(' | '),(entry.legacyProvenance?.sourceLessons||[]).join(', '),entry.reconciliation?.status||'manual-review-no-exact-match',entry.reconciliation?.method||'Exact NFC headword + reading'])];
        const csv = '\uFEFF' + rows.map(row => row.map(cell).join(',')).join('\r\n');
        const blob = new Blob([csv], {type:'text/csv;charset=utf-8'});
        const url = URL.createObjectURL(blob); const anchor = document.createElement('a'); anchor.href = url; anchor.download = 'morii-legacy-manual-review.csv'; anchor.click(); URL.revokeObjectURL(url);
        showToast(`Antrean manual diekspor: ${pending.length.toLocaleString('id-ID')} pasangan.`);
      } catch (error) { showToast(error?.message || 'Antrean kosakata lama gagal diekspor.'); }
    });
    $('#mofiraJLPTFile').addEventListener('change', async event => {
      const file = event.target.files?.[0]; if (!file) return;
      try { const parsed = JSON.parse(await file.text()); const entries = Array.isArray(parsed) ? parsed : (Array.isArray(parsed.entries) ? parsed.entries : parsed.accepted); const result = await registerVocabularyEntries(entries); showToast(`Katalog masuk: ${result.added} baru, ${result.updated} diperbarui.`); }
      catch (error) { showToast(`Impor gagal: ${error.message}`); } finally { event.target.value = ''; }
    });
    $('#mofiraFuriganaFile').addEventListener('change', async event => {
      const file = event.target.files?.[0]; if (!file) return;
      try { const count = await importMoriiFuriganaOverrides(file); showToast(`${count} koreksi Furigana dimuat.`); }
      catch (error) { showToast(`Impor Furigana gagal: ${error.message}`); } finally { event.target.value = ''; }
    });
    $('#mofiraRunFuriganaAudit').addEventListener('click', () => {
      const result = auditDokkaiFurigana();
      $('#mofiraFuriganaAuditResult').textContent = `${result.readingCount} bacaan · ${result.paragraphCount} paragraf · ${result.unmatchedKanjiOccurrences} karakter Kanji belum terbungkus Furigana (${result.uniqueLocations} lokasi unik). Unduh/ekspor daftar audit untuk koreksi editorial.`;
      showToast('Audit Furigana selesai.');
      const report = new Blob([JSON.stringify(result, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(report); const a = document.createElement('a'); a.href = url; a.download = 'mofira-dokkai-furigana-audit.json'; a.click(); URL.revokeObjectURL(url);
    });
    $('#mofiraShowLicenses').addEventListener('click', () => setLicensePanelOpen($('#mofiraLicenseList').hidden));
    $('#mofiraLicenseList').addEventListener('click', event => {
      if (event.target.closest('#mofiraCloseLicenses')) setLicensePanelOpen(false);
    });
  }
  function applyDokkaiTypography() {
    const article = $('#dokkaiArticle'); if (!article) return;
    article.style.setProperty('--dokkai-text-scale', String(state.settings.dokkaiTextScale || 1));
    article.style.setProperty('--dokkai-line-height', String(state.settings.dokkaiLineHeight || 2.05));
  }
  function setLicensePanelOpen(open) {
    const panel = $('#mofiraLicenseList');
    const button = $('#mofiraShowLicenses');
    if (!panel || !button) return;
    if (open) {
      renderLicenseList();
      panel.hidden = false;
      button.textContent = 'Tutup daftar lisensi & sumber';
      button.setAttribute('aria-expanded', 'true');
    } else {
      panel.hidden = true;
      panel.innerHTML = '';
      button.textContent = 'Lihat daftar lisensi & sumber';
      button.setAttribute('aria-expanded', 'false');
    }
  }
  function renderLicenseList() {
    const panel = $('#mofiraLicenseList'); if (!panel) return;
    const dataSources = [
      { name: 'Bebop JLPT Word List', purpose: 'Referensi kandidat pengelompokan kosakata N5–N1 (bukan daftar resmi JLPT).', license: 'CC BY-SA 4.0', url: 'https://bebopjapanese.com/jlpt-word-list', licenseUrl: 'https://creativecommons.org/licenses/by-sa/4.0/', note: 'Klasifikasi level merupakan kompilasi komunitas dan perlu dibaca sebagai referensi.' },
      { name: 'OpenJLPT v0.3.0', purpose: 'Katalog online 7.808 kosakata N5–N1, ejaan, bacaan, POS, JMdict ID dan contoh Jepang.', license: 'CC BY-SA 4.0', url: 'https://github.com/evanclan/OpenJLPT/tree/v0.3.0', licenseUrl: 'https://creativecommons.org/licenses/by-sa/4.0/', note: 'Level komunitas/tidak resmi. Gloss Inggris hanya referensi internal; tidak ditampilkan sebagai arti Indonesia. Atribusi dan ShareAlike wajib dipertahankan.' },
      { name: 'Jitendex JP-ID', purpose: 'Draf arti Indonesia, rincian makna, kelas kata, catatan pemakaian, dan contoh terjemahan untuk pasangan yang cocok.', license: 'CC BY-SA 4.0', url: 'https://github.com/philiaspaceai/jitendex-jp-id', licenseUrl: 'https://creativecommons.org/licenses/by-sa/4.0/', note: 'Semua hasil pemadanan tetap berstatus draf dan membutuhkan pemeriksaan manusia. Draf dekat bukan padanan otomatis; pertahankan atribusi dan ShareAlike.' },
      { name: 'JMdict / EDRDG', purpose: 'Referensi bentuk tertulis alternatif yang dicocokkan dengan ID entri dan bacaan.', license: 'CC BY-SA 4.0', url: 'https://www.edrdg.org/jmdict/j_jmdict.html', licenseUrl: 'https://www.edrdg.org/edrdg/licence.html', note: 'Pemetaan bentuk Kanji bersifat spesifik per entri dan bacaan; bukan pengganti ejaan sumber secara membabi buta. Hak cipta data milik EDRDG.' },
      { name: 'KANJIDIC2 / EDRDG', purpose: 'Basis data lokal 12.792 karakter untuk bacaan Onyomi, Kunyomi, tingkat, dan jumlah goresan.', license: 'CC BY-SA 4.0', url: 'https://www.edrdg.org/wiki/index.php/KANJIDIC_Project', licenseUrl: 'https://www.edrdg.org/edrdg/licence.html', note: 'Disertakan secara lokal agar bacaan utama tetap tersedia tanpa API dan dapat dipakai saat offline. Atribusi EDRDG dan ShareAlike wajib dipertahankan.' },
      { name: 'Draf arti Morii', purpose: 'Kandidat arti Indonesia dari catatan kosakata lama dan batch editorial; bukan terjemahan yang telah disetujui.', license: 'Data editorial internal', url: '', licenseUrl: '', note: 'Setiap draf ditandai perlu verifikasi. Draf tidak otomatis menjadi materi Flashcard atau definisi final.' },
      { name: 'Tatoeba', purpose: 'Sumber contoh kalimat Jepang yang dipakai per-entri bila dicantumkan.', license: 'CC BY 2.0 FR', url: 'https://tatoeba.org', licenseUrl: 'https://creativecommons.org/licenses/by/2.0/fr/', note: 'Atribusi kontributor/sentence ID wajib mengikuti metadata kalimat.' }
    ];
    const all = [];
    Object.values(kanjiImageCatalog).forEach(images => images.forEach(image => all.push(image)));
    const unique = [...new Map(all.map(asset => [catalogAssetId(asset), asset])).values()];
    const sourceMarkup = dataSources.map(source => `<article class="mofira-license-source"><b>${escapeHTML(source.name)}</b><span>${escapeHTML(source.purpose)}</span><p><strong>${escapeHTML(source.license)}</strong></p><div>${source.url ? `<a href="${escapeHTML(source.url)}" target="_blank" rel="noopener noreferrer">Situs / repositori ↗</a>` : ''} ${source.licenseUrl ? `<a href="${escapeHTML(source.licenseUrl)}" target="_blank" rel="noopener noreferrer">Lisensi ↗</a>` : ''}</div><small>${escapeHTML(source.note)}</small></article>`).join('');
    const assetMarkup = unique.map(asset => `<article><b>${escapeHTML(asset.word || asset.kanji || 'Aset gambar')}</b><span>${escapeHTML(asset.provider || asset.sourceName || 'Penyedia tidak dicantumkan')}</span><small>${escapeHTML(asset.creator || 'Kreator tidak dicantumkan')}</small><p>${escapeHTML(asset.license || 'Lisensi tidak dicantumkan')}</p><div>${asset.sourceUrl ? `<a href="${escapeHTML(validAssetUrl(asset.sourceUrl))}" target="_blank" rel="noopener noreferrer">Sumber asli ↗</a>` : ''} ${asset.licenseUrl ? `<a href="${escapeHTML(validAssetUrl(asset.licenseUrl))}" target="_blank" rel="noopener noreferrer">Teks lisensi ↗</a>` : ''}</div><small>${escapeHTML(asset.attribution || (asset.attributionRequired ? 'Atribusi diwajibkan' : 'Periksa ketentuan lisensi'))}</small></article>`).join('');
    panel.hidden = false;
    panel.innerHTML = `<div class="mofira-license-panel-head"><div><b>Daftar lisensi & sumber</b><small>Informasi sumber data dan aset yang benar-benar digunakan.</small></div><button type="button" id="mofiraCloseLicenses" aria-label="Tutup daftar lisensi">Tutup ✕</button></div><section><h3>Sumber data pembelajaran</h3><p>Setiap dataset memiliki atribusi dan ketentuan tersendiri. Untuk materi turunan berlisensi CC BY-SA, pertahankan kredit dan bagikan turunan sesuai lisensi yang sama.</p>${sourceMarkup}</section><section><h3>Sumber data dan materi yang digunakan (${unique.length})</h3>${unique.length ? assetMarkup : '<p>Sumber dataset dan materi pembelajaran dijelaskan pada bagian di atas. Ilustrasi sampul Dokkai tetap menjadi bagian visual bacaan.</p>'}</section>`;
  }
  function applyTextAndDensitySettings() {
    const scale = Math.min(1.2, Math.max(.85, Number(state.settings.textScale) || 1));
    document.documentElement.style.setProperty('--mofira-text-scale', String(scale));
    document.body.classList.toggle('mofira-density-compact', state.settings.uiDensity === 'compact');
    applyDokkaiTypography();
  }

  window.setScrollMode = function(page) {
    // Settings is intentionally a naturally scrolling, single-column page in v2.
    const locked = page === 'flashcard' || page === 'quiz';
    mainContent.classList.toggle('is-locked', locked);
    document.body.classList.toggle('page-is-locked', locked);
    if (page === 'settings') { mainContent.style.overflowY = 'auto'; mainContent.style.height = ''; mainContent.style.flexBasis = ''; }
    else { mainContent.style.overflowY = ''; mainContent.style.height = ''; mainContent.style.flexBasis = ''; }
    mainContent.scrollTop = 0;
  };
  window.renderNavigationForMode = function() {
    original.renderNavigationForMode();
    const isDokkai = state.settings.focusMode === 'dokkai';
    const vocabularyMode = state.settings.focusMode === 'vocabulary';
    const flashNav = $('#navFlashcard');
    const quizNav = $('#navQuiz');
    const dokkaiNav = $('#navDokkai');
    if (flashNav) flashNav.hidden = isDokkai;
    if (quizNav) quizNav.hidden = vocabularyMode || isDokkai;
    if (dokkaiNav) dokkaiNav.hidden = !isDokkai;
    syncVocabularyPageIdentity(vocabularyMode);
    const bottomNav = $('.bottom-nav');
    if (bottomNav) {
      const visibleCount = [...bottomNav.querySelectorAll('.nav-item')].filter(item => !item.hidden).length;
      bottomNav.style.setProperty('--morii-nav-count', String(Math.max(1, visibleCount)));
      bottomNav.dataset.visibleItems = String(visibleCount);
    }
    bottomNav?.classList.toggle('is-dokkai-mode', isDokkai);
    bottomNav?.classList.toggle('is-vocabulary-mode', vocabularyMode);
    const flashQuick = $('.quick-flash');
    const quizQuick = $('.quick-quiz');
    const dokkaiQuick = $('#homeQuickDokkai');
    if (flashQuick) flashQuick.hidden = isDokkai;
    if (quizQuick) quizQuick.hidden = vocabularyMode || isDokkai;
    if (dokkaiQuick) dokkaiQuick.hidden = !isDokkai;
    $('#homeQuickGrid')?.classList.toggle('is-dokkai-mode', isDokkai);
    $('#homeQuickGrid')?.classList.toggle('is-vocabulary-mode', vocabularyMode);
    // Vocabulary quiz was deliberately removed; Kanji is the only mode with a standalone quiz.
    $$q('[data-nav="quiz"]').forEach(button => {
      if (button.closest('#homeQuickGrid') || button.closest('#page-session-summary') || button.closest('#page-fukushu')) button.hidden = vocabularyMode || isDokkai;
    });
    const note = $('.settings-group .setting-note');
    if (note && note.textContent.includes('Mode Kanji/Kosakata')) note.textContent = 'Kuis hanya tersedia untuk Kanji. Kamus mengikuti mode: Kosakata pada mode Kosakata; Kanji pada mode Kanji dan Dokkai.';
  };
  window.navigate = function(page) {
    if (page === 'quiz' && state.settings.focusMode === 'vocabulary') { showToast('Kuis Kosakata tidak tersedia. Gunakan Kartu Belajar dan Kamus untuk Kosakata.'); return; }
    return original.navigate(page);
  };
  window.setFocusMode = function(type) {
    const result = original.setFocusMode(type);
    renderNavigationForMode();
    // The reduced bottom padding is scoped to the visible Dokkai detail page only.
    if (type !== 'dokkai') document.querySelector('.main-content')?.classList.remove('is-dokkai-detail');
    if (type === 'dokkai') {
      // Dokkai's dictionary context is always Kanji, even when the last Flashcard deck was Vocabulary.
      activeDictionaryLesson = 'all';
      syncLessonSelect('#dictionaryLesson', 'kanji', 'all');
      renderDictionary();
    } else if (type === 'vocabulary') {
      syncLessonSelect('#flashLesson', 'vocabulary', 'all'); syncLessonSelect('#dictionaryLesson', 'vocabulary', 'all');
      renderFlashcard(); renderDictionary();
      requestVocabularyCatalog('all').catch(error => { updateOnlineCatalogStatus(); showToast(error.message || 'Katalog JLPT gagal dimuat. Periksa koneksi internet.'); });
    }
    return result;
  };
  window.applySettings = function() {
    original.applySettings();
    applyTextAndDensitySettings();
    $$q('[data-setting]').forEach(button => {
      const enabled = !!state.settings[button.dataset.setting];
      button.classList.toggle('is-on', enabled);
      button.setAttribute('aria-checked', String(enabled));
    });
    const vol = $('#mofiraAmbientVolume'); if (vol) { vol.value = String(state.settings.ambientVolume ?? 100); $('#mofiraAmbientValue').textContent = `${vol.value}%`; }
    const effectsVol = $('#mofiraSoundEffectsVolume'); if (effectsVol) { effectsVol.value = String(state.settings.soundEffectsVolume ?? 100); $('#mofiraSoundEffectsValue').textContent = `${effectsVol.value}%`; }
  };

  // The app's old switch handler remains attached; this second handler persists new preferences and applies them.
  document.addEventListener('click', event => {
    const button = event.target.closest('[data-setting]'); if (!button) return;
    const key = button.dataset.setting;
    queueMicrotask(() => {
      if (key === 'dokkaiFurigana' || key === 'dokkaiTranslation') {
        const enabled = !!state.settings[key];
        if (key === 'dokkaiFurigana') state.progress.dokkai.furigana = enabled;
        if (key === 'dokkaiTranslation') state.progress.dokkai.translation = enabled;
        persist();
        if (dokkaiView === 'reader') { renderDokkaiReader(); }
      }
      applyTextAndDensitySettings(); persist();
    });
  });

  function ensureHomeEnhancements() {
    const hero = $('.hero-card'); if (!hero || $('#mofiraHomeJlpt')) return;
    const panel = document.createElement('section'); panel.id = 'mofiraHomeJlpt'; panel.className = 'mofira-home-jlpt';
    panel.innerHTML = `<div class="mofira-home-jlpt-head"><div><p class="eyebrow">JLPT VOCABULARY</p><h2>Perjalanan Kosakata</h2></div><span>語彙</span></div><div id="mofiraHomeJlptRows"></div><button id="mofiraHomeFukushu" type="button">Buka Fukushu →</button>`;
    hero.after(panel);
    $('#mofiraHomeFukushu').addEventListener('click', () => navigate('fukushu'));
  }
  function refreshHomeJlpt() {
    const root = $('#mofiraHomeJlptRows'); if (!root) return;
    root.replaceChildren();
    JLPT_LEVELS.forEach(level => {
      const levelCards = vocabularyCards.filter(item => String(item.jlptLevel || '').toUpperCase() === level);
      const catalogItems = dictionary.filter(item => item.deck === 'vocabulary' && item.onlineSource === 'OpenJLPT' && String(item.jlptLevel || '').toUpperCase() === level);
      const learnedIds = new Set(state.progress.learnedCards || []);
      const known = levelCards.filter(item => learnedIds.has(item.id)).length;
      const row = document.createElement('div'); row.className = 'mofira-home-level'; row.dataset.level = level;
      const left = document.createElement('b'); left.textContent = level;
      const expected = window.MoriiOnlineData?.OPENJLPT_COUNTS?.[level] || 0;
      const info = document.createElement('span'); info.textContent = catalogItems.length
        ? `${known} dikuasai · ${catalogItems.length.toLocaleString('id-ID')}/${expected.toLocaleString('id-ID')} kosakata tersedia`
        : `Katalog belum dimuat · ${expected.toLocaleString('id-ID')} kosakata`;
      const track = document.createElement('span'); track.className = 'mofira-home-track'; const fill = document.createElement('i'); fill.style.width = `${expected ? Math.min(100, known/expected*100) : 0}%`; track.append(fill);
      row.append(left, info, track); root.append(row);
    });
    updateOnlineCatalogStatus();
  }
  function ensureSettingsGroupNotes() {
    const root = $('#page-settings'); if (!root) return;
    const noteByTitle = new Map([
      ['Tampilan', 'Atur gerakan sesuai kenyamanan. Tema Subtle Forest mempertahankan warna matte yang tenang.'],
      ['Rutinitas belajar', 'Target membantu membagi waktu dan materi; progres belajar tetap tersimpan di perangkat.'],
      ['Pengalaman', 'Efek suara dan ambient bersifat opsional. Kamu dapat mengubahnya kapan saja.'],
      ['Data perangkat', 'Progres dan preferensi tersimpan lokal. Buat cadangan sebelum pindah perangkat atau reset.'],
      ['Preferensi tampilan', 'Bahasa, ukuran teks, dan kepadatan diterapkan ke seluruh antarmuka Morii.'],
      ['Preferensi belajar', 'Pilihan Furigana dan tipografi mengubah cara materi ditampilkan, bukan isi sumbernya.'],
      ['Audio & interaksi', 'Volume, getaran, dan konfirmasi dapat disesuaikan tanpa mengubah progres belajar.'],
      ['Database & pemeriksaan materi', 'Katalog JLPT tersedia sebagai materi teks. Status draf dan hasil review ditampilkan secara terpisah.'],
      ['Lisensi & sumber data', 'Atribusi dan lisensi setiap dataset pihak ketiga tetap dicantumkan.']
    ]);
    root.querySelectorAll('.settings-group').forEach(group => {
      const body = group.querySelector('.settings-group-body'); if (!body) return;
      const title = group.querySelector('.settings-group-title b')?.textContent?.trim() || '';
      let note = body.querySelector(':scope > .setting-note');
      if (!note) {
        const existing = body.querySelector(':scope > .mofira-muted-note, :scope > .muted-note');
        note = existing || document.createElement('div');
        note.classList.add('setting-note');
        if (!existing) {
          const mark = document.createElement('span'); mark.className = 'setting-note-mark'; mark.setAttribute('aria-hidden', 'true'); mark.textContent = 'ⓘ';
          const text = document.createElement('span'); text.textContent = noteByTitle.get(title) || `Pengaturan ${title || 'ini'} berlaku pada pengalaman belajar di perangkat ini.`;
          note.append(mark, text);
        }
      }
      const currentText = note.textContent.replace(/\s+/gu, ' ').trim();
      if (note.children.length === 0) {
        const mark = document.createElement('span'); mark.className = 'setting-note-mark'; mark.setAttribute('aria-hidden', 'true'); mark.textContent = 'ⓘ';
        const text = document.createElement('span'); text.textContent = noteByTitle.get(title) || currentText || `Pengaturan ${title || 'ini'} berlaku pada pengalaman belajar di perangkat ini.`;
        note.replaceChildren(mark, text);
      } else if (noteByTitle.has(title)) {
        const text = note.querySelector('span:last-child') || note;
        if (text !== note) text.textContent = noteByTitle.get(title);
      }
      body.append(note);
    });
  }

  function onReady() {
    ensureHomeEnhancements(); ensureDokkaiDetailView(); ensureDictionaryImage(); ensureDictionaryNavigation(); ensureDictionaryReviewTools(); ensureDictionaryReviewFilter(); ensureOnlineStatusFeedback(); addSettingsEnhancements(); applyOnlineSettingsCopy(); ensureSettingsGroupNotes();
    // Clean v2 preview uses a new storage namespace: old progress is not imported.
    state.settings = {
      ...state.settings,
      textScale: Number(state.settings.textScale) || 1,
      uiDensity: state.settings.uiDensity || 'comfortable',
      vocabFurigana: state.settings.vocabFurigana !== false,
      dokkaiFurigana: state.settings.dokkaiFurigana === undefined ? !!state.progress.dokkai.furigana : !!state.settings.dokkaiFurigana,
      dokkaiTranslation: state.settings.dokkaiTranslation === undefined ? !!state.progress.dokkai.translation : !!state.settings.dokkaiTranslation,
      dokkaiTextScale: Number(state.settings.dokkaiTextScale) || 1,
      dokkaiLineHeight: Number(state.settings.dokkaiLineHeight) || 2.05,
      ambientVolume: Number.isFinite(Number(state.settings.ambientVolume)) ? Number(state.settings.ambientVolume) : 100,
      soundEffectsVolume: Number.isFinite(Number(state.settings.soundEffectsVolume)) ? Number(state.settings.soundEffectsVolume) : 100,
      hapticsEnabled: state.settings.hapticsEnabled !== false,
      confirmDestructive: state.settings.confirmDestructive !== false,
    };
    delete state.settings.language;
    try {
      if (appStorage.getItem('morii-text-foreign-fields-cleanup-v1') !== 'done') {
        cleanStoredVocabularyCollections();
        appStorage.setItem('morii-text-foreign-fields-cleanup-v1', 'done');
      }
    } catch (_) { cleanStoredVocabularyCollections(); }
    state.progress.dokkai.furigana = state.settings.dokkaiFurigana;
    state.progress.dokkai.translation = state.settings.dokkaiTranslation;
    // Legacy records are intentionally not carried into the v2 launch namespace.
    if (typeof activeDeckType !== 'undefined' && activeDeckType === 'vocabulary') {
      syncLessonSelect('#flashLesson', 'vocabulary', activeLesson || 'all');
      syncLessonSelect('#dictionaryLesson', 'vocabulary', activeDictionaryLesson || 'all');
    }
    applySettings(); applyTextAndDensitySettings(); renderNavigationForMode();
    ensureHomeEnhancements(); refreshHomeJlpt();
    const changeBadge = $('.activity-change'); if (changeBadge) changeBadge.textContent = '7 HARI';
    renderDokkaiList(); restoreImportedCatalog().then(async () => {
      refreshHomeJlpt(); updateOnlineCatalogStatus();
      if (state.settings.focusMode === 'vocabulary' && activeDeckType === 'vocabulary') await requestVocabularyCatalog('all').catch(error => showToast(error.message));
      });
    $('#flashLesson')?.addEventListener('change', event => {
      if (activeDeckType !== 'vocabulary') return;
      activeLesson = event.target.value; currentCard = 0; state.progress.lessonFilter = activeLesson; persist(); renderFlashcard();
      requestVocabularyCatalog(activeLesson || 'all').catch(error => showToast(error.message));
    }, true);
    $('#dictionaryLesson')?.addEventListener('change', event => {
      const isDokkaiMode = state.settings.focusMode === 'dokkai';
      if (activeDeckType !== 'vocabulary' && !isDokkaiMode) return;
      activeDictionaryLesson = event.target.value;
      state.progress.dictionaryLesson = activeDictionaryLesson;
      renderDictionary(); persist();
      if (!isDokkaiMode) requestVocabularyCatalog(activeDictionaryLesson || 'all').catch(error => showToast(error.message));
    }, true);
    // Ensure the image placeholder is restored when a catalog item is empty or a source fails.
    persist();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', onReady, { once: true }); else onReady();
})();
