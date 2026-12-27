import assert from 'node:assert/strict';
import { test } from 'node:test';
import { formatVerses, normalizeReference, processVerseText } from '../src/bible-api.js';
import { dayNumber, makeDate, parseDate } from '../src/dates.js';
import { checkPassword, hashPassword } from '../src/password.js';
import { stripVerseNumbers, wrapText } from '../src/pdf.js';
import { isNumbered, planEntries, readingSections } from '../src/plan-data.js';
import { decodeSession, encodeSession } from '../src/session.js';

test('session: aláírás, lejárat, hamisítás', () => {
  const data = { user_id: 3, username: 'Béla', _flashes: [['error', 'Hibás']] };
  const token = encodeSession(data, 'kulcs', 1000);
  assert.deepEqual(decodeSession(token, 'kulcs', 1000), data);
  assert.deepEqual(decodeSession(token, 'más', 1000), {});
  assert.deepEqual(decodeSession(token, 'kulcs', 1000 + 32 * 86400), {});
  assert.deepEqual(decodeSession(`x${token}`, 'kulcs', 1000), {});
});

test('jelszó hash', () => {
  const hash = hashPassword('titok');
  assert.match(hash, /^scrypt:32768:8:1\$/);
  assert.equal(checkPassword(hash, 'titok'), true);
  assert.equal(checkPassword(hash, 'Titok'), false);
});

test('dátumok', () => {
  assert.equal(parseDate('2026-02-30'), null);
  assert.equal(makeDate(2026, 1, 5), '2026-01-05');
  assert.equal(dayNumber('2026-03-01', '2026-01-01'), 60);
});

test('terv: a kulcssorrend dönti el a típust', () => {
  assert.equal(isNumbered(new Map(planEntries('{"01-01": {}, "367": {}}'))), false);
  assert.equal(isNumbered(new Map(planEntries('{"1": {}, "2": {}}'))), true);
  assert.throws(() => planEntries('[]'));
  assert.deepEqual(readingSections({ nt: 'Mt 1', ot: '1Móz 1' }).map((s) => s.id), ['ot', 'nt']);
});

test('Biblia hivatkozások és versek', () => {
  assert.equal(normalizeReference('1Mózes 1-3'), '1Móz1-3');
  assert.equal(normalizeReference('Zsoltár 119:1-24'), 'Zsolt119:1-24');
  assert.equal(
    processVerseText('I. JÉZUS KRISZTUS SZÜLETÉSE ÉS GYERMEKKORAJézus ősei.Jézus Krisztus'),
    '<span class="section-heading">I. JÉZUS KRISZTUS SZÜLETÉSE ÉS GYERMEKKORA</span><span class="section-title">Jézus ősei.</span>Jézus Krisztus');
  assert.match(formatVerses([{ text: 'a', reference: 'Mt 1,2' }]), /data-verse="2" data-ref="Mt 1,2"/);
});

test('PDF szöveg', () => {
  assert.equal(stripVerseNumbers('16Mert úgy.17János 3 nap'), 'Mert úgy. János 3 nap');
  const lines = wrapText('aa bb cccccccc', 5, (s) => s.length).map((l) => l.text);
  assert.deepEqual(lines, ['aa bb', 'ccccc', 'ccc']);
});
