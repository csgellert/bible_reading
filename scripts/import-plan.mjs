// Olvasási terv JSON fájl(ok) feltöltése a futó alkalmazásba.
// Használat (PowerShell):
//   $env:ADMIN_PASSWORD = "..."; npm run import-plan -- https://bible-reading.<fiók>.workers.dev data/terv.json
import { readFileSync } from 'node:fs';
import { basename } from 'node:path';

const [base, ...files] = process.argv.slice(2);
const password = process.env.ADMIN_PASSWORD;
if (!base || files.length === 0 || !password) {
  console.error('Használat: ADMIN_PASSWORD=... node scripts/import-plan.mjs <url> <fájl.json> [...]');
  process.exit(1);
}

const login = await fetch(new URL('/admin/login', base), {
  method: 'POST', body: new URLSearchParams({ password }), redirect: 'manual',
});
if (login.status !== 302) {
  console.error(`Sikertelen admin bejelentkezés (HTTP ${login.status})`);
  process.exit(1);
}
const cookie = login.headers.getSetCookie().map((c) => c.split(';')[0]).join('; ');

for (const file of files) {
  const res = await fetch(new URL(`/admin/plan-files/${basename(file)}`, base), {
    method: 'PUT', body: readFileSync(file, 'utf8'), headers: { cookie },
  });
  const result = await res.json();
  console.log(res.ok ? `${basename(file)}: ${result.days} nap feltöltve` : `${basename(file)}: HIBA - ${result.error}`);
  if (!res.ok) process.exitCode = 1;
}
