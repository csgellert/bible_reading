// Szentírás API szolgáltatás (szentiras.eu)

export const TRANSLATIONS = {
  SZIT: {
    name: 'Szent István Társulat',
    short: 'SZIT',
    description: 'Katolikus fordítás (2013)',
    default: true
  },
  KNB: {
    name: 'Káldi Neovulgáta',
    short: 'KNB',
    description: 'Katolikus fordítás (1997)',
    default: false
  },
  RUF: {
    name: 'Református Új Fordítás',
    short: 'RUF',
    description: 'Protestáns fordítás (2014)',
    default: false
  },
  KG: {
    name: 'Károli Gáspár',
    short: 'KG',
    description: 'Klasszikus protestáns (1908)',
    default: false
  },
  UF: {
    name: 'Új Fordítás',
    short: 'UF',
    description: 'Protestáns fordítás (1975)',
    default: false
  }
};

// Könyv nevek átalakítása az API formátumra. A sorrend számít: az első egyező előtag nyer.
const BOOKS = {
  // Ószövetség
  '1mózes': '1Móz', '1móz': '1Móz', 'genezis': '1Móz', 'ter': '1Móz',
  '2mózes': '2Móz', '2móz': '2Móz', 'exodus': '2Móz', 'kiv': '2Móz',
  '3mózes': '3Móz', '3móz': '3Móz', 'leviticus': '3Móz', 'lev': '3Móz',
  '4mózes': '4Móz', '4móz': '4Móz', 'numeri': '4Móz', 'szám': '4Móz',
  '5mózes': '5Móz', '5móz': '5Móz', 'deuteronomium': '5Móz', 'mtörv': '5Móz',
  'józsué': 'Józs', 'józs': 'Józs',
  'bírák': 'Bír', 'bír': 'Bír',
  'ruth': 'Ruth', 'rut': 'Ruth',
  '1sámuel': '1Sám', '1sám': '1Sám',
  '2sámuel': '2Sám', '2sám': '2Sám',
  '1királyok': '1Kir', '1kir': '1Kir',
  '2királyok': '2Kir', '2kir': '2Kir',
  '1krónikák': '1Krón', '1krón': '1Krón',
  '2krónikák': '2Krón', '2krón': '2Krón',
  'ezsdrás': 'Ezsd', 'ezsd': 'Ezsd',
  'nehémiás': 'Neh', 'neh': 'Neh',
  'eszter': 'Eszt', 'eszt': 'Eszt',
  'jób': 'Jób',
  'zsoltárok': 'Zsolt', 'zsoltár': 'Zsolt', 'zsolt': 'Zsolt',
  'példabeszédek': 'Péld', 'péld': 'Péld',
  'prédikátor': 'Préd', 'préd': 'Préd',
  'énekek éneke': 'Én', 'én': 'Én',
  'ézsaiás': 'Ézs', 'ézs': 'Ézs', 'izajás': 'Ézs',
  'jeremiás': 'Jer', 'jer': 'Jer',
  'siralmak': 'Siral', 'jsir': 'Siral',
  'ezékiel': 'Ez', 'ez': 'Ez',
  'dániel': 'Dán', 'dán': 'Dán',
  'hóseás': 'Hós', 'hós': 'Hós',
  'jóel': 'Jóel',
  'ámósz': 'Ám', 'ám': 'Ám',
  'abdiás': 'Abd', 'abd': 'Abd',
  'jónás': 'Jón', 'jón': 'Jón',
  'mikeás': 'Mik', 'mik': 'Mik',
  'náhum': 'Náh', 'náh': 'Náh',
  'habakuk': 'Hab', 'hab': 'Hab',
  'zofóniás': 'Zof', 'zof': 'Zof',
  'haggeus': 'Hag', 'hag': 'Hag',
  'zakariás': 'Zak', 'zak': 'Zak',
  'malakiás': 'Mal', 'mal': 'Mal',
  
  // Újszövetség
  'máté': 'Mt', 'mt': 'Mt',
  'márk': 'Mk', 'mk': 'Mk',
  'lukács': 'Lk', 'lk': 'Lk',
  'jános': 'Jn', 'jn': 'Jn',
  'apostolok cselekedetei': 'ApCsel', 'apcsel': 'ApCsel', 'csel': 'ApCsel',
  'róma': 'Róm', 'róm': 'Róm', 'rómaiakhoz': 'Róm',
  '1korinthus': '1Kor', '1kor': '1Kor',
  '2korinthus': '2Kor', '2kor': '2Kor',
  'galata': 'Gal', 'gal': 'Gal',
  'efezus': 'Ef', 'ef': 'Ef',
  'filippi': 'Fil', 'fil': 'Fil',
  'kolossé': 'Kol', 'kol': 'Kol',
  '1thesszalonika': '1Thessz', '1thessz': '1Thessz',
  '2thesszalonika': '2Thessz', '2thessz': '2Thessz',
  '1timóteus': '1Tim', '1tim': '1Tim',
  '2timóteus': '2Tim', '2tim': '2Tim',
  'titusz': 'Tit', 'tit': 'Tit',
  'filemon': 'Filem', 'filem': 'Filem',
  'zsidók': 'Zsid', 'zsid': 'Zsid',
  'jakab': 'Jak', 'jak': 'Jak',
  '1péter': '1Pt', '1pt': '1Pt',
  '2péter': '2Pt', '2pt': '2Pt',
  '1jános': '1Jn', '1jn': '1Jn',
  '2jános': '2Jn', '2jn': '2Jn',
  '3jános': '3Jn', '3jn': '3Jn',
  'júdás': 'Júd', 'júd': 'Júd',
  'jelenések': 'Jel', 'jel': 'Jel',
};

