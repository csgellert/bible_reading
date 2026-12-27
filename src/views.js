// Sablonok megjelenítése (előre fordított Nunjucks).
import nunjucks from 'nunjucks/browser/nunjucks-slim.js';
import templates from './templates.generated.js';
import { takeFlashes } from './session.js';

const loader = new nunjucks.PrecompiledLoader(templates);
const env = new nunjucks.Environment(loader, { autoescape: true });
env.addFilter('datetime_short', (v) => (v ? v.slice(0, 16).replace('T', ' ') : '-'));
env.addFilter('date', (v) => (v ? v.slice(0, 10) : '-'));
env.addFilter('round1', (v) => v.toFixed(1));
// Idézőjelek közé írható JS string tartalom (onsubmit="confirm('...')")
env.addFilter('jsstr', (v) => JSON.stringify(String(v)).slice(1, -1).replaceAll("'", "\\'"));

export function render(c, name, data = {}) {
  return c.html(env.render(name, { ...data, session: c.get('session'), messages: takeFlashes(c) }));
}
