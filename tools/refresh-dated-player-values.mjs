import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import { AS_OF, source } from './source-cache.mjs';
import { sortRowsByPeak, rebuildRomanianSearch } from './refresh-current-data.mjs';
import { writeGenerated } from './write-generated.mjs';

const cutoff = process.argv[2];
assert.match(cutoff || '', /^\d{4}-\d{2}-\d{2}$/);
assert.match(AS_OF, /^\d{4}-\d{2}-\d{2}$/);
assert.ok(AS_OF >= cutoff, 'TMGH_AS_OF a letöltés napja; nem lehet korábbi a cutoffnál.');
const root = path.resolve(import.meta.dirname, '..');
const files = ['All Players Seen Live.html','Romanian Club-National Players Seen Live.html','TOP 5 players Seen Live.html','Capped Players Seen Live.html','Euro-WC Players Seen Live.html'];
const read = f => fs.readFileSync(path.join(root,f),'utf8');
const htmls = new Map(files.map(f => [f,read(f)]));
const pattern = /<tr\b[^>]*data-player-id="(\d+)"[^>]*>[\s\S]*?<\/tr>/g;
const attr = (row,k) => row.slice(0,row.indexOf('>')).match(new RegExp(`\\b${k}="([^"]*)"`))?.[1] || '';
const cellBody = (row,label) => row.match(new RegExp(`<td[^>]*data-label="${label}"[^>]*>([\\s\\S]*?)</td>`))?.[1] || '';
const sample = new Map([...htmls.values()].flatMap(h => [...h.matchAll(pattern)].map(([row,id])=>[id,row])));
const ids = [...sample.keys()].sort((a,b)=>Number(a)-Number(b));
const tm = 'https://tmapi.transfermarkt.technology';
async function parallel(items, limit, task) {
  const result = Array(items.length);
  let next = 0;
  await Promise.all(Array.from({length:Math.min(limit,items.length)},async () => {
    while (next < items.length) { const i = next++; result[i] = await task(items[i]); }
  }));
  return result;
}
const chunks = list => Array.from({length:Math.ceil(list.length/40)},(_,i)=>list.slice(i*40,i*40+40));
const query = (resource, batch) => source(`${tm}/${resource}?${batch.map(id=>'ids[]='+id).join('&')}`);
const profiles = new Map((await parallel(chunks(ids),5,batch=>query('players',batch))).flatMap(r => r.data).map(p=>[String(p.id),p]));
assert.equal(profiles.size,ids.length);
const dateOK = date => /^\d{4}-\d{2}-\d{2}$/.test(date || '') && date <= cutoff;
const historical = new Map();
const needsHistory = ids.filter(id => {
  const { current,highest } = profiles.get(id).marketValueDetails || {};
  const old = sample.get(id);
  return (current?.determined && !dateOK(current.determined)) ||
    (highest?.value > 0 && (!dateOK(highest.determined) || Number(attr(old,'data-peak')) !== highest.value || !cellBody(old,'Peak MV klub').trim()));
});
console.log(`${profiles.size} profil; ${needsHistory.length} dátum- vagy csúcsérték-ellenőrzés.`);
await parallel(needsHistory,6,async id => {
  const r = await source(`${tm}/player/${id}/market-value-history`);
  assert.ok(Array.isArray(r.data?.history));
  historical.set(id,r.data.history.filter(x => dateOK(x.marketValue?.determined)).sort((a,b)=>a.marketValue.determined.localeCompare(b.marketValue.determined)));
});
const firstPeak = history => history?.reduce((max,p) => !max || p.marketValue.value > max.marketValue.value ? p : max, null);
const peakClubs = [...new Set([...historical.values()].map(firstPeak).filter(p=>p?.marketValue?.value > 0).map(p=>String(p.clubId)).filter(id=>/^\d+$/.test(id)&&id!=='0'))];
const clubs = new Map((await parallel(chunks(peakClubs),4,batch=>query('clubs',batch))).flatMap(r=>r.data).map(c=>[String(c.id),c.name]));
const esc = s => String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
const format = ({value,determined}) => value > 0 ? `<span class="value">€${value>=1e6 ? (value/1e6).toFixed(2)+'m' : value/1000+'k'}</span><span>snapshot: ${determined.split('-').reverse().join('/')}</span>` : '';
const setCell = (row,label,body) => row.replace(new RegExp(`(<td[^>]*data-label="${label}"[^>]*>)[\\s\\S]*?</td>`),(_,a)=>a+body+'</td>');
const setNum = (row,k,v) => row.replace(new RegExp(`(\\b${k}=")[^"]*(")`),(_,a,b)=>a+v+b);
const changes = { current:new Set(), peak:new Set(), peakClub:new Set() };
for (const [file,html] of htmls) {
  const updated = html.replace(pattern,(original,id) => {
    let row = original;
    const profile = profiles.get(id);
    const history = historical.get(id);
    const currentPoint = profile.marketValueDetails?.current;
    const current = dateOK(currentPoint?.determined) ? currentPoint : history?.at(-1)?.marketValue;
    if (current && Number.isFinite(current.value)) {
      if (Number(attr(row,'data-current-mv')) !== current.value) changes.current.add(id);
      row = setNum(setCell(row,'Jelenlegi MV',format(current)),'data-current-mv',current.value);
    }
    const peak = firstPeak(history);
    if (peak?.marketValue.value > 0) {
      const { value } = peak.marketValue;
      const old = Number(attr(row,'data-peak'));
      const club = clubs.get(String(peak.clubId));
      const official = profile.marketValueDetails?.highest;
      if (!dateOK(official?.determined) || official.value === value) {
        if (old !== value) changes.peak.add(id);
        row = setNum(setCell(row,'All-time Peak MV',format(peak.marketValue)),'data-peak',value);
        if (club && !cellBody(row,'Peak MV klub').includes(esc(club))) {
          changes.peakClub.add(id);
          row = setCell(row,'Peak MV klub',`<strong>${esc(club)}</strong>`);
        } else if (!club && old !== value) row = setCell(row,'Peak MV klub','');
      }
    }
    return row === original ? original : rebuildRomanianSearch(row);
  });
  const marked = updated.replace(/<body\b([^>]*)>/i,(_,attrs) =>
    `<body${attrs.replace(/\sdata-player-value-cutoff="[^"]*"/g,'')} data-player-value-cutoff="${cutoff}">`);
  writeGenerated(path.join(root,file),sortRowsByPeak(marked));
}
const report = { cutoff, retrievedOn:AS_OF, profiles:profiles.size, historyChecked:historical.size, changedPlayers:Object.fromEntries(Object.entries(changes).map(([k,v])=>[k,[...v]])) };
writeGenerated(path.join(root,'tools','dated-player-values-report.json'),JSON.stringify(report,null,2)+'\n');
console.log(JSON.stringify({cutoff,profiles:profiles.size,historyChecked:historical.size,changes:Object.fromEntries(Object.entries(changes).map(([k,v])=>[k,v.size]))}));
