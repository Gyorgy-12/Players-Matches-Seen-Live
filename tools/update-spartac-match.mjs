import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import { writeGenerated } from './write-generated.mjs';

const root = path.resolve(import.meta.dirname, '..');
const id = 'local-2026-12-01-spartac-u-cluj';
const fixture = JSON.parse(fs.readFileSync(path.join(import.meta.dirname, 'verified-off-transfermarkt-fixtures.json'), 'utf8')).find(m => m.id === id);
const dataFile = path.join(import.meta.dirname, 'seen-statistics.json');
const data = JSON.parse(fs.readFileSync(dataFile, 'utf8'));
const match = data.matches.find(m => m.id === id);
assert.ok(match && !data.matches.some(m => m.id === fixture.tmMatchId));
const oldSource = fixture.assistSourceUrl;
const { tmMatchId, sourceUrl, attendance, halfTime, referee, assistSourceUrl } = fixture;
Object.assign(match, { tmMatchId, sourceUrl, attendance, halfTime, referee, assistSourceUrl, stadium: fixture.stadium });

const starters = {
  '60790': '951364 1573982 1593699 1179026 1202425 951468 1167554 944716 210094 1265035 1573978',
  '6429': '935028 238947 992826 1028313 1040558 605547 699171 399551 859536 880840 685795',
};
const substitutes = {
  '60790': '1496621 1573974 1573981 1573979 local-juan-codescu',
  '6429': '1345660 477923 937064 723823',
};
const goals = [
  [4,'859536','399551'], [12,'685795','1028313'], [19,'880840',null],
  [38,'685795','1028313'], [48,'859536',null], [65,'1345660','477923'],
  [67,'1345660','605547'], [78,'1345660','699171'], [86,'880840',null],
];
const yellow = new Set(['1202425', '1040558']);
const appearances = data.appearances.filter(a => a.match === id);
const ids = new Set(appearances.map(a => a.player));
assert.equal(appearances.length, 31);
assert.equal(ids.size, 31);
for (const team of [match.home, match.away]) {
  const expected = [...starters[team].split(' '), ...substitutes[team].split(' ')];
  assert.deepEqual(appearances.filter(a => a.team === team).map(a => a.player).sort(), expected.sort());
}
match.goalEvents = goals.map(([minute, scorer, assist]) => ({ minute, scorer, assist }));
for (const a of appearances) {
  const assists = goals.filter(([, , assist]) => assist === a.player).length;
  Object.assign(a, {
    started: starters[a.team].split(' ').includes(a.player),
    goals: goals.filter(([, scorer]) => scorer === a.player).length,
    assists: assists || (a.team === match.home ? 0 : null),
    ownGoals: 0, yellow: Number(yellow.has(a.player)), red: 0, secondYellow: 0,
    penalties: 0, penaltyGoals: 0, penaltiesWon: 0, penaltiesCaused: 0,
  });
}
const files = [
  'All Seen Matches.html', 'All Players Seen Live.html', 'Romanian Club-National Players Seen Live.html',
  'TOP 5 players Seen Live.html', 'Capped Players Seen Live.html', 'Euro-WC Players Seen Live.html',
];
for (const [i, file] of files.entries()) {
  const target = path.join(root, file);
  const before = fs.readFileSync(target, 'utf8');
  let count = 0;
  const after = before.replace(/<tr\b[^>]*>[\s\S]*?<\/tr>/g, row => {
    if (!row.includes(`data-match-id="${id}"`)) return row;
    count++;
    const playerId = row.match(/data-player-id="([^"]+)"/)?.[1];
    if (i) assert.ok(ids.has(playerId), `Nem lépett pályára: ${file}/${playerId}`);
    row = row.replaceAll(oldSource, sourceUrl);
    if (!row.includes('data-tm-match-id=')) row = row.replace('<tr ', `<tr data-tm-match-id="${tmMatchId}" `);
    if (!i) row = row.replace(/data-attendance="[^"]*"/, `data-attendance="${attendance}"`)
      .replace(/data-attendance-known="[^"]*"/, 'data-attendance-known="1"')
      .replace(/(<td data-label="Nézőszám"[^>]*>)[\s\S]*?(<\/td>)/, `$1<strong class="value">${attendance}</strong>$2`);
    return row;
  });
  if (!i) assert.equal(count, 1);
  if (i === 1 || i === 2) assert.equal(count, ids.size);
  if (after !== before) writeGenerated(target, after);
  console.log(file, count);
}
writeGenerated(dataFile, JSON.stringify(data, null, 2) + '\n');
