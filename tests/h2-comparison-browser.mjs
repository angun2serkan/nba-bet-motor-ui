// A completed fixture allows exercising archived reports and read-only filters while a real daily run is still in progress.
import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
import { ratio, integer, percent } from '../src/format.js';
import { h2ModelNames } from '../src/h2TestDefinitions.js';
const { chromium }=await import(pathToFileURL(process.env.PLAYWRIGHT_MODULE).href);
const ui=process.env.COMPARISON_UI_URL || 'http://127.0.0.1:5392';
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_BIN});
const page=await browser.newPage({viewport:{width:1280,height:880}});
page.setDefaultTimeout(14000);
const id='2a184b03-7fb9-4ae4-b8f5-b73ee6c66fc2', eid='2a184b03-7fb9-4ae4-b8f5-b73ee6c66fc3', nextId='2a184b03-7fb9-4ae4-b8f5-b73ee6c66fc4';
const now='2026-11-16T12:00:00Z', models=['ridge','random_forest','catboost','ebm'];
const job={id,title:'Dört sezon karşılaştırması',status:'completed',createdAt:now,daysCompleted:100,settings:{parameters:{ridge:{alpha:1}}}};
const r09Id='2a184b03-7fb9-4ae4-b8f5-b73ee6c66fc5', r09Report='2a184b03-7fb9-4ae4-b8f5-b73ee6c66fc6';
const r09Job={...job,id:r09Id,title:'R09 devre farkı',scope:'R09',stepKeys:['R09']};
const variants={R04:['history','h1'],R05:['base','trend','context','transfer'],R06:['base','deviation','quarters'],R07:['base','linear','categories','quarters'],R08:['base','raw','deviation','combined','shooting']};
const ids=Object.keys(variants);
variants.R09=['base','margin','role_margin','q4'];
const runPath='/api/models/h2-minutes/comparisons';
const reads=[],writes=[],errors=[];
page.on('pageerror',e=>errors.push(e.message));
function metric(model,index){return {model,maeSeconds:180+index,biasSeconds:1,rmseSeconds:220,coverage:400,baseMaeSeconds:184,gainSeconds:4-index,low95Seconds:3-index,high95Seconds:5-index,experimentReportId:eid};}
function result(params) {
  const step=params.get('step') || 'R08',variant=params.get('variant') || ({R04:'h1',R05:'transfer',R06:'quarters',R07:'quarters',R08:'combined',R09:'q4'})[step];
  const total=params.get('side') ? 113 : 310;
  const modelRows=models.map(metric);
  if (step==='R09') for(const row of modelRows) {
    const cohort={count:20,maeSeconds:210,biasSeconds:-145,under180Count:9,under180Rate:.45,baseUnder180Count:10,baseUnder180Rate:.5,baseMaeSeconds:212};
    Object.assign(row,{experimentReportId:r09Report,previousVariant:variants.R09[variants.R09.indexOf(variant)-1],previousMaeSeconds:183,incrementalGainSeconds:2,
      longMinutes:{actual18Plus:cohort,baseline18Plus:{...cohort,count:30,under180Count:3,under180Rate:.1}}});
  }
  return {step,variant,variants:variants[step],baseline:variants[step][0],eligible:430,common:total,games:40,models:modelRows,references:[],
    narrative:step+' kapsamındaki '+total+' ortak oyuncu-maç incelendi.'};
}
async function fixture(route) {
  const req=route.request(),u=new URL(req.url()),p=u.pathname,send=data=>route.fulfill({json:data});
  if(req.method()==='POST') {
    writes.push({p,body:req.postDataJSON()});
    if(p===runPath) return send({...job,id:nextId,status:'queued'});
    throw Error('Unexpected write '+p);
  }
  reads.push(u.href);
  if(p==='/api/scraping/active-run') return send({run:null});
  if(p===runPath)return send({page:1,pageSize:25,total:1,items:[u.searchParams.get('scope')==='R09'?r09Job:job]});
  if(p===runPath+'/'+r09Id)return send(r09Job);
  if(p===runPath+'/'+nextId)return send({...job,id:nextId,status:'queued',scope:writes.at(-1)?.body.scope});
  if(p===runPath+'/'+id)return send(job);
  if(p.endsWith('/summary'))return send(result(u.searchParams));
  if(p.endsWith('/breakdown')) {
    const rows=keys=>keys.flatMap(key=>models.map((model,i)=>({key,model,common:50,maeSeconds:160+i,biasSeconds:5*i})));
    return send({steps:rows(ids),seasons:rows([2023,2024,2025,2026]),roles:rows(['starter','bench_zero']).flatMap(r=>['1-5','21+'].map(band=>({...r,band})))});
  }
  if(p.endsWith('/players'))return send({page:1,pageSize:25,total:1,items:[{gameId:1433,playerId:34,playerName:'Anthony Davis',day:'2023-11-21',group:'starter',margin:21,h1Seconds:1136,actualSeconds:615,predictions:{ridge:1100,random_forest:1000,catboost:900,ebm:800}}]});
  if(p==='/api/reports')return send({page:1,pageSize:25,total:2,items:[{id,title:job.title},{id:eid,title:'R08 CatBoost'}]});
  if(p==='/api/reports/'+id)return send({id,runId:id,title:job.title,createdAt:now,status:'completed',reportType:'h2_model_comparison',metrics:result(new URLSearchParams()),studyResults:ids.map(step=>result(new URLSearchParams({step})))});
  if(p==='/api/reports/'+eid)return send({id:eid,runId:id,title:'R08 CatBoost',createdAt:now,status:'completed',reportType:'h2_model_experiment',step:'R08',variant:'combined',model:'catboost',metrics:result(new URLSearchParams())});
  if(p==='/api/reports/'+r09Id){
    const main=result(new URLSearchParams({step:'R09'}));
    return send({...r09Job,runId:r09Id,reportType:'h2_model_comparison',metrics:main,studyResults:[main],variantResults:variants.R09.map(variant=>result(new URLSearchParams({step:'R09',variant})))});
  }
  if(p==='/api/reports/'+r09Report)return send({...r09Job,id:r09Report,runId:r09Id,title:'R09 EBM Q4',reportType:'h2_model_experiment',step:'R09',variant:'q4',model:'ebm',metrics:result(new URLSearchParams({step:'R09'}))});
  return route.fulfill({status:404,json:{}});
}
let checks=0;
const check=(value,label)=>{assert.ok(value,label);checks++;};
async function runFixture() {
  await page.route('**/health/database',r=>r.fulfill({body:'Healthy'}));
  await page.route('**/api/**',fixture);
  await page.goto(ui+'/#/models/h2-minutes/comparisons?runId='+id+'&step=R08');
  const main=page.locator('.compare-page');
  await main.getByText('R08 kapsamındaki 310 ortak oyuncu-maç incelendi.').waitFor();
  check(await main.locator('figure').count()===2,'two overview charts');
  check(!reads.some(u=>u.includes('/players')||u.includes('/breakdown')),'deep data lazy');
  await main.getByLabel('Takımın devre durumu').selectOption('leading');
  await main.getByText('R08 kapsamındaki 113 ortak oyuncu-maç incelendi.').waitFor();
  check(page.url().includes('side=leading'),'filter preserved in URL');
  await main.getByLabel('Deney girdileri').selectOption('raw');
  await main.getByLabel('Deney girdileri').waitFor();
  await main.getByText('Sayısal sonuçlar ve model kapsamı').click();
  check(await main.getByRole('table',{name:'Dört modelin sayısal sonuçları'}).locator('tbody tr').count()===4,'four exact rows');
  await main.getByText('Araştırma, sezon ve oyuncu gruplarını incele').click();
  await main.getByRole('table',{name:'Rol ve devre farkına göre hata yönü'}).waitFor();
  check(await main.getByRole('table',{name:'Sezonlara göre MAE (sn)'}).locator('tbody tr').count()===4,'season comparisons');
  await main.getByText('Oyuncu-maç tahminlerini incele').click();
  await main.getByText('Anthony Davis').waitFor();
  check(await main.getByRole('table',{name:'Oyuncu-maç tahminleri'}).getByText('10:15',{exact:true}).isVisible(),'observed H2 in player drilldown');
  check(writes.length===0,'filter interactions never train');
  await main.getByRole('link',{name:'Karşılaştırma raporunu aç'}).click();
  const dialog=page.getByRole('dialog');
  await dialog.locator('figure').first().waitFor();
  check(await dialog.locator('figure').count()===2,'archive opens with metrics');
  await dialog.getByLabel('Rapordaki araştırma').selectOption('R05');
  check(await dialog.getByText('R05 kapsamındaki 310 ortak oyuncu-maç incelendi.').isVisible(),'archive includes all step summaries');
  await page.goto(ui+'/#/reports?reportId='+eid); await dialog.getByText('R08 CatBoost',{exact:true}).first().waitFor();
  check(await dialog.locator('figure').first().getByText('CatBoost',{exact:true}).isVisible(),'individual archived model');
  await dialog.getByRole('link',{name:'Model Karşılaştırma sayfasında incele'}).click();
  await main.getByText('Yeni karşılaştırma başlat').click();
  await main.getByRole('spinbutton',{name:'Ridge Ceza katsayısı'}).fill('2');
  await main.getByRole('button',{name:'Dört model için çalışmayı başlat'}).click();
  await main.getByText('Sırada',{exact:true}).waitFor();
  check(writes.length===1 && writes[0].body.parameters.ridge.alpha===2 && writes[0].body.idempotencyKey,'one explicit launch with settings');
  await page.goto(ui+'/#/models/h2-minutes');
  const toggle=page.getByRole('button',{name:'R09 bölümünü aç'}), workspace=page.locator('#h2-r09-content');
  await toggle.waitFor();
  await page.getByRole('heading',{name:/^R09 —/}).click();
  check(await toggle.isVisible() && !reads.some(url=>new URL(url).searchParams.get('scope')==='R09'),'R09 reads only when opened via button');
  await toggle.click();
  const longTable=workspace.getByRole('table',{name:'18 dakika grubunda en az 3 dakika eksik tahminler'});
  await longTable.waitFor();
  check(await longTable.locator('tbody tr').count()===4 && (await longTable.locator('tbody tr').first().innerText()).includes('45%'),'actual-cohort misses per model');
  await workspace.getByLabel('18 dakika ölçütü').selectOption('baseline18Plus');
  check((await longTable.locator('tbody tr').first().innerText()).includes('10%'),'frozen pregame-outcome-independent denominator');
  await workspace.getByText('Dört girdi sürümünü karşılaştır').click();
  const variantsTable=workspace.getByRole('table',{name:'Dört R09 girdi sürümünün karşılaştırması'});
  await variantsTable.waitFor();
  check(await variantsTable.locator('tbody tr').count()===4,'all four cumulative feature sets presented');
  await workspace.getByRole('link',{name:'Karşılaştırma raporunu aç'}).click();
  const reportTable=dialog.getByRole('table',{name:'18 dakika grubunda en az 3 dakika eksik tahminler'});
  await reportTable.waitFor();
  await dialog.getByLabel('Rapordaki girdi sürümü').selectOption('role_margin');
  await dialog.getByLabel('Takımın devre durumu').selectOption('trailing');
  await dialog.getByText('R09 kapsamındaki 113 ortak oyuncu-maç incelendi.').waitFor();
  check(await reportTable.locator('tbody tr').count()===4,'signed-side and variant filters in archived R09 modal');
  await dialog.getByRole('link',{name:'Model Karşılaştırma sayfasında incele'}).click();
  await main.getByLabel('Deney girdileri').waitFor();
  check(await main.getByLabel('Deney girdileri').inputValue()==='role_margin' && await main.getByLabel('Takımın devre durumu').inputValue()==='trailing','report filters retained at drilldown');
  await main.getByText('Oyuncu-maç tahminlerini incele').click();
  await main.getByLabel('İncelenecek tahminler').selectOption('catboost');
  await main.getByRole('table',{name:'Oyuncu-maç tahminleri'}).waitFor();
  check(reads.some(url=>new URL(url).searchParams.get('underModel')==='catboost'),'per-player underprediction drilldown filter');
  await page.goto(ui+'/#/reports?reportId='+r09Report);
  await reportTable.waitFor();
  check(await reportTable.locator('tbody tr').count()===1 && (await reportTable.innerText()).includes('EBM'),'individual archived R09 report');
  await dialog.getByRole('link',{name:'Model Karşılaştırma sayfasında incele'}).click();
  await main.getByText('Yeni karşılaştırma başlat').click();
  await main.getByRole('button',{name:'Dört model için çalışmayı başlat'}).click();
  await main.getByText('Sırada',{exact:true}).waitFor();
  check(writes.length===2 && writes[1].body.scope==='R09' && writes[1].body.idempotencyKey,'explicit R09-scoped launch');
  await page.setViewportSize({width:390,height:844});
  await page.goto(ui+'/#/models/h2-minutes/comparisons?runId='+id);
  await main.locator('figure').first().waitFor();
  check(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth),'no mobile overflow');
  await page.route('**/api/models/h2-minutes/comparisons?**',r=>r.fulfill({json:{items:[job],total:1,page:1,pageSize:25}}));
  await main.getByLabel('Araştırma kapsamı').selectOption('R09');
  await main.getByText('Bağlı backend R09 çalışmalarını desteklemiyor.',{exact:false}).waitFor();
  await main.getByText('Yeni karşılaştırma başlat').click();
  check(await main.getByRole('button',{name:'Dört model için çalışmayı başlat'}).isDisabled() && !(await main.locator('figure').count()),'an old unscoped API cannot display or launch a legacy run as R09');
  check(!errors.length,'no browser exceptions: '+errors.join(', '));
  console.log(checks+' comparison browser checks passed');
}

