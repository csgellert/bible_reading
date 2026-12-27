import { TRANSLATIONS, fetchVerses, formatVerses } from '../bible-api.js';
import {
  addDays, dayNumber, daysInMonth, formatFull, formatMonthDay, makeDate, monthTitle, parseDate, today,
} from '../dates.js';
import { DEFAULT_PLAN_FILE, readingSections } from '../plan-data.js';
import { flash } from '../session.js';
import { render } from '../views.js';

const defaultTranslation = (c) => c.env.BIBLE_TRANSLATION || 'SZIT';

function planStart(c, plan) {
  const year = today().slice(0, 4);
  return parseDate(plan?.start_date) ?? parseDate(c.env.PLAN_START_DATE) ?? `${year}-01-01`;
}

/** YYYY-MM-DD vagy (régi hivatkozásoknál) MM-DD. Érvénytelen dátumnál a mai nap. */
function targetDate(value, start) {
  if (value?.length === 10) return parseDate(value) ?? today();
  const m = /^(\d{1,2})-(\d{1,2})$/.exec(value ?? '');
  return (m && makeDate(+start.slice(0, 4), +m[1], +m[2])) ?? today();
}

export function bibleRoutes(app) {
  const requireLogin = async (c, next) => {
    const session = c.get('session');
    if (!session.authenticated) return c.redirect('/login');
    c.set('userId', session.user_id);
    c.set('planId', session.plan_id);
    await next();
  };
  const page = (path, handler) => app.get(path, requireLogin, handler);
  const api = (method, path, handler) => app.on(method, `/api${path}`, requireLogin, handler);

  app.get('/adatvedelem', (c) => render(c, 'privacy.html'));

  page('/', async (c) => {
    const [db, userId, planId] = [c.get('db'), c.get('userId'), c.get('planId')];
    const plan = await db.getPlan(planId);
    const [summary, readDates, stats] = await Promise.all([
      c.get('backend').planSummary(plan?.plan_file ?? DEFAULT_PLAN_FILE),
      db.getReadDates(userId, planId),
      db.getReadingStats(planId),
    ]);
    return render(c, 'home.html', { plan, total_days: summary.days.length, days_read: readDates.size, stats });
  });

  const daily = async (c) => {
    const [db, userId, planId] = [c.get('db'), c.get('userId'), c.get('planId')];
    const plan = await db.getPlan(planId);
    const start = planStart(c, plan);
    const date = targetDate(c.req.param('date'), start);
    const number = dayNumber(date, start);

    const [day, comments, highlights, readers] = await Promise.all([
      c.get('backend').planDay(plan?.plan_file ?? DEFAULT_PLAN_FILE, String(number), date.slice(5)),
      db.getCommentsForDate(date, planId, userId),
      db.getHighlightsForDate(date, planId, userId),
      db.getReaders(date, planId),
    ]);

    let outOfRange = false;
    if (day.numbered && number < 1) {
      outOfRange = true;
      flash(c, 'Ez a dátum a terv kezdete előtt van.', 'warning');
    } else if (day.numbered && number > day.maxDay) {
      outOfRange = true;
      flash(c, 'Ez a dátum a terv végén túl van.', 'warning');
    }
    const readings = outOfRange ? {} : day.readings;

    let title = formatMonthDay(date);
    if (outOfRange) title = formatFull(date);
    else if (day.numbered) title = `${number}. nap (${formatFull(date)})`;

    const year = +date.slice(0, 4);
    return render(c, 'daily.html', {
      date_str: date,
      date_display: title,
      readings: readingSections(readings),
      epoch: readings.epoch,
      comments,
      highlights,
      is_read: readers.some((r) => r.id === userId),
      readers,
      prev_date: addDays(date, -1),
      next_date: addDays(date, 1),
      today: today(),
      current_year: year,
      years: [-2, -1, 0, 1, 2].map((d) => year + d),
      current_month: date.slice(5, 7),
      current_day: date.slice(8, 10),
      days: Array.from({ length: 31 }, (_, i) => String(i + 1).padStart(2, '0')),
    });
  };
  page('/daily', daily);
  page('/daily/:date', daily);

  page('/calendar', async (c) => {
    const [db, userId, planId] = [c.get('db'), c.get('userId'), c.get('planId')];
    const plan = await db.getPlan(planId);
    const [summary, readDates, stats] = await Promise.all([
      c.get('backend').planSummary(plan?.plan_file ?? DEFAULT_PLAN_FILE),
      db.getReadDates(userId, planId),
      db.getReadingStats(planId),
    ]);
    const start = planStart(c, plan);
    const now = today();
    const days = new Set(summary.days);
    const total = days.size;

    const month = (year, m, length, name) => ({
      name,
      days: Array.from({ length }, (_, i) => {
        const date = makeDate(year, m, i + 1);
        const number = dayNumber(date, start);
        const hasReading = summary.numbered
          ? number >= 1 && number <= total && days.has(String(number))
          : days.has(date.slice(5));
        return {
          day: i + 1,
          day_number: summary.numbered && hasReading ? number : null,
          date_str: date,
          has_reading: hasReading,
          is_read: readDates.has(date),
          is_today: date === now,
        };
      }),
    });

    const months = [];
    let [year, m] = start.split('-').map(Number);
    if (summary.numbered) {
      // A kezdő dátumtól a terv utolsó napjáig
      const end = addDays(start, total - 1);
      while (makeDate(year, m, 1) <= end) {
        months.push(month(year, m, daysInMonth(year, m), `${year}. ${monthTitle(m)}`));
        if (++m > 12) [year, m] = [year + 1, 1];
      }
    } else {
      for (m = 1; m <= 12; m++) months.push(month(year, m, m === 2 ? 28 : daysInMonth(year, m), monthTitle(m)));
    }
    return render(c, 'calendar.html', { months, stats, total_read: readDates.size });
  });

  page('/my-notes', async (c) => {
    const view = c.req.query('view') ?? 'all';
    const all = await c.get('db').getUserNotes(c.get('userId'), c.get('planId'));
    const comments = all.filter((n) => n.type === 'comment');
    const highlights = all.filter((n) => n.type === 'highlight');
    return render(c, 'my_notes.html', {
      notes: { comments, highlights }[view] ?? all,
      view_type: view,
      total_comments: comments.length,
      total_highlights: highlights.length,
      username: c.get('session').username,
    });
  });

  page('/export/highlights.pdf', async (c) => {
    const [db, planId, session] = [c.get('db'), c.get('planId'), c.get('session')];
    const plan = await db.getPlan(planId);
    const highlights = await db.getUserHighlights(c.get('userId'), planId);
    // Külön példány, hogy a PDF készítés ne tartsa fel a többi kérést
    const pdf = await c.env.BACKEND.getByName('pdf').highlightsPdf({
      highlights: highlights.map(({ date, verse_ref, text }) => ({ date, verse_ref, text })),
      username: session.username ?? 'Felhasználó',
      planName: session.plan_name || 'Bibliaolvasási Terv',
      startDate: planStart(c, plan),
      today: today(),
    });
    return c.body(pdf, 200, {
      'Content-Type': 'application/pdf',
      'Content-Disposition': 'attachment; filename="kiemeleseim.pdf"',
    });
  });

  // --- API: Biblia szöveg ---

  api('GET', '/verses/:reference{.+}', async (c) => {
    const reference = c.req.param('reference');
    const translation = c.req.query('translation') ?? defaultTranslation(c);
    const { error, verses, fullReference } = await fetchVerses(c.env, reference, translation);
    if (error) {
      return c.json({
        success: false,
        error,
        html: `<p class="text-muted"><i class="bi bi-info-circle"></i> ${error}</p>`,
        reference,
      });
    }
    return c.json({
      success: true,
      html: formatVerses(verses),
      verses,
      full_reference: fullReference,
      source: 'szentiras.eu',
      translation,
    });
  });
  api('GET', '/bible-source', (c) =>
    c.json({ source: 'api', translation: defaultTranslation(c), api_url: c.env.BIBLE_API_URL }));
  api('GET', '/translations', (c) => c.json({ translations: TRANSLATIONS, default: defaultTranslation(c) }));

  // --- API: kommentek, kiemelések, reakciók ---

  const body = async (c) => {
    const data = await c.req.json().catch(() => null);
    return data && typeof data === 'object' ? data : {};
  };
  const text = (value) => String(value ?? '').trim();
  const id = (c) => Number(c.req.param('id'));
  const ID = '/:id{[0-9]+}';

  api('POST', '/comment', async (c) => {
    const data = await body(c);
    const content = text(data.content);
    if (!content) return c.json({ error: 'Üres komment' }, 400);
    const newId = await c.get('db').addComment({
      userId: c.get('userId'), planId: c.get('planId'), date: data.date, content,
      verseRef: data.verse_ref ?? '', type: data.type ?? 'comment',
    });
    return c.json({ success: true, id: newId, username: c.get('session').username });
  });
  api('PUT', `/comment${ID}`, async (c) => {
    const content = text((await body(c)).content);
    if (!content) return c.json({ error: 'Üres komment' }, 400);
    return c.json({ success: await c.get('db').updateComment(id(c), c.get('userId'), content) });
  });
  api('DELETE', `/comment${ID}`, async (c) =>
    c.json({ success: await c.get('db').deleteComment(id(c), c.get('userId')) }));

  api('POST', '/highlight', async (c) => {
    const data = await body(c);
    const content = text(data.text);
    if (!content) return c.json({ error: 'Üres kiemelés' }, 400);
    const newId = await c.get('db').addHighlight({
      userId: c.get('userId'), planId: c.get('planId'), date: data.date, text: content,
      verseRef: data.verse_ref ?? '', color: data.color ?? 'yellow',
    });
    return c.json({ success: true, id: newId, username: c.get('session').username });
  });
  api('DELETE', `/highlight${ID}`, async (c) =>
    c.json({ success: await c.get('db').deleteHighlight(id(c), c.get('userId')) }));

  const privacy = (method) => async (c) => {
    const isPrivate = Boolean((await body(c)).is_private);
    const updated = await c.get('db')[method](id(c), c.get('userId'), isPrivate);
    return updated
      ? c.json({ success: true, is_private: isPrivate })
      : c.json({ success: false, error: 'Nem sikerült módosítani' }, 400);
  };
  api('PUT', `/comment${ID}/privacy`, privacy('setCommentPrivate'));
  api('PUT', `/highlight${ID}/privacy`, privacy('setHighlightPrivate'));

  api('POST', '/reaction', async (c) => {
    const { target_type: type, target_id: target } = await body(c);
    if (!type || !target) return c.json({ success: false, error: 'Hiányzó paraméterek' }, 400);
    if (type !== 'comment' && type !== 'highlight') {
      return c.json({ success: false, error: 'Érvénytelen target_type' }, 400);
    }
    return c.json({ success: true, ...(await c.get('db').toggleReaction(c.get('userId'), type, target)) });
  });

  api('POST', `/comment${ID}/reply`, async (c) => {
    const content = text((await body(c)).content);
    if (!content) return c.json({ success: false, error: 'A válasz nem lehet üres' }, 400);
    const newId = await c.get('db').addReply(c.get('userId'), id(c), content);
    return c.json({ success: true, id: newId, user_name: c.get('session').username, content });
  });
  api('DELETE', `/reply${ID}`, async (c) =>
    (await c.get('db').deleteReply(id(c), c.get('userId')))
      ? c.json({ success: true })
      : c.json({ success: false, error: 'Nem sikerült törölni' }, 400));

  api('POST', '/mark-read', async (c) => {
    const { date, is_read: isRead = true } = await body(c);
    const [db, userId, planId] = [c.get('db'), c.get('userId'), c.get('planId')];
    await (isRead ? db.markRead(userId, planId, date) : db.unmarkRead(userId, planId, date));
    return c.json({ success: true });
  });
}
