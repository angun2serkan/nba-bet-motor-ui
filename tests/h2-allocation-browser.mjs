import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
import { allocationMethods } from '../src/h2Allocation.js';
import { number } from '../src/format.js';

const { chromium }=await import(pathToFileURL(process.env.PLAYWRIGHT_MODULE).href);
const base=process.env.ALLOCATION_UI_URL || 'http://127.0.0.1:5395';
const live=process.argv.includes('--live');
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_BIN});
const page=await browser.newPage({viewport:{width:1240,height:900}});
page.setDefaultTimeout(12000);
const requests=[], errors=[];
page.on('request',req=>requests.push(req.url()));
page.on('pageerror',err=>errors.push(err.message));
let checks=0;
function check(value,message){assert.ok(value,message);checks++;}

async function fixtures() {
  const id='8b1d4465-180b-40fd-bad4-abb2429b4630',methods=allocationMethods.map(id=>({id,label:id,formula:'H2 '+id}));
  const report={id,title:'R11 · Referans karşılaştırması',summary:'Dört sezonun ölçümleri.',reportType:'h2_minutes_allocation',methods,
    settings:{alpha:.75,minHistoryGames:5,historyWindow:10,benchPriorSeconds:120},
    scope:{seasons:[2023,2024,2025,2026],eligibleGames:3,commonGames:2,commonTeamGames:4,commonPlayerGames:20,firstScoredDate:'2023-01-01'},
    sources:{},sourceCounts:{b1:{insufficient_history_b0:2}}};
  const models=methods.map(({id},i)=>({id,rawMaeSeconds:175+i,allocatedMaeSeconds:171+i,allocationGainSeconds:4,gainVsB2Seconds:2-i,
    rawBiasSeconds:1,allocatedBiasSeconds:-2,allocationLow95Seconds:2,allocationHigh95Seconds:5,rawGainVsB2Seconds:i,low95VsB2Seconds:-2,high95VsB2Seconds:4}));
  const raw=Object.fromEntries(methods.map(m=>[m.id,1440.3])),allocated=Object.fromEntries(methods.map(m=>[m.id,1440]));
  const players=Array.from({length:5},(_,i)=>({season:2024,gameId:123,teamId:999,teamName:'Boston',playerName:'Oyuncu '+i,playerId:i+1,
    group:'starter',h1Seconds:1440,actualSeconds:1440,gameDate:'2023-11-12',forecast:{raw,allocated,sources:{b2:'blend'},historyGames:8,teamStatus:'ready'}}));
  await page.route('**/health/database',r=>r.fulfill({body:'Healthy'}));
  await page.route('**/api/**',r=>{
    const u=new URL(r.request().url()), q=u.searchParams, path=u.pathname, send=json=>r.fulfill({json});
    if (path==='/api/scraping/active-run') return send({run:null});
    if (path==='/api/models/h2-minutes/allocations' || path==='/api/reports')
      return send({page:+q.get('page'),pageSize:+q.get('pageSize'),total:1,items:[{id,title:report.title}]});
    if (path==='/api/reports/'+id) return send(report);
    if (path.endsWith('/slice')) { const season=+q.get('season'), group=q.get('group') || 'all',common=group==='unknown'?0:20;
      return send({reportId:id,season,group,metrics:{eligible:30,common,teamGames:common?4:0,games:common?2:0,methods:models,referenceCount:30,referenceOnly:models.slice(0,3),
        teamTotals:models.map(m=>({id:m.id,teamGames:4,rawBudgetMaeSeconds:30,rawMinSeconds:6850,rawMaxSeconds:7400,allocatedBudgetMaeSeconds:0}))}});
    }
    if (path.endsWith('/players')) {
      const rows=players.filter(p=>!q.get('search') || p.playerName===q.get('search'));
      return send({reportId:id,total:rows.length,page:+q.get('page'),pageSize:+q.get('pageSize'),items:rows});
    }
    return r.fulfill({status:404,json:{}});
  });
}

