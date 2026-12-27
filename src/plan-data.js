export const DEFAULT_PLAN_FILE = 'reading_plan.json';

/** Csak egyszerű .json fájlnév megengedett. */
export const isValidPlanFile = (name) => /^[a-zA-Z0-9][a-zA-Z0-9_-]*\.json$/.test(name ?? '');

/** Számozott (1, 2, 3...) vagy dátum alapú (MM-DD) a terv? Az első kulcs dönt. */
export function isNumbered(plan) {
  const [first] = plan.keys();
  return first !== undefined && /^\d+$/.test(first);
}

/** JSON szöveg -> [[nap, adat], ...]. */
export function planEntries(text) {
  const data = JSON.parse(text);
  if (!data || typeof data !== 'object' || Array.isArray(data)) throw new Error('A terv nem JSON objektum');
  const entries = Object.entries(data);
  // A JSON.parse előre veszi a számkulcsokat; dátum alapú tervnél a dátumoknak kell elöl lenniük.
  const first = /^\s*\{\s*"([^"]*)"/.exec(text)?.[1] ?? '';
  if (/^\d+$/.test(first)) return entries;
  const isNum = ([key]) => /^\d+$/.test(key);
  return [...entries.filter((e) => !isNum(e)), ...entries.filter(isNum)];
}

const SECTION_TYPES = {
  ot: { name: 'Ószövetség', icon: 'bi-bookmark', order: 1 },
  nt: { name: 'Újszövetség', icon: 'bi-bookmark-fill', order: 2 },
  ps: { name: 'Zsoltár', icon: 'bi-music-note', order: 3 },
  pr: { name: 'Példabeszédek', icon: 'bi-lightbulb', order: 4 },
};

/** Egy nap adatait egységes szakasz-listává alakítja. */
export function readingSections(day) {
  if (day.sections) return day.sections;
  const known = Object.entries(SECTION_TYPES)
    .filter(([id]) => day[id])
    .map(([id, meta]) => ({ id, reference: day[id], ...meta }));
  const custom = Object.entries(day)
    .filter(([id, value]) => !SECTION_TYPES[id] && id !== 'epoch' && value)
    .map(([id, reference], i) => ({ id, name: id, icon: 'bi-book', reference, order: 10 + i }));
  return [...known, ...custom];
}
