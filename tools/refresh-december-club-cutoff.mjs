import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { writeGenerated } from './write-generated.mjs';

const date = '2026-12-01';
// Values in millions, transcribed from the dated Value column (not Current value).
const tables = [
  ['https://www.transfermarkt.com/superliga/marktwerteverein/wettbewerb/RO1/stichtag/2026-12-01/plus/1',
    {40812:36.85,455:29.53,301:24.40,312:20.83,6429:16.60,41278:14.28,7769:13.85,29831:11.40,
      8818:10.30,952:9.68,4959:7.58,9465:7.28,41061:7.23,54585:6.73,40843:6.30,37255:5.99}],
  ['https://www.transfermarkt.com/liga-2/marktwerteverein/wettbewerb/RO2/stichtag/2026-12-01/plus/1',
    {39835:4.10,84065:3.89,101331:3.71,93148:3.24,60792:2.97,78257:2.26,37624:1.91,29700:1.78,58049:null}],
  ['https://www.transfermarkt.com/superliga/marktwerteverein/wettbewerb/DK1/stichtag/2026-12-01/plus/1',
    {190:64.05,206:44.48}],
  ...[
    ['serie-a', 'IT1', {46:738.30,5:503.20,398:262.05,1005:82.38}],
    ['eliteserien', 'NO1', {501:79.68,1100:26.80,1293:21.65}],
    ['premier-liga', 'UKR1', {338:96.40}],
    ['premier-league', 'ARM1', {37914:5.41}],
    ['premier-liga', 'KAS1', {10157:9.25}],
    ['efbet-liga', 'BU1', {208:26.68}],
    ['prva-liga', 'SL1', {4772:11.40,790:9.45}],
    ['allsvenskan', 'SE1', {1044:43.80}],
    ['scottish-premiership', 'SC1', {371:123.30}],
    ['2-lig-beyaz', 'TR3A', {3840:1.40}],
  ].map(([slug, league, values]) => [
    `https://www.transfermarkt.com/${slug}/marktwerteverein/wettbewerb/${league}/stichtag/${date}/plus/1`, values,
  ]),
];
const clubs = new Map(tables.flatMap(([source, values]) =>
  Object.entries(values).map(([id, value]) => [id, { source, value }])));
const file = fileURLToPath(new URL('../All Seen Matches.html', import.meta.url));
const used = new Set();
let cells = 0;
const html = fs.readFileSync(file, 'utf8').replace(/<tr\b[^>]*>[\s\S]*?<\/tr>/g, (row) => {
  const open = row.slice(0, row.indexOf('>') + 1);
  for (const [side, label] of [['home', 'Hazai'], ['away', 'Vendég']]) {
    const id = open.match(new RegExp(`data-${side}-club-id="(\\d+)"`))?.[1];
    const club = clubs.get(id);
    if (!club) continue;
    const cell = new RegExp(`<td data-label="${label} jelenlegi MV"[^>]*>[\\s\\S]*?<\\/td>`);
    row = row.replace(cell, () => {
      used.add(id);
      cells++;
      const value = club.value === null ? '' : `<span class="value">€${club.value.toFixed(2)}m</span>`;
      return `<td data-label="${label} jelenlegi MV" data-cutoff="${date}" data-source-url="${club.source}">${value}</td>`;
    });
  }
  return row;
});
if (!cells) throw new Error('No matching club cells');
writeGenerated(file, html);
console.log(`${used.size} clubs, ${cells} cells verified at ${date}`);
