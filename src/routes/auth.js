import { flash } from '../session.js';
import { render } from '../views.js';

const field = (form, name) => (typeof form[name] === 'string' ? form[name] : '');

export function authRoutes(app) {
  app.get('/login', (c) => render(c, 'login.html'));

  app.post('/login', async (c) => {
    const form = await c.req.parseBody();
    const username = field(form, 'username').trim();
    const fail = (message) => {
      flash(c, message, 'error');
      return render(c, 'login.html', { username });
    };

    const db = c.get('db');
    const planId = await c.get('backend').findPlanByPassword(await db.getPlanHashes(), field(form, 'password'));
    if (planId === null) return fail('Hibás jelszó!');
    if ([...username].length < 2) return fail('Kérlek adj meg egy nevet (min. 2 karakter)!');

    const plan = await db.getPlan(planId);
    const user = await db.getOrCreateUser(username, planId);
    Object.assign(c.get('session'), {
      authenticated: true,
      user_id: user.id,
      username: user.name,
      plan_id: plan.id,
      plan_name: plan.name,
      _permanent: true, // 31 napos session
    });
    flash(c, `Üdvözöllek, ${username}! (${plan.name})`, 'success');
    return c.redirect('/daily');
  });

  app.get('/logout', (c) => {
    const session = c.get('session');
    for (const key of Object.keys(session)) delete session[key];
    flash(c, 'Sikeres kijelentkezés!', 'success');
    return c.redirect('/login');
  });

  app.post('/switch-user', async (c) => {
    const session = c.get('session');
    if (!session.authenticated) return c.redirect('/login');
    const username = field(await c.req.parseBody(), 'username').trim();
    if ([...username].length >= 2 && session.plan_id) {
      const user = await c.get('db').getOrCreateUser(username, session.plan_id);
      session.user_id = user.id;
      session.username = user.name;
      flash(c, `Átváltottál: ${username}`, 'success');
    }
    return c.redirect('/daily');
  });
}
