import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import { writeGenerated } from './write-generated.mjs';
import { sortRowsByPeak } from './refresh-current-data.mjs';

const root = path.resolve(import.meta.dirname, '..');
const id = '4914697', date = '2026-12-11', cutoff = '2026-12-01';
const sourceUrl = `https://www.transfermarkt.com/spielbericht/index/spielbericht/${id}`;
const lineupUrl = `https://www.transfermarkt.com/spielbericht/aufstellung/spielbericht/${id}`;
const attendance = 10058;
const attendanceSourceUrl = 'https://www.superliga.ro/meci/superliga-26-27-regular-ucj-cfr';
const cutoffUrl = `https://www.transfermarkt.com/superliga/marktwerteverein/wettbewerb/RO1/stichtag/${cutoff}/plus/1`;
const competition = 'Romanian SuperLiga', season = '2026/27', round = 'Matchday 19';
const home = '6429', away = '7769', homeName = 'U Cluj', awayName = 'CFR Cluj';
// Transfermarkt lineup: id, published EUR thousands, age (for players who played).
const entries = [
  [[935015,500,22],[600151,800,29],[331971,1000,32],[64126,275,37],[229625,300,32],[399551,600,27],[220816,800,32],[477923,850,27],[859536,1000,25],[685795,500,28],[457738,2200,28]],
  [[935028,75],[238947,300,30],[992826,400],[1040558,250],[1028313,450],[605547,900,29],[699171,850,26],[937064,250],[156639,275,38],[880840,400],[1341647,null],[1345660,null]],
  [[271294,150,29],[716054,700,23],[410281,500,29],[682719,700,25],[623425,250,24],[531599,300,23],[675506,900,25],[82657,150,35],[44698,125,40],[808224,400,22],[138850,275,34]],
  [[675500,50],[502669,500],[319253,150],[1043574,400],[948255,500],[1304289,75],[898351,300],[291656,600,31],[332875,400],[993687,1500,20],[131589,75,33],[770036,400]],
];
const changes = [[32,808224,993687],[65,477923,605547],[71,531599,291656],[77,399551,699171],[77,675506,131589],[84,859536,238947],[84,685795,156639]];
const roster = entries.flatMap((group, i) => group.map(([pid, value, age]) => ({
  player:String(pid), team:i < 2 ? home : away, value:value === null ? null : value * 1000, age, started:i % 2 === 0,
})));
const total = roster.reduce((sum,p)=>sum+(p.value ?? 0),0);
assert.equal(total, 22375000);
const played = roster.filter(p=>p.started || changes.some(c=>String(c[2])===p.player));
assert.equal(played.length,29);
const goals = [{minute:41,scorer:'600151',assist:null},{minute:67,scorer:'605547',assist:'685795'}];
const cards = [[39,'410281'],[47,'229625'],[62,'131589'],['90+3','605547']];
const file = name=>path.join(root,name);
const dataFile = file('tools/seen-statistics.json');
const data = JSON.parse(fs.readFileSync(dataFile,'utf8'));
const tordai = {
  id:'271294',name:'Árpád Tordai',nationality:'Romania',citizenships:['Romania','Hungary'],
  birthdate:'1997-03-11',position:'Goalkeeper',currentClub:away,
  currentValue:{amount:150000,date:'2026-06-08'},
  peakValue:{amount:400000,date:'2019-06-11',club:'FC Viitorul Constanța',age:22},
  youthInternational:{team:'Romania U21',caps:1,goals:0},
  profileUrl:'https://www.transfermarkt.com/arpad-tordai/profil/spieler/271294',
  valueHistorySourceUrl:'https://www.rotascore.com/es/player/arpad-tordai/zp5rzghp2gxq82w',
};
const savedTordai=data.players.find(p=>p.id===tordai.id);
if(savedTordai) Object.assign(savedTordai,tordai); else data.players.push(tordai);
const player = new Map(data.players.map(p=>[p.id,p]));
const fixture = {id,date,season,competition,round,home,away,homeName,awayName,goalsHome:2,goalsAway:0,halfTime:[1,0],
  stadium:'Cluj Arena',city:'Cluj-Napoca',country:'Romania',kickoff:'20:00',referee:'Marcel Bîrsan',attendance,attendanceSourceUrl,
  sourceUrl,lineupUrl,cutoff,cutoffUrl,historical:{[home]:16600000,[away]:13850000},sheetTotal:total,
  lineup:roster, goalEvents:goals, substitutions:changes, yellowCards:cards,
  missedPenalty:{minute:'90+4',player:'138850',savedBy:'935015'},
  leagueSourceUrl:'https://lpf.ro/statistici/3738',
  matchStatsSourceUrl:attendanceSourceUrl,
  matchStats:{possession:[44,56],xG:[0.48,0.88],shots:[9,21],shotsOnTarget:[3,10],corners:[3,6],fouls:[12,14],offsides:[2,0],saves:[9,1]},
  assistSourceUrl:'https://www.gsp.ro/fotbal/liga-1/live-u-cluj-cfr-cluj-in-etapa-19-din-superliga-1008113.html'};
