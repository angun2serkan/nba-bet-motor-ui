// A completed fixture allows exercising archived reports and read-only filters while a real daily run is still in progress.
import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
import { ratio, integer } from '../src/format.js';
import { h2ModelNames } from '../src/h2TestDefinitions.js';
const { chromium }=await import(pathToFileURL(process.env.PLAYWRIGHT_MODULE).href);
const ui=process.env.COMPARISON_UI_URL || 'http://127.0.0.1:5392';
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_BIN});
const page=await browser.newPage({viewport:{width:1280,height:880}});
page.setDefaultTimeout(14000);
const id='2a184b03-7fb9-4ae4-b8f5-b73ee6c66fc2', eid='2a184b03-7fb9-4ae4-b8f5-b73ee6c66fc3', nextId='2a184b03-7fb9-4ae4-b8f5-b73ee6c66fc4';
const now='2026-11-16T12:00:00Z', models=['ridge','random_forest','catboost','ebm'];
const job={id,title:'Dört sezon karşılaştırması',status:'completed',createdAt:now,daysCompleted:100,settings:{parameters:{ridge:{alpha:1}}}};
const variants={R04:['history','h1'],R05:['base','trend','context','transfer'],R06:['base','deviation','quarters'],R07:['base','linear','categories','quarters'],R08:['base','raw','deviation','combined','shooting']};
const ids=Object.keys(variants);
const runPath='/api/models/h2-minutes/comparisons';
const reads=[],writes=[],errors=[];
page.on('pageerror',e=>errors.push(e.message));
function metric(model,index){return {model,maeSeconds:180+index,biasSeconds:1,rmseSeconds:220,coverage:400,baseMaeSeconds:184,gainSeconds:4-index,low95Seconds:3-index,high95Seconds:5-index,experimentReportId:eid};}
function result(params) {
  const step=params.get('step') || 'R08',variant=params.get('variant') || ({R04:'h1',R05:'transfer',R06:'quarters',R07:'quarters',R08:'combined'})[step];
  const total=params.get('side') ? 113 : 310;
  return {step,variant,variants:variants[step],baseline:variants[step][0],eligible:430,common:total,games:40,models:models.map(metric),references:[],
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
  if(p===runPath)return send({page:1,pageSize:25,total:1,items:[job]});
  if(p===runPath+'/'+nextId)return send({...job,id:nextId,status:'queued'});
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
  await page.setViewportSize({width:390,height:844});
  await page.goto(ui+'/#/models/h2-minutes/comparisons?runId='+id);
  await main.locator('figure').first().waitFor();
  check(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth),'no mobile overflow');
  check(!errors.length,'no browser exceptions: '+errors.join(', '));
  console.log(checks+' comparison browser checks passed');
}

async function runLive() {
  const get = async path => {
    const res=await page.request.get(ui+path);
    assert.equal(res.status(),200,await res.text());
    return res.json();
  };
  const list=await get(runPath+'?page=1&pageSize=25');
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
try {
  if (process.argv.includes('--live')) await runLive();
  else await runFixture();
} finally {await browser.close();}
