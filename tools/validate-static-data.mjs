import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import vm from 'node:vm';
import { restoreMarketValueDisplay } from './market-value-display.mjs';

const root = path.resolve(import.meta.dirname, '..');
const files = ['All Seen Matches.html', 'TOP 5 players Seen Live.html', 'Capped Players Seen Live.html', 'Euro-WC Players Seen Live.html', 'Romanian Club-National Players Seen Live.html'];
const read = f => restoreMarketValueDisplay(fs.readFileSync(path.join(root, f), 'utf8'));
const verifiedProfiles = JSON.parse(read('tools/sources/manual-player-profiles-2026-12-02.json'));
const enrichedIds = new Set(verifiedProfiles.players.map(p => p.id));
const attr = (r, k) => r.match(new RegExp(`\\b${k}="([^"]*)"`))?.[1] || '';
const rows = h => [...h.matchAll(/<tr\b[^>]*data-(?:player-id|home-club-id)="[^"]+"[^>]*>[\s\S]*?<\/tr>/g)].map(m => m[0]);
const cell = (r, k) => restoreMarketValueDisplay(r.match(new RegExp(`<td[^>]*data-label="${k}"[^>]*>([\\s\\S]*?)<\\/td>`))?.[1] || '');
const game = r => attr(r, 'data-match-id') || r.match(/spielbericht\/(\d+)/)?.[1] || '';
const key = r => [verifiedProfiles.aliases[attr(r, 'data-player-id')] || attr(r, 'data-player-id'), attr(r, 'data-tournament'), game(r)].join('|');
const text = s => s.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
const historicalData = s => /^[-–—]?$/.test(text(s)) ? '' : s;
const match = JSON.parse(read('tools/match-4921829.json'));
const report = JSON.parse(read('tools/refresh-current-data-report.json'));
assert.equal(report.asOf, '2026-11-11');
assert.ok(['live', 'same-day-cache'].includes(report.sourceMode));
assert.equal(report.counts.players, 1174);
assert.equal(report.counts.performance, 1174);
assert.equal(report.counts.national, 1174);
assert.equal(report.counts.matchClubs, 52);
for (const [name, value] of Object.entries(report.failures)) assert.equal(Array.isArray(value) ? value.length : value, 0, name);
const expectedAdds = [1, 10, 14, 14, 0];
const players = new Map();
const changes = { currentValues: new Set(), currentClubs: new Set(), peaks: new Set(), nationalStats: new Set(), top5Stats: new Set() };
for (const [i, file] of files.entries()) {
  const html = read(file);
  const currentRows = rows(html);
  const before = execFileSync('git', ['show', `HEAD:${file}`], { cwd: root, encoding: 'utf8', maxBuffer: 30e6 });
  const oldRows = new Map(rows(before).map(r => [key(r), r]));
  const keys = currentRows.map(key);
  assert.equal(new Set(keys).size, keys.length, `Dupla meccssor: ${file}`);
  assert.equal(currentRows.filter(r => game(r) === match.gameId).length, expectedAdds[i], file);
  for (const oldKey of oldRows.keys()) {
    // The fresh match record confirms that this was an unused substitute.
    const correctedUnused = i === 3 && oldKey === '457738|wc2026|4843516';
    const correctedBTeam = i === 2 && oldKey.startsWith('308828|');
    // The fresh source records player 610414 as an unused substitute.
    const correctedSquadOnly = i === 4 && oldKey === '610414||4825631';
    const youthInternational = i > 0 && oldKey.endsWith('|4597909');
    assert.ok(correctedUnused || correctedBTeam || correctedSquadOnly || youthInternational ? !keys.includes(oldKey) : keys.includes(oldKey), `Elveszett vagy hibás régi sor: ${file}/${oldKey}`);
  }
  for (const row of currentRows) {
    assert.equal([...row.matchAll(/<td\b/g)].length, [11, 17, 17, 18, 15][i], `Oszlopszám: ${file}/${key(row)}`);
    const id = attr(row, 'data-player-id');
    if (!i && attr(row, 'data-attendance-known') === '1') assert.match(cell(row, 'Nézőszám'), /class="value"/, `Hiányzó nézőszám-kiemelés: ${game(row)}`);
    if (id) {
      if (id === '342229') {
        assert.match(cell(row, 'All-time Peak MV'), /17\/12\/2018/);
        assert.match(cell(row, 'Peak MV klub'), /Paris Saint-Germain/);
      }
      const state = ['data-status', 'data-current-mv', 'data-peak'].map(k => attr(row, k));
      const cells = ['Mostani klub / státusz', 'Jelenlegi MV', 'All-time Peak MV', 'Peak MV klub'].map(k => text(cell(row, k)));
      if (players.has(id)) assert.deepEqual([...state, ...cells], players.get(id), `Eltérő friss adatok: ${file}/${id}`);
      else players.set(id, [...state, ...cells]);
      const old = oldRows.get(key(row));
      if (old) {
        for (const [label, set] of [['Jelenlegi MV', 'currentValues'], ['Mostani klub / státusz', 'currentClubs'], ['All-time Peak MV', 'peaks'], ['Válogatott / meccs / gól', 'nationalStats'], ['Top-5 liga/app', 'top5Stats']]) if (text(cell(row, label)) !== text(cell(old, label))) changes[set].add(id);
        for (const label of ['Látáskori MV', 'Látáskor MV', 'Tornakori MV', 'Tornakori klub']) {
          if (game(row).startsWith('local-') && enrichedIds.has(id) && label.startsWith('Látás')) continue;
          assert.equal(historicalData(cell(row, label)), historicalData(cell(old, label)), `Megváltozott történeti adat: ${id}/${label}`);
        }
      }
    }
    if (game(row) === match.gameId) {
      assert.match(cell(row, i ? 'Látott meccs / eredmény' : 'Mérkőzés / eredmény'), /1:0/);
      assert.match(row, /2026-11-08/);
      assert.equal(attr(row, 'data-season'), '2026/27');
      assert.match(row, /Matchday 14/);
      if (id) assert.ok(match.roster.some(p => p.id === id && p.played), `Nem pályára lépett játékos: ${id}`);
    }
  }
  if (i) {
    const byPlayerDates = new Map();
    for (let j = 0; j < currentRows.length; j++) {
      if (j) assert.ok(Number(attr(currentRows[j - 1], 'data-peak')) >= Number(attr(currentRows[j], 'data-peak')), `Peak sorrend: ${file}/${j}`);
      const row = currentRows[j]; const id = attr(row, 'data-player-id');
      const date = cell(row, 'Látott meccs / eredmény').match(/\d{4}-\d{2}-\d{2}/)?.[0] || '';
      assert.ok(date >= (byPlayerDates.get(id) || ''), `Játékoson belüli dátumsorrend: ${file}/${id}`);
      byPlayerDates.set(id, date);
    }
  } else {
    assert.equal(currentRows.length, 106);
    assert.equal(game(currentRows[0]), '4914697');
    assert.equal(attr(currentRows[0], 'data-sheet-total'), '22375000');
    const spartac = currentRows.find(r => game(r) === 'local-2026-12-01-spartac-u-cluj');
    assert.equal(attr(spartac, 'data-tm-match-id'), '5146590');
    assert.equal(attr(spartac, 'data-attendance'), '400');
    assert.match(cell(spartac, 'Mérkőzés / eredmény'), /spielbericht\/5146590/);
    assert.equal(currentRows.filter(r => game(r) === 'local-2026-11-27-u-cluj-sepsi').length, 1);
    const sepsi = currentRows.find(r => game(r) === 'local-2026-11-27-u-cluj-sepsi');
    assert.equal(attr(sepsi, 'data-attendance'), '3082');
    assert.equal(text(cell(sepsi, 'Nézőszám')), '3 082');
    assert.equal(attr(sepsi, 'data-sheet-total'), '19525000');
    assert.match(cell(sepsi, 'Meccsnapi összérték'), /19\.525m/);
    assert.match(cell(sepsi, 'Hazai akkori MV'), /16\.60m/);
    assert.match(cell(sepsi, 'Vendég akkori MV'), /6\.73m/);
    assert.equal(text(cell(spartac, 'Meccsnapi összérték')), '€11.25m');
    assert.equal(attr(spartac, 'data-known-subtotal'), '11250000');
    assert.match(cell(spartac, 'Vendég akkori MV'), /16\.60m/);
    assert.equal(text(cell(spartac, 'Hazai akkori MV')), '—');
    assert.equal(text(cell(spartac, 'Hazai jelenlegi MV')), '—');
    for (const row of currentRows.filter(r => game(r).startsWith('local-'))) {
      assert.doesNotMatch(row, /tmgh-fixture-detail|Gólszerzők:|stadion nem igazolt/);
    }
    const copenhagenRow = currentRows.find(row => game(row) === match.gameId);
    assert.equal(attr(copenhagenRow, 'data-sheet-total'), '96175000');
    assert.equal(attr(copenhagenRow, 'data-location'), 'foreign');
    assert.equal(attr(copenhagenRow, 'data-country'), 'denmark');
    assert.equal(match.attendance, 34348);
    assert.equal(match.cutoff, '2026-11-01');
    assert.deepEqual(match.historical, { '190': 64050000, '206': 44475000 });
    assert.match(match.sources.sheetUrl, /spielbericht\/4921829$/);
    assert.equal(attr(copenhagenRow, 'data-attendance-known'), match.attendance ? '1' : '0');
    assert.equal(Number(attr(copenhagenRow, 'data-attendance')), match.attendance || 0);
    if (match.attendance) assert.equal(Number(text(cell(copenhagenRow, 'Nézőszám')).replace(/\D/g, '')), match.attendance);
    for (const row of currentRows.slice(1)) {
      if (row === spartac) continue; // Independently verified above.
      if (row === sepsi) continue; // Newly verified cutoff and lineup values, checked above.
      const old = oldRows.get(key(row));
      if (!old) continue;
      for (const label of ['Meccsnapi összérték', 'Hazai akkori MV', 'Vendég akkori MV']) {
        assert.equal(historicalData(cell(row, label)), historicalData(cell(old, label)));
      }
    }
  }
  for (const [j, script] of [...html.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/g)].entries()) new vm.Script(script[1], { filename: `${file}:script${j}` });
  console.log(`OK: ${file}: ${currentRows.length} sor`);
}
assert.ok(players.size >= 1038);
const allHtml = read('All Players Seen Live.html');
const allRows = rows(allHtml);
const stats = JSON.parse(read('tools/seen-statistics.json'));
assert.equal(allRows.length, 3166);
assert.equal(new Set(allRows.map(r => attr(r, 'data-player-id'))).size, 1237);
assert.equal(allRows.filter(r => game(r) === match.gameId).length, 31);
assert.deepEqual(new Set(allRows.filter(r => game(r) === match.gameId).map(r => attr(r, 'data-player-id'))), new Set(match.roster.filter(p => p.played).map(p => p.id)));
assert.deepEqual(new Set(allRows.map(r => `${attr(r, 'data-player-id')}|${game(r)}`)), new Set(stats.appearances.map(a => `${a.player}|${a.match}`)));
assert.ok(allRows.some(r => attr(r, 'data-club') === 'SK Brann'));
assert.ok(allRows.some(r => attr(r, 'data-club') === 'Tromsø IL'));
assert.ok(allRows.some(r => attr(r, 'data-player-id') === '308828' && attr(r, 'data-club') === 'NK Maribor'), 'Rok Sirk az általános játékosfülön megmarad');
const datesByPlayer = new Map();
for (const [i, row] of allRows.entries()) {
  const id = attr(row, 'data-player-id');
  assert.equal([...row.matchAll(/<td\b/g)].length, 15);
  if (id === '342229' && attr(row, 'data-date') === '2025-10-10') {
    assert.equal(text(cell(row, 'Látáskori életkor')), '26 év');
    assert.equal(text(cell(row, 'Életkor a Peak MV-nél')), '19 év');
    if (row.includes('data-age-as-of="2026-12-02"')) assert.equal(text(cell(row, 'Jelenlegi életkor')), '27 év');
  }
  if (i) assert.ok(Number(attr(allRows[i - 1], 'data-peak')) >= Number(attr(row, 'data-peak')));
  assert.ok(attr(row, 'data-date') >= (datesByPlayer.get(id) || ''));
  datesByPlayer.set(id, attr(row, 'data-date'));
  if (players.has(id)) assert.deepEqual(
    [...['data-status', 'data-current-mv', 'data-peak'].map(k => attr(row, k)), ...['Mostani klub / státusz', 'Jelenlegi MV', 'All-time Peak MV', 'Peak MV klub'].map(k => text(cell(row, k)))],
    players.get(id), `Eltérő adatok az új fülön: ${id}`);
}
for (const [j, script] of [...allHtml.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/g)].entries()) new vm.Script(script[1], { filename: `allplayers:script${j}` });
assert.ok(!allHtml.includes('data-statistics-mode'));
assert.ok(!allRows.some(r => attr(r, 'data-player-id') === '457738' && game(r) === '4843516'), 'Csak pad nem látott szereplés');
assert.equal(read('index.html'), read('TM Groundhopping Hub.html'));
assert.deepEqual([...read('index.html').matchAll(/\{ id:'([^']+)'/g)].map(m => m[1]), ['matches', 'top5', 'capped', 'tournaments', 'romanian', 'allplayers', 'playerstats', 'teamstats']);
assert.ok(!read('Capped Players Seen Live.html').match(/<span class="badge">(?:Portugal B|Romania B|.* U\d\d) ·/));
const totalRows = files.reduce((n, f) => n + rows(read(f)).length, allRows.length) + ['Player Statistics.html', 'Team Statistics.html'].reduce((n, f) => n + Number(read(f).match(/data-stat-count="(\d+)"/)[1]), 0);
assert.ok(read('index.html').includes(totalRows.toLocaleString('hu-HU', { useGrouping: 'always' })));
assert.equal(Object.values(match.totals).reduce((n, t) => n + t.count, 0), 40);
assert.equal(Object.values(match.totals).reduce((n, t) => n + t.played, 0), 31);
assert.ok(Object.values(match.totals).every(t => !t.unvaluedIds.length));
assert.equal(match.roster.reduce((n, p) => n + (p.atMatch?.y || 0), 0), 96175000, 'Mindkét kezdő és teljes cserepad értéke');
assert.ok(match.roster.every(p => !p.atMatch || p.atMatch.x <= Date.parse(`${match.date}T23:59:59Z`)), 'Jövőbeli értékelés nem számíthat a meccsnapi összegbe');
console.log('Frissült régi játékosadatok:', Object.fromEntries(Object.entries(changes).map(([k, v]) => [k, v.size])));
console.log('Minden adatintegritási ellenőrzés sikeres.');