const UPPER = 'A-ZÁÉÍÓÖŐÚÜŰ';
const LOWER = 'a-záéíóöőúüű';
const MAJOR_HEADING = new RegExp(
  `^((?:[IVXLC]+\\.?\\s*)?[${UPPER}][${UPPER}\\s,'\\-]*[${UPPER}])(?=[${UPPER}](?:[${LOWER}]|\\s[${LOWER}]))`);
const SUBTITLE = new RegExp(`^([${UPPER}][^.]{1,80}\\.)(?=[${UPPER}])`);
const REFERENCE = new RegExp(`^(\\d?\\s*[A-Za-z${UPPER}${LOWER}]+)\\s*(.*)$`);
const HEADING_SPAN = /<span class="section-(?:heading|title)">(.*?)<\/span>\s*/;

/**
 * Az API az alcímeket a vers szövegébe olvasztva adja vissza, pl.
 * "I. JÉZUS KRISZTUS SZÜLETÉSE ÉS GYERMEKKORAJézus ősei.Jézus Krisztus, ..."
 * Ezeket külön <span> elemekké alakítjuk.
 */
export function processVerseText(raw) {
  let text = (raw ?? '').replace(/<[^>]+>/g, '');
  let html = '';

  const major = MAJOR_HEADING.exec(text);
  if (major) {
    const heading = major[1].trim();
    if ((heading.match(/\p{L}/gu) ?? []).length >= 3) {
      html += `<span class="section-heading">${heading}</span>`;
      text = text.slice(major[0].length);
    }
  }
  const subtitle = SUBTITLE.exec(text);
  if (subtitle) {
    html += `<span class="section-title">${subtitle[1]}</span>`;
    text = text.slice(subtitle[0].length);
  }
  return html + text;
}

/** Pl. "1Mózes 1-3" -> "1Móz1-3" */
export function normalizeReference(reference) {
  const ref = (reference ?? '').trim();
  const match = REFERENCE.exec(ref);
  if (match) {
    const name = match[1].trim().toLowerCase().replace(/(\d)\s+/g, '$1');
    const book = Object.entries(BOOKS).find(([key]) => name.startsWith(key));
    if (book) return book[1] + match[2].trim();
  }
  return ref.replaceAll(' ', '');
}

/** Versek lekérése. Hiba esetén { error }, egyébként { verses, fullReference }. */
export async function fetchVerses(env, reference, translation) {
  const ref = normalizeReference(reference);
  if (!ref) return { error: 'Érvénytelen hivatkozás' };

  const path = `${encodeURI(ref).replace(/[?#]/g, encodeURIComponent)}/${encodeURIComponent(translation)}`;
  let data;
  try {
    const res = await fetch(`${env.BIBLE_API_URL || 'https://szentiras.hu/api'}/idezet/${path}`, {
      headers: env.BIBLE_API_KEY ? { 'X-API-Key': env.BIBLE_API_KEY } : {},
      signal: AbortSignal.timeout(10000),
    });
    if (!res.ok) {
      await res.body?.cancel();
      return { error: `Hálózati hiba: HTTP ${res.status}` };
    }
    data = await res.json();
  } catch (e) {
    console.error('Biblia API hiba:', e);
    return { error: e.name === 'TimeoutError' ? 'API időtúllépés' : 'Hálózati hiba' };
  }

  const verses = (data.valasz?.versek ?? []).map((v) => ({
    text: processVerseText(v.szoveg),
    reference: v.hely?.szep ?? '',
  }));
  if (verses.length === 0) return { error: 'Nem található vers' };
  return { verses, fullReference: verses.find((v) => v.reference)?.reference ?? reference };
}

/** A verseket megjeleníthető HTML-lé alakítja. */
export function formatVerses(verses) {
  const chapterOf = (ref) => /(\d+),/.exec(ref)?.[1] ?? '';
  const chapters = new Set(verses.map((v) => chapterOf(v.reference)).filter(Boolean));
  const html = [];
  let current = null;

  for (const { text: raw, reference: ref } of verses) {
    const chapter = chapterOf(ref);
    if (chapter && chapter !== current) {
      // Fejezetszámot csak több fejezetes olvasmánynál írunk ki
      if (chapters.size > 1) {
        if (current !== null) html.push('<span class="chapter-break"></span>');
        html.push(`<span class="chapter-number">${chapter}</span>`);
      }
      current = chapter;
    }

    // A címek a vers elé, külön elemként kerülnek
    let text = raw;
    for (let m; (m = HEADING_SPAN.exec(text)); ) {
      html.push(m[0]);
      text = text.slice(0, m.index) + text.slice(m.index + m[0].length);
    }
    text = text.trim();

    const num = /,(\d+)$/.exec(ref)?.[1];
    html.push(num
      ? `<span class="verse" data-verse="${num}" data-ref="${ref}"><sup class="verse-num">${num}</sup>${text}</span> `
      : `<span class="verse" data-ref="${ref}">${text}</span> `);
  }
  return html.join('');
}
