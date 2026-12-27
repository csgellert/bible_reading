# Bibliaolvasási terv

JavaScript alkalmazás Cloudflare Workers-en (ingyenes csomag), Supabase PostgreSQL adatbázissal.
A korábbi Python/Flask + Cloud Run verzió a `flask-cloudrun` branchen található.

## Felépítés

| Rész | Szerep |
|---|---|
| `src/index.js`, `src/routes/` | Oldalak és API végpontok (Hono) |
| `src/db.js` | Adatbázis lekérdezések (Hyperdrive → Supabase) |
| `src/backend.js` | Durable Object: olvasási terv fájlok, jelszó ellenőrzés, PDF |
| `templates/` | Nunjucks sablonok, a build fordítja le őket |
| `public/static/` | CSS, kliens oldali JS, betűtípusok |

A jelszó ellenőrzés és a PDF készítés azért fut Durable Objectben, mert az ingyenes csomagban
egy Worker kérés csak 10 ms CPU időt kap. A Hyperdrive azért kell, mert a Supabase saját aláírású
tanúsítványt használ. A Worker nem hoz létre és nem módosít adatbázis táblákat.

## Telepítés

```powershell
npm install
npx wrangler login
```

1. **Adatbázis kapcsolat.** A Supabase kapcsolati URL-lel (a Cloud Run `DATABASE_URL` értéke):

   ```powershell
   npx wrangler hyperdrive create biblia-db --caching-disabled --connection-string="postgresql://..."
   ```

   A kapott id-t írd a `wrangler.jsonc` `REPLACE_WITH_HYPERDRIVE_ID` helyére.
   A `--caching-disabled` kötelező, különben a friss kommentek csak késve jelennek meg.

2. **Első telepítés:** `npm run deploy`

3. **Titkok:** egyenként, `npx wrangler secret put <NÉV>`

   | Név | Kötelező | Leírás |
   |---|---|---|
   | `SECRET_KEY` | igen | Session sütik aláírása |
   | `ADMIN_PASSWORD` | igen | Admin felület jelszava |
   | `BIBLE_API_KEY` | ha van | szentiras.eu API kulcs |

   A `BIBLE_TRANSLATION`, `BIBLE_API_URL` és (opcionális) `PLAN_START_DATE` a `wrangler.jsonc` `vars` részében van.

4. **Olvasási tervek feltöltése.** A `reading_plan.json` és `reading_plan_numbered.json` eredeti változata
   automatikusan bekerül. Minden más, illetve az admin felületen módosított tervet fel kell tölteni:

   ```powershell
   $env:ADMIN_PASSWORD = "..."
   node scripts/import-plan.mjs https://bible-reading.<fiók>.workers.dev data/terv.json
   ```

   Ha egy tervhez tartozó fájl hiányzik, az alkalmazás a `reading_plan.json`-t mutatja helyette.

## Helyi fejlesztés

Másold a `.dev.vars.example` fájlt `.dev.vars` néven, majd:

```powershell
$env:CLOUDFLARE_HYPERDRIVE_LOCAL_CONNECTION_STRING_HYPERDRIVE = "postgresql://user:pass@localhost:5432/biblia"
npm run dev
npm test
```
