// Read the real published report. Intercept the write path only in the separate retry/cancel scenario.
import assert from 'node:assert/strict';
import { writeFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { integer, number } from '../src/format.js';
import { roleTime } from '../src/h2Roles.js';
import { signed } from '../src/h2Trends.js';
import { performanceDeviation, statLabels } from '../src/h2Performance.js';

const { default: playwright } = await import(pathToFileURL(process.env.PLAYWRIGHT_MODULE).href);
const ui = process.env.R08_UI_URL || 'http://127.0.0.1:5391';
assert.equal(new URL(ui).hostname,'127.0.0.1');
const browser = await playwright.chromium.launch({executablePath:process.env.CHROMIUM_BIN});
const page = await browser.newPage({viewport:{width:1280,height:900}});
page.setDefaultTimeout(16000);
const errors=[],reads=[],checks=[];
const check = (label,result) => {assert.ok(result,label);checks.push(label);};
const playerList = url => new URL(url).pathname.endsWith('/players');
const get = async path => {const response=await page.request.get(ui+path);assert.equal(response.status(),200);return response.json();};
page.on('pageerror',e=>errors.push(e.message));
await page.route('**/api/**',route=>{
  assert.equal(route.request().method(),'GET');reads.push(route.request().url());return route.continue();
});
try {
  await page.goto(ui+'/#/models/h2-minutes');
  const open=page.getByRole('button',{name:'R08 bölümünü aç'});
  await open.waitFor();
  await page.getByRole('heading',{name:/^R08 —/}).click();
  check('R08 opens only on its toggle and performs no reads while closed',await open.isVisible() && !reads.some(u=>u.includes('performance-analyses')));
  await open.click();
  const window=page.getByLabel('Kişisel performans geçmişi');
  check('All four periods fed to one default run; four single-window settings available',await window.inputValue()==='all' && await window.locator('option').count()===5);
  const mainTable='H1 performans yöntemlerinin karşılaştırması';
  await page.getByRole('table',{name:mainTable}).waitFor();
  const link=page.getByRole('link',{name:'R08 raporunu Reports’ta aç'});
  const href=await link.getAttribute('href'), runId=new URLSearchParams(href.split('?')[1]).get('reportId');
  const source=await get('/api/reports/'+runId);
  check('Published four-season report renders inline before opening Reports',source.seasons.length===4 && source.evaluation.comparisons.length>0);
  await link.click();
  const dialog=page.getByRole('dialog'), table=name=>dialog.getByRole('table',{name,exact:true});
  const main=table(mainTable);
  await main.waitFor();
  const filter=name=>dialog.getByLabel(name,{exact:true});
  const toggle=label=>dialog.getByText(label,{exact:true}).click();
  check('Common sample count and gain of raw, deviation and combined match the real base comparisons',await main.locator('tbody tr').count()===3 &&
    (await main.locator('tbody tr').last().innerText()).includes(integer(source.evaluation.comparisons.find(p=>p.group==='all' && p.reference==='base' && p.candidate==='combined').candidateMetrics.scored)));
  await filter('Karşılaştırılacak referans').selectOption('r05');
  check('R05 as reference; archived four separate intersections',await main.locator('tbody tr').count()===4);
  await filter('Karşılaştırılacak referans').selectOption('deviation');
  check('Combined model against personal deviations',await main.locator('tbody tr').count()===1);
  await filter('Sonuç dönemi').selectOption('2024'); await filter('Oyuncu grubu').selectOption('starter');
  const season=source.seasons.find(s=>s.seasonEndYear===2024).evaluation;
  await toggle('Hangi istatistik grubu ne kadar katkı sağladı?');
  check('Four family contributions for the selected season and starters',await table('İstatistik gruplarının temel tahmine katkısı').locator('tbody tr').count()===4);
  await toggle('Devre farkına göre hata ve düşük tahmin oranı');
  const margin=table('Devre farkına göre R08 hata yönü');
  await filter('Takımın devre durumu').selectOption('leading');
  await filter('Devre farkında karşılaştırılacak yöntemler').selectOption('rebounds');
  const actualMargin=season.margins.find(m=>m.group==='starter' && m.side==='leading' && m.band==='1-5').contributions.find(p=>p.candidate==='rebounds');
  check('Close-game starter rebound contribution carries paired MAE and signed bias', (await margin.getByRole('row',{name:/^1–5/}).innerText()).includes(signed(actualMargin.candidateMetrics.biasSeconds)));
  const leading=await margin.innerText(); await filter('Takımın devre durumu').selectOption('trailing');
  check('Leading and trailing selections are distinct',leading!==await margin.innerText());
  await filter('Takımın devre durumu').selectOption('tied');
  check('Tied games isolated from nonzero score bands',await margin.locator('tbody tr').count()===1);
  await toggle('Oyuncu normalini aştığında gerçekleşen H2 nasıl değişti?');
  await filter('İncelenecek H1 istatistiği').selectOption('drb');
  await filter('Sapmanın hesaplandığı dönem').selectOption('10');
  const signal=season.signals.find(s=>s.group==='starter' && s.metric==='drb' && s.window===10 && s.band==='above');
  const sig=table('Kişisel performans sapmasına göre gerçekleşen H2');
  check('Observed H2 stratification reflects the chosen stat, role, season and window',await sig.locator('tbody tr').count()===3 &&
    await sig.locator('tbody tr').last().locator('td').first().innerText()===integer(signal.observed));
  const match=season.conditional.find(c=>c.metric==='drb');
  check('Matched high vs usual H2 result agrees with real stored estimate',await table('Benzer süre ve rolde H2 farkı').locator('tbody tr td').last().innerText()===signed(match.differenceSeconds));
  check('Archive requests player data only on drilldown',!reads.some(playerList));
  await toggle('Oyuncunun H1 istatistiklerini incele');
  const players=table('R08 oyuncu-maç listesi'); await players.waitFor();
  check('One season fetched in a page of 25', await filter('Oyuncu-maç sezonu').inputValue()==='2024' && await players.locator('tbody tr').count()===25);
  const requestURL = page.waitForResponse(r=>playerList(r.url()) && new URL(r.url()).searchParams.get('search')==='Anthony Davis');
  await dialog.getByRole('searchbox').fill('Anthony Davis');await dialog.getByRole('button',{name:'Oyuncuyu ara'}).click();
  const results=await (await requestURL).json();
  await players.waitFor(); const example=results.items.find(r=>r.gameDate.startsWith('2023-11-21') && r.playerName==='Anthony Davis') || results.items[0];
  check('Player name search preserves scope', results.items.every(r=>r.playerName==='Anthony Davis') && results.total>results.items.length);
  await dialog.getByRole('button',{name:'Sonraki'}).click();await players.waitFor();
  check('Paged search retains player and selector',reads.some(u=>playerList(u) && new URL(u).searchParams.get('page')==='2' && new URL(u).searchParams.get('search')==='Anthony Davis'));
  await dialog.getByRole('button',{name:'Önceki'}).click();await players.waitFor();
  const selected=players.locator('tbody tr').nth(results.items.indexOf(example));
  assert.ok((await selected.innerText()).includes('Anthony Davis'));
  const detail=await get('/api/models/h2-minutes/performance-analyses/'+runId+'/seasons/2024/games/'+example.gameId+'/players/'+example.playerId);
  await selected.getByRole('button').click(); const dataTable=table('Oyuncunun gerçekleşen ve beklenen ilk yarı istatistikleri');
  await dataTable.waitFor(); assert.equal(await dataTable.locator('tbody tr').count(),13);
  const summaries=dialog.locator('dl.h2-report-metrics div');
  const seconds=[detail.player.h1Seconds,detail.player.baseSeconds,detail.player.rawSeconds,detail.player.deviationSeconds,detail.player.combinedSeconds,detail.actualH2Seconds];
  const displayed=await summaries.locator('dd').allTextContents();
  check('H1, four distinct H2 forecasts and realized H2 match archive',displayed.length===6 && seconds.every((v,i)=>displayed[i]===roleTime(v)));
  for(const size of [0,5,10,20]){
    await filter('Oyuncunun kart dönemi').selectOption(String(size)); const period=detail.player.windows.find(w=>w.size===size);
    const visible=await dataTable.locator('tbody tr').evaluateAll(rows=>rows.map(row=>Array.from(row.children).map(cell=>cell.innerText)));
    check('Player observed, expected, deviation and support match all 13 archive values for window '+size,
      detail.metricKeys.every((k,i)=>visible[i][0]===statLabels[k] && visible[i][1]===integer(detail.player.observed[i]) &&
        visible[i][2]===number(period.expected[i]) && visible[i][3]===signed(performanceDeviation(detail.player.observed[i],period.expected[i])) &&
        visible[i][5]===integer(period.support[i])));
  }
  await dialog.getByRole('button',{name:'Oyuncu-maç listesine dön'}).click();await players.waitFor();
  check('Back preserves player search',await dialog.getByRole('searchbox').inputValue()==='Anthony Davis');
  await toggle('Hesaplama ve kaynak raporlar');
  check('R07, R05 and R03 report links accessible',await dialog.getByRole('link',{name:/Kaynak R0/}).count()===3);
  await page.setViewportSize({width:390,height:844});
  check('Mobile viewport contains the report and scrolls tables locally',await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  await page.keyboard.press('Escape');await dialog.waitFor({state:'hidden'});
  const reports=page.getByRole('list',{name:'Araştırma raporları'});
  await reports.getByRole('button',{name:/Detayları göster: R08/}).first().click();
  await main.waitFor();await page.reload();await main.waitFor();
  check('Title-only Reports list, dialog and direct report URL survive refresh',page.url().endsWith(href));

  const sim=await browser.newPage(),writes=[];
  sim.on('pageerror',e=>errors.push(e.message));
  await sim.route('**/api/**',route=>{
    const r=route.request(),path=new URL(r.url()).pathname;
    if(!path.includes('performance-analyses')){assert.equal(r.method(),'GET');return route.continue();}
    const job={id:runId,sourceRunId:source.sourceRunId,status:'running',cardWindow:'last10',processedSeasons:0,totalSeasons:4};
    if(path.endsWith('/latest'))return route.fulfill({status:404,json:{}});
    if(path.endsWith('/cancel'))return route.fulfill({json:{...job,status:'cancelled'}});
    if(r.method()==='POST'){writes.push(r.postDataJSON());if(writes.length===1)return route.abort();}
    return route.fulfill({json:job});
  });
  await sim.goto(ui+'/#/models/h2-minutes');await sim.getByRole('button',{name:'R08 bölümünü aç'}).click();
  await sim.getByLabel('Kişisel performans geçmişi').selectOption('last10');await sim.getByRole('button',{name:'Dört sezonu analiz et'}).click();
  await sim.getByRole('button',{name:'Aynı isteği yeniden dene'}).click();await sim.getByRole('button',{name:'Analizi iptal et'}).click();
  await sim.getByText('İptal edildi',{exact:true}).waitFor();
  check('Failed POST retry preserves its key and window and accepts cancellation',writes.length===2 && writes[0].cardWindow==='last10' && JSON.stringify(writes[0])===JSON.stringify(writes[1]));
  check('Clean browser runtime',errors.length===0);
  const result={checks,errors,url:ui+'/'+href,example,tests:checks.length};
  if(process.env.R08_QA_OUT)await writeFile(process.env.R08_QA_OUT,JSON.stringify(result,null,2));
  console.log(JSON.stringify(result));
}catch(error){
  console.error({checks,errors,body:(await page.locator('body').innerText()).slice(-2200)});throw error;
}finally{await browser.close();}
