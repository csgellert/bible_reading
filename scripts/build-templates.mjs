// A templates/ mappa Nunjucks sablonjait JS modullá fordítja (src/templates.generated.js).
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import nunjucks from 'nunjucks';

const root = fileURLToPath(new URL('..', import.meta.url));
const names = readdirSync(`${root}templates`, { recursive: true })
  .map((f) => f.replaceAll('\\', '/'))
  .filter((f) => f.endsWith('.html'))
  .sort();

const env = new nunjucks.Environment(null, { autoescape: true });
for (const f of ['datetime_short', 'date', 'round1', 'jsstr']) env.addFilter(f, () => '');

const entries = names.map((name) =>
  nunjucks.precompileString(readFileSync(`${root}templates/${name}`, 'utf8'), {
    name,
    env,
    wrapper: ([t]) => `${JSON.stringify(t.name)}: (() => {\n${t.template}\n})()`,
  }),
);
writeFileSync(`${root}src/templates.generated.js`, `export default {\n${entries.join(',\n')}\n};\n`);
console.log(`${names.length} sablon lefordítva`);