data.matches = [fixture,...data.matches.filter(m=>m.id!==id)];
data.appearances = [...played.map(p=>{
  assert.ok(player.has(p.player));
  const pid=Number(p.player);
  const minute=changes.find(c=>c[1]===pid||c[2]===pid)?.[0];
  return {player:p.player,team:p.team,match:id,started:p.started,minutes:p.started ? minute ?? 90 : 90-minute,known:true,
    goals:goals.filter(g=>g.scorer===p.player).length,assists:p.player==='685795' ? 1 : p.team===away ? 0 : null,
    ownGoals:0,yellow:cards.filter(([,a])=>a===p.player).length,red:0,secondYellow:0,
    penalties:Number(pid===138850), penaltyGoals:0, penaltiesWon:null, penaltiesCaused:null};
}),...data.appearances.filter(a=>a.match!==id)];
data.coverage = [{match:id,players:29,unknown:0,homeGoals:2,awayGoals:0,expected:[2,0],complete:true,starters:[11,11],substitutes:[4,3],scorers:[2,0]},...data.coverage.filter(c=>c.match!==id)];
data.matchInventoryAsOf=date;

const esc = s => String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/"/g,'&quot;');
const oldAttr = (r,k)=>r.slice(0,r.indexOf('>')).match(new RegExp(`(?:^|\\s)${k}="([^"]*)"`))?.[1]||'';
const setAttr = (r,k,v)=>r.replace(/^<tr\b[^>]*>/,o=>oldAttr(r,k)||o.includes(` ${k}=""`) ? o.replace(new RegExp(`(\\s${k}=")[^"]*"`),(_,a)=>a+esc(v)+'"') : o.slice(0,-1)+` ${k}="${esc(v)}">`);
const cell=(label,content,attributes='')=>`<td data-label="${label}"${attributes}>${content}</td>`;
const val=n=>n ? `<span class="value">€${n>=1e6 ? n/1e6+'m' : n/1000+'k'}</span>` : '—';
const strong=s=>`<strong>${esc(s)}</strong>`;
const title=`<a href="${sourceUrl}" target="_blank" rel="noopener"><strong>U Cluj - CFR Cluj</strong></a><span class="score">2:0</span><span>${date}</span>`;
const ages=(n,d)=>` data-age-as-of="${d}"`;
const put=(r,label,content,attrs='')=>r.replace(new RegExp(`<td[^>]*data-label="${label}"[^>]*>[\\s\\S]*?</td>`),()=>cell(label,content,attrs));
const matchFile=file('All Seen Matches.html');
let matchHtml=fs.readFileSync(matchFile,'utf8');
const attrs={ 'match-id':id, 'source-url':sourceUrl, attendance, 'attendance-known':1,'away-team':'cfr cluj',competition,country:'romania',
  date:Date.parse(date),'goals':2,'goal-difference':2,'home-team':'u cluj',location:'domestic',season,'sheet-total':total,
  stadium:'cluj arena','strongest-historical':16600000,teams:'u cluj cfr cluj','home-club-id':home,'away-club-id':away,'h2h-home':home,'h2h-away':away};
const mvAttrs=` data-cutoff="${cutoff}" data-source-url="${cutoffUrl}"`;
const matchRow='<tr '+Object.entries(attrs).map(([k,v])=>`data-${k}="${esc(v)}"`).join(' ')+'>'+[
  cell('Mérkőzés / eredmény',title),cell('Nézőszám',`<strong class="value">${attendance.toLocaleString('hu-HU',{useGrouping:'always'})}</strong>`,` data-source-url="${attendanceSourceUrl}"`),cell('Meccsnapi összérték',val(total),` data-source-url="${lineupUrl}"`),
  ...[['Hazai',16600000],['Vendég',13850000]].flatMap(([side,n])=>['akkori','jelenlegi'].map(t=>cell(`${side} ${t} MV`,val(n),mvAttrs))),
  cell('Verseny',strong(competition)),cell('Szezon',strong(season)),cell('Forduló / fázis / meccsnap',strong(round)),
  cell('Stadion / város / ország',strong('Cluj Arena')+'<span>Cluj-Napoca · Romania</span>')
].join('\n')+'</tr>';
matchHtml=matchHtml.replace(/<tr\b[^>]*data-match-id="4914697"[^>]*>[\s\S]*?<\/tr>\n?/g,'')
  .replace('<tbody id="rows">','<tbody id="rows">\n'+matchRow);
writeGenerated(matchFile,matchHtml);

