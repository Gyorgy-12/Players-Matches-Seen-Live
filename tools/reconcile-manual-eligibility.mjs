import fs from 'node:fs';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { convertRomanianRowToTop5, convertTop5RowToCapped, sortRowsByPeak, updateAppsSummary, updateTop5Row } from './refresh-current-data.mjs';
import { reconcileMetadata } from './reconcile-static-metadata.mjs';
import { writeGenerated } from './write-generated.mjs';
import '../tmgh-statistics-core.js';

const path = f => fileURLToPath(new URL('../' + f, import.meta.url));
const read = f => fs.readFileSync(path(f), 'utf8');
const audit = JSON.parse(read('tools/sources/manual-player-eligibility-2026-12-02.json'));
const data = JSON.parse(read('tools/seen-statistics.json'));
const matchMap = new Map(data.matches.map(m => [m.id,m]));
const info = new Map(audit.players.map(p => [p.id,p]));
const local = data.appearances.filter(a => a.match.startsWith('local-') && /^\d+$/.test(a.player));
assert.deepEqual(new Set(local.map(a => a.player)), new Set(info.keys()), 'Hiányos jogosultsági audit');
const rowPattern = /<tr\b[^>]*data-player-id="[^"]+"[^>]*>[\s\S]*?<\/tr>/g;
const rows = html => [...html.matchAll(rowPattern)].map(m => m[0]);
const attr = (row,k) => row.slice(0,row.indexOf('>')).match(new RegExp(`\\b${k}="([^"]*)"`))?.[1] || '';
const matchId = row => attr(row,'data-match-id') || row.match(/spielbericht\/(\d+)/)?.[1];
const matchCell = row => row.match(/<td[^>]*data-label="Látott meccs \/ eredmény"[^>]*>[\s\S]*?<\/td>/)?.[0];
const key = (row,game = matchId(row)) => attr(row,'data-player-id') + '|' + game;
const all = rows(read('All Players Seen Live.html'));
const localRows = new Map(all.filter(r => matchId(r)?.startsWith('local-')).map(r => [key(r),r]));
const fullById = new Map();
for (const r of all) {
  const id = attr(r,'data-player-id');
  if (!info.has(id) || globalThis.TMGHStatistics.isYouthInternational(matchMap.get(matchId(r)) || {})) continue;
  if (!fullById.has(id)) fullById.set(id,[]);
  fullById.get(id).push(r);
}
const clubs = new Map(audit.players.flatMap(p => p.senior.map(n => [n.clubId,{name:n.team}])));
const topStats = p => new Map(p.top5.map(([league,apps,minutes]) => [league,{apps,minutes}]));
function restoreKey(row) {
  if (matchId(row)) return row;
  const id = attr(row,'data-player-id');
  if (!info.has(id)) return row;
  const hits = local.filter(a => a.player === id && matchCell(row) === matchCell(localRows.get(a.player+'|'+a.match)));
  assert.equal(hits.length,1,`Nem azonosítható helyi meccssor: ${id}`);
  const m = matchMap.get(hits[0].match);
  return row.replace(/^<tr\b/, `<tr data-match-id="${m.id}" data-date="${m.date}" data-h2h-home="${m.home}" data-h2h-away="${m.away}"`);
}

for (const [file,mode] of [['TOP 5 players Seen Live.html','top5'],['Capped Players Seen Live.html','senior']]) {
  let html = read(file);
  let repaired = 0, added = 0;
  html = html.replace(rowPattern, row => {
    const p = info.get(attr(row,'data-player-id'));
    if (!p) return row;
    if (!matchId(row)) { row = restoreKey(row); repaired++; }
    if (!p[mode].length) return row;
    if (mode === 'top5') return updateTop5Row(row,topStats(p));
    return convertTop5RowToCapped(row.replace('data-label="Válogatott / meccs / gól"','data-label="Top-5 liga/app"'),p.senior,clubs);
  });
  const existing = new Set(rows(html).map(r => key(r)));
  const additions = [];
  for (const p of info.values()) {
    if (!p[mode].length) continue;
    for (const r of fullById.get(p.id) || []) {
      if (existing.has(key(r))) continue;
      existing.add(key(r));
      const top = convertRomanianRowToTop5(r,topStats(p));
      additions.push(mode === 'top5' ? top : convertTop5RowToCapped(top,p.senior,clubs));
      added++;
    }
  }
  html = html.replace('</tbody>', additions.join('\n')+'\n</tbody>');
  assert.equal(new Set(rows(html).map(r => key(r))).size, rows(html).length, file);
  writeGenerated(path(file),updateAppsSummary(sortRowsByPeak(html)));
  console.log(`${file}: ${added} új sor, ${repaired} helyreállított meccsazonosító.`);
}
const tournament = rows(read('Euro-WC Players Seen Live.html'));
for (const p of audit.players) {
  const finals = new Set(p.finals.map(([competition,year]) => (competition === 'EURO' ? 'euro' : 'wc') + year));
  for (const id of finals) {
    for (const a of local.filter(a => a.player === p.id)) assert.ok(tournament.some(r => key(r) === p.id+'|'+a.match && attr(r,'data-tournament') === id), `Hiányzó tornasor: ${p.id}/${id}/${a.match}`);
  }
}
console.log(reconcileMetadata());