async function runLive() {
  const get = async path => {
    const res=await page.request.get(ui+path);
    assert.equal(res.status(),200,await res.text());
    return res.json();
  };
  const list=await get(runPath+'?page=1&pageSize=25&scope=R04-R08');
  const run=process.env.COMPARISON_RUN_ID || list.items.find(row=>row.status==='completed')?.id;
  assert.ok(run,'Use COMPARISON_RUN_ID to select a completed four-season comparison.');
  const published=await get('/api/reports/'+run);
  check(published.runId===run && published.studyResults?.length===5,'five archived steps');
  await page.route('**/api/**',route=>{
    assert.equal(route.request().method(),'GET');
    return route.continue();
  });
  await page.goto(ui+'/#/reports?reportId='+run);
  const dialog=page.getByRole('dialog');
  for(const data of published.studyResults) {
    await dialog.getByLabel('Rapordaki araştırma').selectOption(data.step);
    check(await dialog.getByText(data.narrative,{exact:true}).isVisible(),'report narrative '+data.step);
    const bars=dialog.locator('figure').first();
    for(const model of data.models)
      check(await bars.locator('li').filter({hasText:h2ModelNames[model.model]}).getByText(ratio(model.maeSeconds),{exact:true}).isVisible(),'reported model MAE '+data.step);
  }
  await dialog.getByLabel('Rapordaki araştırma').selectOption('R08');
  await dialog.getByRole('link',{name:'Model Karşılaştırma sayfasında incele'}).click();
  const main=page.locator('.compare-page');
  await main.getByLabel('Deney girdileri').selectOption('raw');
  await main.getByLabel('Oyuncu grubu',{exact:true}).selectOption('starter');
  await main.getByLabel('Takımın devre durumu').selectOption('leading');
  await main.getByLabel('Devre farkı',{exact:true}).selectOption('1-5');
  const summary=await get(runPath+'/'+run+'/summary?step=R08&variant=raw&group=starter&side=leading&band=1-5');
  await main.getByText(summary.narrative,{exact:true}).waitFor();
  check((await main.locator('.compare-counts').innerText()).includes(integer(summary.common)),'real common denominator');
  await main.getByText('Araştırma, sezon ve oyuncu gruplarını incele').click();
  await main.getByRole('table',{name:'Rol ve devre farkına göre hata yönü'}).waitFor();
  check(await main.getByRole('table',{name:'Sezonlara göre MAE (sn)'}).locator('tbody tr').count()===4,'four seasons');
  await main.getByText('Oyuncu-maç tahminlerini incele').click();
  await main.getByRole('table',{name:'Oyuncu-maç tahminleri'}).waitFor();
  await main.getByLabel('Oyuncu adı veya kimliği').fill('Anthony Davis');
  await main.getByRole('button',{name:'Ara',exact:true}).click();
  await main.getByRole('table',{name:'Oyuncu-maç tahminleri'}).getByText('Anthony Davis',{exact:true}).first().waitFor();
  await main.getByText('Sayısal sonuçlar ve model kapsamı').click();
  await main.getByRole('table',{name:'Dört modelin sayısal sonuçları'}).getByRole('link',{name:'Ridge',exact:true}).click();
  await dialog.locator('figure').first().waitFor();
  check(await dialog.locator('figure').first().locator('li').count()===1,'one report per learner and variant');
  check(!errors.length,'no browser exceptions');
  console.log(checks+' real archive checks passed for '+run);
}