for (const name of ['All Players Seen Live.html','Romanian Club-National Players Seen Live.html','TOP 5 players Seen Live.html','Capped Players Seen Live.html','Euro-WC Players Seen Live.html']) {
  const target=file(name), html=fs.readFileSync(target,'utf8'), body=html.match(/(<tbody[^>]*>)([\s\S]*?)(<\/tbody>)/);
  const rows=[...body[2].matchAll(/<tr\b[^>]*data-player-id="[^"]+"[^>]*>[\s\S]*?<\/tr>/g)].map(m=>m[0]).filter(r=>oldAttr(r,'data-match-id')!==id);
  const broad=/^(All Players|Romanian)/.test(name);
  for (const p of played) {
    const info=player.get(p.player), club=data.teams[p.team];
    let templates=rows.filter(r=>oldAttr(r,'data-player-id')===p.player);
    if (name.startsWith('Euro')) templates=[...new Map(templates.map(r=>[oldAttr(r,'data-tournament'),r])).values()];
    else templates=templates.slice(0,1);
    const fresh=!templates.length;
    if (fresh && broad) templates=[rows.find(r=>oldAttr(r,'data-player-id')==='935015')];
    for (let r of templates) {
      if (fresh) {
        r=put(r,'Játékos',`<a href="https://www.transfermarkt.com/-/profil/spieler/${p.player}" target="_blank" rel="noopener">${strong(info.name)}</a><span>ID: ${p.player}</span>`);
        r=put(r,'Nemzetiség',strong(info.nationality));
        for (const label of ['All-time Peak MV','Peak MV klub','Életkor a Peak MV-nél']) r=put(r,label,'—');
        r=put(r,'Mostani klub / státusz',strong(club)); r=put(r,'Jelenlegi MV',val(p.value));
        for (const [k,v] of Object.entries({'player-id':p.player,player:info.name,nationality:info.nationality,'peak':0,'current-mv':p.value})) r=setAttr(r,'data-'+k,v);
      }
      for (const [k,v] of Object.entries({'match-id':id,competition,season,round,date,year:2026,'h2h-home':home,'h2h-away':away,'seen-mv':p.value??0})) r=setAttr(r,'data-'+k,v);
      for(const k of ['club','seen-club','seen-team','club-at-match']) if(oldAttr(r,'data-'+k)) r=setAttr(r,'data-'+k,club);
      for(const label of ['Látott csapat','Látáskori román csapat','Látáskori klub','Látáskor klub']) r=put(r,label,strong(club));
      for(const label of ['Látáskori MV','Látáskor MV']) r=put(r,label,val(p.value),` data-source-url="${lineupUrl}"`);
      r=put(r,'Látáskori életkor',strong(p.age+' év'),ages(p.age,date));
      r=put(r,'Jelenlegi életkor',strong(p.age+' év'),ages(p.age,date));
      if(p.player===tordai.id){
        const snapshot=d=>'<span>snapshot: '+d.split('-').reverse().join('/')+'</span>';
        const peak=tordai.peakValue, current=tordai.currentValue;
        const histSource=` data-source-url="${tordai.valueHistorySourceUrl}"`;
        r=setAttr(r,'data-peak',peak.amount);
        r=put(r,'Jelenlegi MV',val(current.amount)+snapshot(current.date),` data-source-url="${tordai.profileUrl}"`);
        r=put(r,'All-time Peak MV',val(peak.amount)+snapshot(peak.date),histSource);
        r=put(r,'Peak MV klub',strong(peak.club),histSource);
        r=put(r,'Életkor a Peak MV-nél',strong(peak.age+' év'),ages(peak.age,peak.date));
      }
      r=put(r,'Látott meccs / eredmény',title,' class="match-cell"');
      for(const [label,v] of [['Verseny',competition],['Szezon',season],['Forduló / fázis / meccsnap',round],['Forduló / fázis',round]]) r=put(r,label,strong(v));
      r=setAttr(r,'data-search',`${info.name} ${p.player} ${info.nationality} ${club} ${competition} ${season} ${round} ${date} U Cluj CFR Cluj`.toLocaleLowerCase('hu'));
      rows.push(r);
    }
  }
  if(broad) {
    const byPlayer = new Map(played.map(p=>[p.player,data.appearances.filter(a=>a.player===p.player)]));
    for(let i=0;i<rows.length;i++){
      const pid=oldAttr(rows[i],'data-player-id'), apps=byPlayer.get(pid);
      if(!apps) continue;
      const clubs=new Set(apps.map(a=>a.team)).size;
      rows[i]=setAttr(setAttr(rows[i],'data-appearance-count',apps.length),'data-team-count',clubs)
        .replace(/\d+ látott meccs/g,`${apps.length} látott meccs`).replace(/\d+ látott csapat/g,`${clubs} látott csapat`)
        .replace(/\d+ különböző látott klub/g,`${clubs} különböző látott klub`);
    }
  }
  writeGenerated(target,sortRowsByPeak(html.replace(body[0],body[1]+'\n'+rows.join('\n')+'\n'+body[3])));
  console.log(name,rows.filter(r=>oldAttr(r,'data-match-id')===id).length);
}
writeGenerated(dataFile,JSON.stringify(data,null,2)+'\n');
