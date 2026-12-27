import { createHash, timingSafeEqual } from 'node:crypto';
import { parseDate, today } from '../dates.js';
import { DEFAULT_PLAN_FILE, isValidPlanFile } from '../plan-data.js';
import { flash } from '../session.js';
import { render } from '../views.js';

const sameSecret = (a, b) => {
  const digest = (s) => createHash('sha256').update(s).digest();
  return timingSafeEqual(digest(a), digest(b));
};

/** Űrlap mezők, szóközök nélkül. */
async function readForm(c, ...names) {
  const form = await c.req.parseBody();
  return Object.fromEntries(names.map((n) => [n, typeof form[n] === 'string' ? form[n].trim() : '']));
}

const READING_FIELDS = ['ot', 'nt', 'ps', 'pr'];
/** A kitöltött olvasmány mezők, vagy null ha mind üres. */
function readingData(form) {
  const filled = READING_FIELDS.filter((f) => form[f]).map((f) => [f, form[f]]);
  return filled.length ? Object.fromEntries(filled) : null;
}

export function adminRoutes(app) {
  const requireAdmin = async (c, next) => {
    if (!c.get('session').is_admin) {
      flash(c, 'Admin jogosultság szükséges!', 'error');
      return c.redirect('/admin/login');
    }
    await next();
  };
  /** A :planId tervet betölti, és c.get('plan')-ként adja tovább. */
  const loadPlan = async (c, next) => {
    const plan = await c.get('db').getPlan(Number(c.req.param('planId')));
    if (!plan) {
      flash(c, 'Terv nem található!', 'error');
      return c.redirect('/admin/plans');
    }
    c.set('plan', plan);
    await next();
  };
  const PLAN = '/admin/plans/:planId{[0-9]+}';

  app.get('/admin/login', (c) => render(c, 'admin/login.html'));
  app.post('/admin/login', async (c) => {
    const { password } = await c.req.parseBody();
    const expected = c.env.ADMIN_PASSWORD;
    if (expected && typeof password === 'string' && sameSecret(password, expected)) {
      c.get('session').is_admin = true;
      flash(c, 'Sikeres admin bejelentkezés!', 'success');
      return c.redirect('/admin/plans');
    }
    flash(c, 'Hibás admin jelszó!', 'error');
    return render(c, 'admin/login.html');
  });
  app.get('/admin/logout', (c) => {
    delete c.get('session').is_admin;
    flash(c, 'Admin kijelentkezés sikeres!', 'success');
    return c.redirect('/login');
  });

  // --- Tervek ---

  app.get('/admin/plans', requireAdmin, async (c) =>
    render(c, 'admin/plans.html', { plans: await c.get('db').getPlansWithUserCount() }));

  const createForm = async (c) =>
    render(c, 'admin/create_plan.html', { plan_files: await c.get('backend').listPlanFiles() });
  app.get('/admin/plans/create', requireAdmin, createForm);
  app.post('/admin/plans/create', requireAdmin, async (c) => {
    const form = await readForm(c, 'name', 'password', 'plan_file', 'description', 'start_date');
    if (!form.name || !form.password) {
      flash(c, 'A név és jelszó megadása kötelező!', 'error');
      return createForm(c);
    }
    const startDate = form.start_date ? parseDate(form.start_date) : today();
    if (!startDate) {
      flash(c, 'Érvénytelen dátum formátum! Használd: ÉÉÉÉ-HH-NN', 'error');
      return createForm(c);
    }
    await c.get('db').createPlan({
      name: form.name,
      passwordHash: await c.get('backend').hashPassword(form.password),
      planFile: form.plan_file || DEFAULT_PLAN_FILE,
      description: form.description,
      startDate,
    });
    flash(c, `Olvasási terv létrehozva: ${form.name}`, 'success');
    return c.redirect('/admin/plans');
  });

  app.get(`${PLAN}/edit`, requireAdmin, loadPlan, async (c) => {
    const plan = c.get('plan');
    return render(c, 'admin/edit_plan.html', { plan, users: await c.get('db').getUsersWithStats(plan.id) });
  });
  app.post(`${PLAN}/edit`, requireAdmin, loadPlan, async (c) => {
    const { id } = c.get('plan');
    const form = await readForm(c, 'name', 'password', 'description', 'start_date');
    const startDate = parseDate(form.start_date);
    await c.get('db').updatePlan(id, {
      name: form.name || null,
      description: form.description,
      passwordHash: form.password ? await c.get('backend').hashPassword(form.password) : null,
      startDate,
    });
    if (form.password) flash(c, 'Jelszó módosítva!', 'success');
    flash(c, 'Terv adatai módosítva!', 'success');
    if (startDate) flash(c, 'Kezdő dátum módosítva!', 'success');
    else if (form.start_date) flash(c, 'Érvénytelen dátum formátum!', 'error');
    return c.redirect(`/admin/plans/${id}/edit`);
  });

  app.post(`${PLAN}/delete`, requireAdmin, loadPlan, async (c) => {
    const [db, plan] = [c.get('db'), c.get('plan')];
    if ((await db.countPlans()) <= 1) {
      flash(c, 'Az utolsó tervet nem lehet törölni!', 'error');
    } else {
      await db.deletePlan(plan.id);
      flash(c, `Terv törölve: ${plan.name}`, 'success');
    }
    return c.redirect('/admin/plans');
  });
  app.post(`${PLAN}/users/:userId{[0-9]+}/delete`, requireAdmin, loadPlan, async (c) => {
    const { id } = c.get('plan');
    if (await c.get('db').deleteUser(Number(c.req.param('userId')), id)) flash(c, 'Felhasználó törölve!', 'success');
    else flash(c, 'Felhasználó nem található!', 'error');
    return c.redirect(`/admin/plans/${id}/edit`);
  });

  // --- Olvasmányok ---

  app.get(`${PLAN}/readings`, requireAdmin, loadPlan, async (c) => {
    const plan = c.get('plan');
    const entries = await c.get('backend').planEntries(plan.plan_file);
    const isNumber = (s) => /^\d+$/.test(s);
    const readings = entries
      .map(([day, data]) => ({ day, data }))
      .sort((a, b) => {
        if (isNumber(a.day) && isNumber(b.day)) return a.day - b.day;
        if (isNumber(a.day) !== isNumber(b.day)) return isNumber(a.day) ? -1 : 1;
        return a.day < b.day ? -1 : 1;
      });
    return render(c, 'admin/edit_readings.html', {
      plan, readings, is_numbered: entries.length > 0 && isNumber(entries[0][0]),
    });
  });

  // Az /add útvonalnak a /:day előtt kell állnia
  const addForm = (c, suggestedDay = '') =>
    render(c, 'admin/add_reading_day.html', { plan: c.get('plan'), suggested_day: suggestedDay });
  app.get(`${PLAN}/readings/add`, requireAdmin, loadPlan, async (c) => {
    const entries = await c.get('backend').planEntries(c.get('plan').plan_file);
    const numbers = entries.map(([day]) => day).filter((d) => /^\d+$/.test(d)).map(Number);
    if (entries.length === 0) return addForm(c, '1');
    return addForm(c, numbers.length ? String(Math.max(...numbers) + 1) : '');
  });
  app.post(`${PLAN}/readings/add`, requireAdmin, loadPlan, async (c) => {
    const plan = c.get('plan');
    const form = await readForm(c, 'day', ...READING_FIELDS);
    const fail = (message) => {
      flash(c, message, 'error');
      return addForm(c);
    };
    if (!form.day) return fail('A nap megadása kötelező!');
    const data = readingData(form);
    if (!data) return fail('Legalább egy olvasmányt adj meg!');
    if (!(await c.get('backend').savePlanDay(plan.plan_file, form.day, data, { onlyNew: true }))) {
      return fail(`A ${form.day}. nap már létezik! Használd a szerkesztést.`);
    }
    flash(c, `${form.day}. nap hozzáadva!`, 'success');
    return c.redirect(`/admin/plans/${plan.id}/readings`);
  });

  app.get(`${PLAN}/readings/:day`, requireAdmin, loadPlan, async (c) => {
    const plan = c.get('plan');
    const day = c.req.param('day');
    const entry = (await c.get('backend').planEntries(plan.plan_file)).find(([key]) => key === day);
    return render(c, 'admin/edit_reading_day.html', { plan, day, day_data: entry?.[1] ?? {} });
  });
  app.post(`${PLAN}/readings/:day`, requireAdmin, loadPlan, async (c) => {
    const plan = c.get('plan');
    const day = c.req.param('day');
    const data = readingData(await readForm(c, ...READING_FIELDS));
    await c.get('backend').savePlanDay(plan.plan_file, day, data);
    flash(c, `${day}. nap mentve!`, 'success');
    return c.redirect(`/admin/plans/${plan.id}/readings`);
  });
  app.post(`${PLAN}/readings/:day/delete`, requireAdmin, loadPlan, async (c) => {
    const plan = c.get('plan');
    const day = c.req.param('day');
    if (await c.get('backend').savePlanDay(plan.plan_file, day, null)) flash(c, `${day}. nap törölve!`, 'success');
    else flash(c, 'A nap nem található!', 'error');
    return c.redirect(`/admin/plans/${plan.id}/readings`);
  });

  // --- Terv fájlok feltöltése / mentése (scripts/import-plan.mjs) ---

  app.use('/admin/plan-files/:name', async (c, next) => {
    if (!c.get('session').is_admin) return c.json({ error: 'Admin jogosultság szükséges!' }, 403);
    if (!isValidPlanFile(c.req.param('name'))) return c.json({ error: 'Érvénytelen fájlnév' }, 400);
    await next();
  });
  app.put('/admin/plan-files/:name', async (c) => {
    try {
      return c.json({ days: await c.get('backend').importPlanFile(c.req.param('name'), await c.req.text()) });
    } catch (e) {
      return c.json({ error: e.message }, 400);
    }
  });
}
