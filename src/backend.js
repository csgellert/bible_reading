// Durable Object két feladatra:
//  1. Az olvasási terv JSON fájlok tárolása (korábban a data/ mappa / GCS kötet).
//  2. CPU-igényes műveletek: az ingyenes csomagban egy sima Worker kérés 10 ms CPU-t kap,
//     egy Durable Object 30 mp-et. A scrypt és a PDF készítés ezért itt fut.
import { DurableObject } from 'cloudflare:workers';
import readingPlan from '../data/reading_plan.json';
import readingPlanNumbered from '../data/reading_plan_numbered.json';
import { checkPassword, hashPassword } from './password.js';
import { generateHighlightsPdf } from './pdf.js';
import { DEFAULT_PLAN_FILE, isNumbered, planEntries } from './plan-data.js';

export class Backend extends DurableObject {
  #cache = new Map();

  constructor(ctx, env) {
    super(ctx, env);
    this.sql = ctx.storage.sql;
    // A napokat [[nap, adat], ...] listaként tároljuk, mert egy JS objektum átrendezné a számkulcsokat.
    this.sql.exec('CREATE TABLE IF NOT EXISTS plan_files (name TEXT PRIMARY KEY, entries TEXT NOT NULL)');
    const seeds = { [DEFAULT_PLAN_FILE]: readingPlan, 'reading_plan_numbered.json': readingPlanNumbered };
    for (const [name, data] of Object.entries(seeds)) {
      this.sql.exec('INSERT OR IGNORE INTO plan_files VALUES (?, ?)', name, JSON.stringify(Object.entries(data)));
    }
  }

  #load(name) {
    if (!this.#cache.has(name)) {
      const [row] = this.sql.exec('SELECT entries FROM plan_files WHERE name = ?', name).toArray();
      if (!row) return null;
      this.#cache.set(name, new Map(JSON.parse(row.entries)));
    }
    return this.#cache.get(name);
  }

  #save(name, plan) {
    this.sql.exec('INSERT OR REPLACE INTO plan_files VALUES (?, ?)', name, JSON.stringify([...plan]));
    this.#cache.set(name, plan);
  }

  // --- Olvasási tervek ---

  listPlanFiles() {
    return this.sql.exec('SELECT name FROM plan_files ORDER BY name').toArray().map((r) => r.name);
  }

  /** A terv áttekintése; hiányzó fájlnál az alapértelmezett terv. */
  planSummary(name) {
    const plan = this.#load(name) ?? this.#load(DEFAULT_PLAN_FILE);
    return { numbered: isNumbered(plan), days: [...plan.keys()] };
  }

  /** Egy nap olvasmányai: számozott tervnél numberKey, dátum alapúnál dateKey szerint. */
  planDay(name, numberKey, dateKey) {
    const plan = this.#load(name) ?? this.#load(DEFAULT_PLAN_FILE);
    const numbered = isNumbered(plan);
    const maxDay = numbered ? Math.max(...[...plan.keys()].map(Number).filter(Number.isFinite)) : null;
    return { numbered, maxDay, readings: plan.get(numbered ? numberKey : dateKey) ?? {} };
  }

  planEntries(name) {
    return [...(this.#load(name) ?? [])];
  }

  /** Nap mentése. Üres adat törli a napot. onlyNew esetén a meglévő napot nem írja felül. */
  savePlanDay(name, day, data, { onlyNew = false } = {}) {
    const plan = new Map(this.#load(name) ?? []);
    if (onlyNew && plan.has(day)) return false;
    if (data) plan.set(day, data);
    else if (!plan.delete(day)) return false;
    this.#save(name, plan);
    return true;
  }

  importPlanFile(name, text) {
    const plan = new Map(planEntries(text));
    this.#save(name, plan);
    return plan.size;
  }

  // --- CPU-igényes műveletek ---

  findPlanByPassword(plans, password) {
    return plans.find((p) => checkPassword(p.password_hash, password))?.id ?? null;
  }

  hashPassword(password) {
    return hashPassword(password);
  }

  async highlightsPdf(data) {
    const font = async (file) => {
      const res = await this.env.ASSETS.fetch(`https://assets.local/static/fonts/${file}`);
      if (!res.ok) throw new Error(`Hiányzó betűtípus: ${file}`);
      return res.arrayBuffer();
    };
    const [regular, bold, italic] = await Promise.all(
      ['DejaVuSans.ttf', 'DejaVuSans-Bold.ttf', 'DejaVuSans-Oblique.ttf'].map(font));
    return generateHighlightsPdf(data, { regular, bold, italic });
  }
}
