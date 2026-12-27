// PostgreSQL (Supabase) lekérdezések Hyperdrive-on keresztül.
// A Worker nem hoz létre és nem módosít táblákat, a meglévő sémát használja.
import pg from 'pg';

const asString = (v) => v;
const TYPES = {
  getTypeParser(oid, format) {
    if (oid === 1082 || oid === 1114) return asString; // DATE, TIMESTAMP: marad szöveg
    if (oid === 20) return Number; // COUNT(*)
    return pg.types.getTypeParser(oid, format);
  },
};

export class Database {
  #connection = null;
  #closing = false;

  constructor(connectionString) {
    this.connectionString = connectionString;
  }

  #connect() {
    this.#connection ??= (async () => {
      const client = new pg.Client({ connectionString: this.connectionString, types: TYPES });
      client.on('error', (e) => {
        if (!this.#closing) console.error('Adatbázis kapcsolat hiba:', e.message);
      });
      await client.connect();
      return client;
    })();
    return this.#connection;
  }

  async close() {
    this.#closing = true;
    const client = await this.#connection?.catch(() => null);
    await client?.end().catch(() => {});
  }

  async #query(sql, params = []) {
    return (await this.#connect()).query(sql, params);
  }
  async #rows(sql, params) {
    return (await this.#query(sql, params)).rows;
  }
  async #row(sql, params) {
    return (await this.#rows(sql, params))[0] ?? null;
  }
  async #changed(sql, params) {
    return (await this.#query(sql, params)).rowCount > 0;
  }
  async #transaction(fn) {
    await this.#query('BEGIN');
    try {
      const result = await fn();
      await this.#query('COMMIT');
      return result;
    } catch (e) {
      await this.#query('ROLLBACK');
      throw e;
    }
  }

  // --- Olvasási tervek ---

  getPlanHashes() {
    return this.#rows('SELECT id, password_hash FROM reading_plans');
  }
  getPlan(id) {
    return this.#row('SELECT * FROM reading_plans WHERE id = $1', [id]);
  }
  getPlansWithUserCount() {
    return this.#rows(`
      SELECT p.id, p.name, p.plan_file, p.description, p.created_at,
             (SELECT COUNT(*) FROM users u WHERE u.plan_id = p.id) AS user_count
      FROM reading_plans p ORDER BY p.name`);
  }
  async countPlans() {
    return (await this.#row('SELECT COUNT(*) AS cnt FROM reading_plans')).cnt;
  }
  createPlan({ name, passwordHash, planFile, description, startDate }) {
    return this.#query(
      `INSERT INTO reading_plans (name, password_hash, plan_file, description, start_date)
       VALUES ($1, $2, $3, $4, $5)`, [name, passwordHash, planFile, description, startDate]);
  }
  /** Csak a megadott (nem null) mezőket módosítja. */
  updatePlan(id, { name = null, description = null, passwordHash = null, startDate = null }) {
    return this.#query(
      `UPDATE reading_plans SET name = COALESCE($2, name), description = COALESCE($3, description),
         password_hash = COALESCE($4, password_hash), start_date = COALESCE($5::date, start_date)
       WHERE id = $1`, [id, name, description, passwordHash, startDate]);
  }
  deletePlan(id) {
    return this.#transaction(async () => {
      // A users sorokra hivatkozó reakciókat és válaszokat előbb törölni kell
      for (const table of ['reactions', 'comment_replies']) {
        await this.#query(`DELETE FROM ${table} WHERE user_id IN (SELECT id FROM users WHERE plan_id = $1)`, [id]);
      }
      for (const table of ['reading_log', 'highlights', 'comments', 'users']) {
        await this.#query(`DELETE FROM ${table} WHERE plan_id = $1`, [id]);
      }
      await this.#query('DELETE FROM reading_plans WHERE id = $1', [id]);
    });
  }

  // --- Felhasználók ---

  async getOrCreateUser(name, planId) {
    const find = () => this.#row('SELECT * FROM users WHERE name = $1 AND plan_id = $2', [name, planId]);
    const user = await find();
    if (user) return user;
    await this.#query(
      'INSERT INTO users (name, plan_id) VALUES ($1, $2) ON CONFLICT (name, plan_id) DO NOTHING', [name, planId]);
    return find();
  }
  getUsersWithStats(planId) {
    const count = (table) =>
      `(SELECT COUNT(*) FROM ${table} t WHERE t.user_id = u.id AND t.plan_id = u.plan_id)`;
    return this.#rows(`
      SELECT u.*, ${count('comments')} AS comments, ${count('highlights')} AS highlights,
             ${count('reading_log')} AS days_read
      FROM users u WHERE u.plan_id = $1 ORDER BY u.name`, [planId]);
  }
  async deleteUser(userId, planId) {
    if (!(await this.#row('SELECT id FROM users WHERE id = $1 AND plan_id = $2', [userId, planId]))) return false;
    await this.#transaction(async () => {
      for (const table of ['reactions', 'comment_replies']) {
        await this.#query(`DELETE FROM ${table} WHERE user_id = $1`, [userId]);
      }
      for (const table of ['reading_log', 'highlights', 'comments']) {
        await this.#query(`DELETE FROM ${table} WHERE user_id = $1 AND plan_id = $2`, [userId, planId]);
      }
      await this.#query('DELETE FROM users WHERE id = $1 AND plan_id = $2', [userId, planId]);
    });
    return true;
  }

  // --- Kommentek és kiemelések ---

  async addComment({ userId, planId, date, content, verseRef, type }) {
    return (await this.#row(
      `INSERT INTO comments (user_id, plan_id, date, verse_ref, content, comment_type)
       VALUES ($1, $2, $3, $4, $5, $6) RETURNING id`, [userId, planId, date, verseRef, content, type])).id;
  }
  async addHighlight({ userId, planId, date, verseRef, text, color }) {
    return (await this.#row(
      `INSERT INTO highlights (user_id, plan_id, date, verse_ref, text, color)
       VALUES ($1, $2, $3, $4, $5, $6) RETURNING id`, [userId, planId, date, verseRef, text, color])).id;
  }
  updateComment(id, userId, content) {
    return this.#changed('UPDATE comments SET content = $1 WHERE id = $2 AND user_id = $3', [content, id, userId]);
  }

  /** table: 'comments' | 'highlights'. Mások privát bejegyzései nem látszanak. */
  #forDate(table, date, planId, userId) {
    return this.#rows(`
      SELECT t.*, u.name AS user_name FROM ${table} t JOIN users u ON t.user_id = u.id
      WHERE t.date = $1 AND t.plan_id = $2 AND (t.is_private IS NOT TRUE OR t.user_id = $3)
      ORDER BY t.created_at DESC`, [date, planId, userId]);
  }
  #forUser(table, userId, planId) {
    return this.#rows(
      `SELECT * FROM ${table} WHERE user_id = $1 AND plan_id = $2 ORDER BY created_at DESC`, [userId, planId]);
  }
  #setPrivate(table, id, userId, isPrivate) {
    return this.#changed(
      `UPDATE ${table} SET is_private = $1 WHERE id = $2 AND user_id = $3`, [isPrivate, id, userId]);
  }
  #deleteOwn(table, id, userId) {
    return this.#changed(`DELETE FROM ${table} WHERE id = $1 AND user_id = $2`, [id, userId]);
  }

  async getCommentsForDate(date, planId, userId) {
    const comments = await this.#forDate('comments', date, planId, userId);
    await this.#attachReactions('comment', comments, userId);
    const ids = comments.map((c) => c.id);
    const replies = ids.length === 0 ? [] : await this.#rows(`
      SELECT r.*, u.name AS user_name FROM comment_replies r JOIN users u ON r.user_id = u.id
      WHERE r.parent_comment_id = ANY($1) ORDER BY r.created_at ASC`, [ids]);
    for (const c of comments) c.replies = replies.filter((r) => r.parent_comment_id === c.id);
    return comments;
  }
  async getHighlightsForDate(date, planId, userId) {
    const highlights = await this.#forDate('highlights', date, planId, userId);
    await this.#attachReactions('highlight', highlights, userId);
    return highlights;
  }
  async #attachReactions(type, items, userId) {
    const reactions = items.length === 0 ? [] : await this.#rows(
      'SELECT target_id, user_id FROM reactions WHERE target_type = $1 AND target_id = ANY($2)',
      [type, items.map((i) => i.id)]);
    for (const item of items) {
      const own = reactions.filter((r) => r.target_id === item.id);
      item.reaction_count = own.length;
      item.user_reacted = own.some((r) => r.user_id === userId);
    }
  }

  getUserHighlights(userId, planId) {
    return this.#forUser('highlights', userId, planId);
  }

  /** Saját jegyzetek és kiemelések együtt, legújabb elöl. */
  getUserNotes(userId, planId) {
    const reactions = (type, alias) =>
      `(SELECT COUNT(*) FROM reactions r WHERE r.target_type = '${type}' AND r.target_id = ${alias}.id)`;
    return this.#rows(`
      SELECT 'comment' AS type, c.id, c.date, c.verse_ref, c.content AS text, NULL AS color,
             c.is_private, c.created_at, ${reactions('comment', 'c')} AS reaction_count,
             (SELECT COUNT(*) FROM comment_replies p WHERE p.parent_comment_id = c.id) AS reply_count
      FROM comments c WHERE c.user_id = $1 AND c.plan_id = $2
      UNION ALL
      SELECT 'highlight', h.id, h.date, h.verse_ref, h.text, h.color,
             h.is_private, h.created_at, ${reactions('highlight', 'h')}, 0
      FROM highlights h WHERE h.user_id = $1 AND h.plan_id = $2
      ORDER BY created_at DESC`, [userId, planId]);
  }

  deleteComment(id, userId) {
    return this.#deleteOwn('comments', id, userId);
  }
  deleteHighlight(id, userId) {
    return this.#deleteOwn('highlights', id, userId);
  }
  setCommentPrivate(id, userId, isPrivate) {
    return this.#setPrivate('comments', id, userId, isPrivate);
  }
  setHighlightPrivate(id, userId, isPrivate) {
    return this.#setPrivate('highlights', id, userId, isPrivate);
  }

  // --- Válaszok és reakciók ---

  async addReply(userId, commentId, content) {
    return (await this.#row(
      'INSERT INTO comment_replies (user_id, parent_comment_id, content) VALUES ($1, $2, $3) RETURNING id',
      [userId, commentId, content])).id;
  }
  deleteReply(id, userId) {
    return this.#deleteOwn('comment_replies', id, userId);
  }

  /** Reakció be-/kikapcsolása. */
  async toggleReaction(userId, type, targetId) {
    const removed = await this.#changed(
      'DELETE FROM reactions WHERE user_id = $1 AND target_type = $2 AND target_id = $3', [userId, type, targetId]);
    if (!removed) {
      await this.#query(
        `INSERT INTO reactions (user_id, target_type, target_id, reaction_type) VALUES ($1, $2, $3, 'heart')
         ON CONFLICT (user_id, target_type, target_id) DO NOTHING`, [userId, type, targetId]);
    }
    const { cnt } = await this.#row(
      'SELECT COUNT(*) AS cnt FROM reactions WHERE target_type = $1 AND target_id = $2', [type, targetId]);
    return { action: removed ? 'removed' : 'added', count: cnt };
  }

  // --- Olvasási napló ---

  markRead(userId, planId, date) {
    return this.#query(
      `INSERT INTO reading_log (user_id, plan_id, date) VALUES ($1, $2, $3)
       ON CONFLICT (user_id, plan_id, date) DO NOTHING`, [userId, planId, date]);
  }
  unmarkRead(userId, planId, date) {
    return this.#query(
      'DELETE FROM reading_log WHERE user_id = $1 AND plan_id = $2 AND date = $3', [userId, planId, date]);
  }
  async getReadDates(userId, planId) {
    const rows = await this.#rows(
      'SELECT date FROM reading_log WHERE user_id = $1 AND plan_id = $2', [userId, planId]);
    return new Set(rows.map((r) => r.date));
  }
  getReadingStats(planId) {
    return this.#rows(`
      SELECT u.name, COUNT(r.id) AS days_read
      FROM users u LEFT JOIN reading_log r ON u.id = r.user_id AND r.plan_id = $1
      WHERE u.plan_id = $1 GROUP BY u.id, u.name ORDER BY days_read DESC`, [planId]);
  }
  getReaders(date, planId) {
    return this.#rows(`
      SELECT u.id, u.name FROM reading_log r JOIN users u ON r.user_id = u.id
      WHERE r.date = $1 AND r.plan_id = $2 ORDER BY r.completed_at DESC`, [date, planId]);
  }
}