async function runLiveR09() {
  const get=async path=>{
    const response=await page.request.get(ui+path);
    assert.equal(response.status(),200,await response.text());
    return response.json();
  };
  const list=await get(runPath+'?page=1&pageSize=25&scope=R09');
  const run=process.env.COMPARISON_RUN_ID || list.items.find(row=>row.status==='completed')?.id;
  assert.ok(run);
  const report=await get('/api/reports/'+run);
  check(report.variantResults.map(row=>row.variant).join(',')==='base,margin,role_margin,q4','published variants');
  await page.route('**/api/**',route=>{
    assert.equal(route.request().method(),'GET');
    return route.continue();
  });
  await page.goto(ui+'/#/models/h2-minutes');
  await page.getByRole('button',{name:'R09 bölümünü aç'}).click();
  const workspace=page.locator('#h2-r09-content');
  await workspace.getByLabel('Kayıtlı çalışma').selectOption(run);
  const critical=scope=>scope.getByRole('table',{name:'18 dakika grubunda en az 3 dakika eksik tahminler'});
  async function verifyRows(scope,summary,cohort){
    const table=critical(scope);
    await table.waitFor();
    check(await table.locator('tbody tr').count()===summary.models.length,'model count');
    for(const row of summary.models){
      const expected=row.longMinutes[cohort];
      const cells=table.getByRole('row').filter({has:page.getByRole('rowheader',{name:h2ModelNames[row.model],exact:true})}).getByRole('cell');
      assert.equal(await cells.nth(0).innerText(),integer(expected.count));
      assert.equal((await cells.nth(2).innerText()).replace(/\s+/g,' '),integer(expected.under180Count)+' ('+percent(expected.under180Rate)+')');
      assert.equal(await cells.nth(4).innerText(),ratio(expected.maeSeconds));
      checks+=3;
    }
  }
  await verifyRows(workspace,report.metrics,'actual18Plus');
  await workspace.getByLabel('18 dakika ölçütü').selectOption('baseline18Plus');
  await verifyRows(workspace,report.metrics,'baseline18Plus');
  await workspace.getByRole('link',{name:'Karşılaştırma raporunu aç'}).click();
  const dialog=page.getByRole('dialog');
  await verifyRows(dialog,report.metrics,'actual18Plus');
  await dialog.getByText('Dört girdi sürümünü karşılaştır').click();
  await dialog.getByLabel('Girdi karşılaştırmasındaki model').selectOption('catboost');
  const matrix=dialog.getByRole('table',{name:'Dört R09 girdi sürümünün karşılaştırması'});
  for(const [i,summary] of report.variantResults.entries()){
    const expected=summary.models.find(row=>row.model==='catboost');
    assert.equal(await matrix.locator('tbody tr').nth(i).getByRole('cell').nth(1).innerText(),ratio(expected.maeSeconds));
    checks++;
  }
  await dialog.getByLabel('Sezon',{exact:true}).selectOption('2025');
  await dialog.getByLabel('Oyuncu grubu',{exact:true}).selectOption('starter');
  await dialog.getByLabel('Takımın devre durumu').selectOption('leading');
  await dialog.getByLabel('Devre farkı',{exact:true}).selectOption('1-5');
  const filter='step=R09&variant=q4&season=2025&group=starter&side=leading&band=1-5';
  const selected=await get(runPath+'/'+run+'/summary?'+filter);
  await dialog.getByText(selected.narrative,{exact:true}).waitFor();
  await verifyRows(dialog,selected,'actual18Plus');
  await dialog.getByRole('link',{name:'Model Karşılaştırma sayfasında incele'}).click();
  const main=page.locator('.compare-page');
  await main.getByText(selected.narrative,{exact:true}).waitFor();
  await main.getByText('Oyuncu-maç tahminlerini incele').click();
  await main.getByLabel('İncelenecek tahminler').selectOption('ebm');
  const players=await get(runPath+'/'+run+'/players?'+filter+'&underModel=ebm&page=1&pageSize=25');
  check(players.total===selected.models.find(row=>row.model==='ebm').longMinutes.actual18Plus.under180Count
    && players.items.every(row=>row.actualSeconds>=1080 && row.actualSeconds-row.predictions.ebm>=180),'individual misses match cohort and aggregate denominator');
  const playerTable=main.getByRole('table',{name:'Oyuncu-maç tahminleri'});
  await playerTable.getByRole('rowheader',{name:players.items[0].playerName,exact:true}).first().waitFor();
  await main.getByText('Sayısal sonuçlar ve model kapsamı').click();
  await main.getByRole('table',{name:'Dört modelin sayısal sonuçları'}).getByRole('link',{name:'EBM',exact:true}).click();
  await critical(dialog).waitFor();
  check(await critical(dialog).locator('tbody tr').count()===1,'archived R09 EBM report');
  await page.setViewportSize({width:390,height:844});
  check(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'R09 modal fits mobile viewport');
  check(!errors.length,'no browser exceptions: '+errors.join(', '));
  console.log(checks+' real R09 comparison checks passed for '+run);
}
try {
  if (process.argv.includes('--live-r09')) await runLiveR09();
  else if (process.argv.includes('--live')) await runLive();
  else await runFixture();
} finally {await browser.close();}