try{
  if(!live)await fixtures();
  await page.goto(base+'/#/models/h2-minutes');
  const workspace=page.getByRole('region',{name:'R11 — Referanslar ve takım dakika dağıtımı'});
  await workspace.waitFor();
  check(!requests.some(u=>u.includes('/allocations')),'collapsed R11 fetches nothing');
  await workspace.getByLabel('R11 bölümünü aç').click();
  const list=workspace.getByRole('list',{name:'R11 raporları'});await list.waitFor();
  check(!requests.some(u=>u.includes('/slice?')),'title index avoids detail queries');
  await list.getByRole('button').first().click();
  let dialog=page.getByRole('dialog');
  const table=dialog.getByRole('table',{name:'Ortak oyuncu-maçlarda yedi yöntemin hatası'});
  await table.waitFor();
  check(await table.locator('tbody tr').count()===7,'seven methods');
  check(!requests.some(u=>u.includes('/players?')),'player search loads lazily');
  await dialog.getByLabel('Sezon',{exact:true}).selectOption('2024');
  const response=page.waitForResponse(r=>r.url().includes('/slice?') && r.url().includes('season=2024') && r.url().includes('group=starter'));
  await dialog.getByLabel('Oyuncu rolü',{exact:true}).selectOption('starter');
  const {metrics}=await (await response).json();
  const idx=metrics.methods.findIndex(m=>m.id==='b2'), b2=metrics.methods[idx];
  await table.waitFor(); check(await table.locator('tbody tr').nth(idx).locator('td').first().textContent()===number(b2.rawMaeSeconds),'B2 raw MAE follows filters');
  check(await table.locator('tbody tr').nth(idx).locator('td').nth(1).textContent()===number(b2.allocatedMaeSeconds),'allocated B2 follows filters');
  await dialog.getByText('Hata yönü ve kazanım belirsizliği',{exact:true}).click();
  check(await dialog.getByRole('table',{name:'Dağıtımın imzalı hatası ve kazanım aralıkları'}).locator('tbody tr').count()===7,'paired uncertainty');
  await dialog.getByText('Takım bütçesi kontrolü',{exact:true}).click();
  check(await dialog.getByRole('table',{name:'Takımların 120 dakika bütçesinden sapması'}).locator('tbody tr').count()===7,'team budget checks for all methods');
  await dialog.getByText('Referans üretilebilen tüm takım-maçlar',{exact:true}).click();
  check(await dialog.getByRole('table',{name:'Referansların tam kapsamındaki sonuçlar'}).locator('tbody tr').count()===3,'separate broader baseline coverage');
  await dialog.getByText('Formüller, geçmiş kullanımı ve kapsam',{exact:true}).click();
  check(await dialog.locator('.r11-formulas dd').count()===7,'method definitions');
  await dialog.getByText('Oyuncu tahminleri ve takım kadrosu',{exact:true}).click();
  const rows=dialog.getByRole('table',{name:'Oyuncuların ham ve dağıtılmış H2 tahminleri'});
  await rows.waitFor();
  const firstPlayer=await rows.locator('tbody tr').first().locator('th').textContent();
  await dialog.getByLabel('Oyuncu adı veya kimliği').fill(firstPlayer);
  const result=page.waitForResponse(r=>new URL(r.url()).pathname.endsWith('/players') && new URL(r.url()).searchParams.get('search')===firstPlayer);
  await dialog.getByRole('button',{name:'Ara',exact:true}).click();
  const playerResult=await (await result).json();
  await rows.waitFor(); check(playerResult.total>0 && (await rows.locator('tbody tr').first().textContent()).includes(firstPlayer),'searched player archive');
  const csv=new URL(await dialog.getByText('Seçili oyuncu kayıtlarını CSV indir').getAttribute('href'),base);
  check(csv.searchParams.get('search')===firstPlayer && csv.pathname.endsWith('.csv'),'CSV respects same search');
  const roster=page.waitForResponse(r=>new URL(r.url()).pathname.endsWith('/players') && new URL(r.url()).searchParams.has('teamId'));
  await rows.getByRole('button').first().click();
  const team=await (await roster).json();await rows.waitFor();
  check(team.total===await rows.locator('tbody tr').count(),'full team shown after selecting one searched player');
  check(team.items.every(r=>r.teamId===team.items[0].teamId && r.gameId===team.items[0].gameId),'focused team matches game and team');
  if (live) {
    const teamCsv=new URL(await dialog.getByText('Seçili oyuncu kayıtlarını CSV indir').getAttribute('href'),base);
    const response=await page.request.get(teamCsv.href);
    const text=(await response.text()).trim().split(/\r?\n/);
    check(response.ok() && response.headers()['content-type'].includes('text/csv'),'filtered CSV download returned');
    check(text[0].includes('b2RawSeconds,b2AllocatedSeconds') && text.length===team.total+1,'seven-model CSV contains complete selected team only');
  }
  const allocatedTeam=dialog.locator('dt').filter({hasText:/^Takım · dağıtılmış H2$/}).locator('..').locator('dd');
  check(await allocatedTeam.textContent()==='120:00','whole roster projects to 120:00');
  await dialog.getByLabel('Oyuncu tablosunda yöntem').selectOption('ridge');
  await dialog.getByRole('button',{name:'Oyuncu listesine dön'}).click();
  await dialog.getByLabel('Oyuncu rolü',{exact:true}).selectOption('unknown');
  await dialog.getByText('Bu seçimde yedi yöntemi karşılaştırmak için ortak oyuncu-maç bulunmuyor.').waitFor();
  await dialog.getByText('Bu raporu Reports’ta aç').click();
  await page.waitForURL('**/#/reports?reportId=*');dialog=page.getByRole('dialog');
  await dialog.getByRole('table',{name:'Ortak oyuncu-maçlarda yedi yöntemin hatası'}).waitFor();
  check((await dialog.getByRole('heading',{level:2}).textContent()).includes('R11'),'Reports deep link opens R11 modal');
  await page.setViewportSize({width:390,height:844});
  check(await dialog.evaluate(el=>el.getBoundingClientRect().width<=window.innerWidth),'mobile modal fits screen');
  check(!errors.length,errors.join('\n'));
  console.log(JSON.stringify({mode:live?'live':'fixture',checks}));
} finally {await browser.close();}
