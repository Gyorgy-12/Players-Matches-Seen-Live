import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import { writeGenerated } from './write-generated.mjs';

const root = path.resolve(import.meta.dirname, '..');
const files = [
  'All Players Seen Live.html', 'TOP 5 players Seen Live.html', 'Capped Players Seen Live.html',
  'Euro-WC Players Seen Live.html', 'Romanian Club-National Players Seen Live.html',
];
const asOf = process.env.TMGH_AGE_AS_OF || '2026-12-02';
const iso = s => /^\d{4}-\d{2}-\d{2}$/.test(s ?? '') && Number.isFinite(Date.parse(s)) && new Date(s).toISOString().slice(0, 10) === s;
assert.ok(iso(asOf));
function ageAt(birth, date, death) {
  if (!iso(birth) || !iso(date) || date < birth || (iso(death) && date > death)) return null;
  return Number(date.slice(0, 4)) - Number(birth.slice(0, 4)) - Number(date.slice(5) < birth.slice(5));
}
assert.equal(ageAt('1998-12-20', '2018-12-17'), 19);
assert.equal(ageAt('1998-12-20', '2018-12-20'), 20);
assert.equal(ageAt('1998-12-20', '1998-12-19'), null);
const profiles = new Map([
  ['271294', { dateOfBirth: '1997-03-11' }], // Transfermarkt profile
  ['local-angelo-crisan', { dateOfBirth: '2007-08-08' }], // Foot Mercato
  ['local-luca-iordache', { dateOfBirth: '2006-01-29' }], // Transfermarkt 1494983
  ['local-milchis-sanatatea', { dateOfBirth: '2002-07-04' }], // Sofascore 1162819
  ['local-tobias-horn', { dateOfBirth: '2004-09-13' }], // Transfermarkt 1030701
  ['local-catalin-gogor', { dateOfBirth: '2001-05-27' }], // Transfermarkt 897417
  ['local-tamas-moldovan', { dateOfBirth: '1995-04-08' }], // Live Soccer TV
  ['local-zsombor-peter', { dateOfBirth: '2005-09-18' }], // Transfermarkt CS Gheorgheni squad
  ['local-vlad-farcasan', { dateOfBirth: '2001-03-27' }], // FRF-AJF Cluj
]);
const cache = path.join(import.meta.dirname, '.cache');
const needed = new Set(files.flatMap(file =>
  [...fs.readFileSync(path.join(root, file), 'utf8').matchAll(/data-player-id="(\d+)"/g)].map(m => m[1])));
for (const day of fs.existsSync(cache) ? fs.readdirSync(cache).filter(iso).sort().reverse() : []) {
  if ([...needed].every(id => profiles.has(id))) break;
  const dir = path.join(cache, day);
  for (const file of fs.readdirSync(dir).filter(f => f.endsWith('.json'))) {
    const raw = fs.readFileSync(path.join(dir, file), 'utf8');
    if (!raw.includes('"lifeDates"')) continue;
    const { data } = JSON.parse(raw);
    for (const p of Array.isArray(data) ? data : [data]) {
      if (!p?.id || !p.lifeDates || !p.nationalityDetails || p.lifeDates.isDateOfBirthUnknown || !iso(p.lifeDates.dateOfBirth)) continue;
      if (!profiles.has(String(p.id))) profiles.set(String(p.id), p.lifeDates);
    }
  }
}
const labels = ['Látáskori életkor', 'Jelenlegi életkor', 'Életkor a Peak MV-nél'];
const fields = [/(?:Látáskori|Látáskor) MV/, /Jelenlegi MV/, /All-time Peak MV/];
const getCell = (row, field) => row.match(new RegExp(`<td\\b[^>]*data-label="${field.source}"[^>]*>[\\s\\S]*?<\\/td>`))?.[0] || '';
for (const file of files) {
  const target = path.join(root, file);
  let html = fs.readFileSync(target, 'utf8');
  const old = html;
  for (const label of labels) {
    html = html.replaceAll(`<th scope="col">${label}</th>`, '')
      .replace(new RegExp(`<td data-label="${label}"[^>]*>[\\s\\S]*?<\\/td>`, 'g'), '');
  }
  for (const [i, field] of fields.entries()) {
    html = html.replace(new RegExp(`<th>${field.source}<\\/th>`), '$&' + `<th scope="col">${labels[i]}</th>`);
  }
  const counts = [0, 0, 0];
  html = html.replace(/<tr\b[^>]*\bdata-player-id="([^"]+)"[^>]*>[\s\S]*?<\/tr>/g, (row, id) => {
    const profile = profiles.get(id);
    const open = row.slice(0, row.indexOf('>'));
    const matchDate = open.match(/\bdata-date="(\d{4}-\d{2}-\d{2})"/)?.[1] ||
      getCell(row, /Látott meccs \/ eredmény/).match(/\b\d{4}-\d{2}-\d{2}\b/)?.[0];
    const peak = getCell(row, fields[2]).match(/\b(\d{2})\/(\d{2})\/(\d{4})\b/);
    const peakDate = peak && `${peak[3]}-${peak[2]}-${peak[1]}`;
    for (const [i, date] of [matchDate, asOf, peakDate].entries()) {
      const cell = getCell(row, fields[i]);
      assert.ok(cell, `${file}: ${id}: missing market value column`);
      const age = ageAt(profile?.dateOfBirth, date, profile?.dateOfDeath);
      if (age !== null) counts[i]++;
      const value = age === null ? '—' : `<strong>${age} év</strong>`;
      row = row.replace(cell, () => cell + `<td data-label="${labels[i]}"${iso(date) ? ` data-age-as-of="${date}"` : ''}>${value}</td>`);
    }
    return row;
  });
  assert.ok(counts[0] && counts[1] && counts[2], `Missing cached birth data for ${file}`);
  if (old !== html) writeGenerated(target, html);
  console.log(file, counts);
}
