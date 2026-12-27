import { Hono } from 'hono';
import { Database } from './db.js';
import { adminRoutes } from './routes/admin.js';
import { authRoutes } from './routes/auth.js';
import { bibleRoutes } from './routes/bible.js';
import { sessionMiddleware } from './session.js';

export { Backend } from './backend.js';

const app = new Hono();

app.use(async (c, next) => {
  const db = new Database(c.env.HYPERDRIVE.connectionString);
  c.set('db', db);
  c.set('backend', c.env.BACKEND.getByName('main'));
  await next();
  c.executionCtx.waitUntil(db.close());
});
app.use(sessionMiddleware);

authRoutes(app);
bibleRoutes(app);
adminRoutes(app);

app.onError((err, c) => {
  console.error(err);
  return c.text('Belső szerverhiba. Kérlek próbáld újra később.', 500);
});

export default app;
