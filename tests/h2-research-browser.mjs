import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
import { integer, number } from '../src/format.js';

const { chromium } = await import(pathToFileURL(process.env.PLAYWRIGHT_MODULE).href);
const base = process.env.RESEARCH_UI_URL || 'http://127.0.0.1:5394';
const live = process.argv.includes('--live');
const browser = await chromium.launch({executablePath:process.env.CHROMIUM_BIN});
const page = await browser.newPage({viewport:{width:1240,height:900}});
page.setDefaultTimeout(12000);
const errors=[], requests=[];
page.on('pageerror',error=>errors.push(error.message));
page.on('request',r=>requests.push(r.url()));

function mockReports() {
  return Array.from({length:6},(_,i) => {
    const id='1200a0de-cc85-4f8f-bf99-3fd25889ae0'+i;
    return {id,title:'R10 · H0'+(i+1)+' · Süre araştırması',questionId:'H0'+(i+1),step:'R0'+(i+4),reportType:'h2_research_synthesis',
      question:'Deneyin araştırma sorusu '+i,summary:'Arşivdeki sonuç '+i,primaryVariant:i===5?'q4':'h1',baseVariant:'base',method:'Günlük eğitim',
      scope:{eligible:110,common:100,games:22,firstScoredDate:'2023-01-01',seasons:[2023,2024,2025,2026]},createdAt:'2026-11-16T12:00:00Z',
      candidates:[{feature:'Girdi '+i,status:'R12’de sınanacak',reason:'Ortak maçlarda ölçülen katkı.',hypothesis:'Ayrı oynama ihtimalini kontrol et.'}],findings:['Dört model karşılaştırıldı.']};
  });
}

async function fixture() {
  const reports = mockReports();
  await page.route('**/health/database',r=>r.fulfill({body:'Healthy'}));
  await page.route('**/api/**',async route=>{
    const u=new URL(route.request().url()), p=u.pathname, q=u.searchParams, send=json=>route.fulfill({json});
    if (p==='/api/models/h2-minutes/research' || p==='/api/reports') {
      const page=+q.get('page'),pageSize=+q.get('pageSize');
      return send({items:reports.slice((page-1)*pageSize,page*pageSize),total:6,page,pageSize,candidates:reports.flatMap(row=>row.candidates.map(c=>({...c,questionId:row.questionId,reportId:row.id})))});
    }
    if (p.startsWith('/api/reports/')) return send(reports.find(row=>p.endsWith(row.id)));
    if (p.endsWith('/slice')) {
      const reportId=p.split('/').at(-2),model=q.get('model'),season=+q.get('season'),group=q.get('group');
      const count=group==='unknown'?0: group==='all'?90:32;
      const calibration = Array.from({length:12},(_,i)=>({fromSeconds:i*120,toSeconds:(i+1)*120,count:i===4?count:0,games:i===4?3:0,
        predictedSeconds:i===4?550:null,actualSeconds:i===4?590:null,biasSeconds:i===4?-40:null,maeSeconds:i===4?190:null,low95Seconds:i===4?-60:null,high95Seconds:i===4?-20:null}));
      return send({reportId,model,season,group,metrics:{model,eligible:count,common:count,games:count?3:0,maeSeconds:190,biasSeconds:-40,gainSeconds:2,low95Seconds:1,high95Seconds:3,calibration,
        relationship:{featureLabel:'Güncel H1',unit:'dk',rows:count,players:16,units:20,withinUnits:10,withinSlope:16,betweenSlope:49,additional:[]},
        variantEffects:[{variant:'base',maeSeconds:192,gainSeconds:0},{variant:'h1',previousVariant:'base',maeSeconds:190,gainSeconds:2,incrementalGainSeconds:2}]}});
    }
    if (p==='/api/scraping/active-run') return send({run:null});
    return route.fulfill({status:404,json:{}});
  });
}

let checks=0;
function check(value, message) { assert.ok(value,message); checks++; }
try {
  if (!live) await fixture();
  await page.goto(base+'/#/models/h2-minutes');
  const workspace=page.getByRole('region',{name:'R10 — Araştırma sonuçları ve R12 adayları'});
  await workspace.waitFor();
  check(!requests.some(s=>s.includes('/h2-minutes/research')),'collapsed workspace does not fetch archives');
  await workspace.getByRole('button',{name:'R10 bölümünü aç'}).click();
  const list=workspace.getByRole('list',{name:'Altı araştırmanın sonuç raporları'});
  await list.waitFor();
  check(await list.getByRole('listitem').count()===6,'six questions');
  check(!requests.some(s=>s.includes('/slice?')),'overview does not read diagnostics');
  const firstTitle=await list.locator('li > span').first().textContent();
  await workspace.getByText('R12 için aday girdiler',{exact:true}).click();
  check(await workspace.locator('.r10-candidates li').count()>=6,'R12 candidate register spans all questions');
  await workspace.getByLabel('Sayfa başına').selectOption('3');
  await workspace.getByRole('button',{name:'Sonraki',exact:true}).click();
  await list.getByText(/H06/).waitFor();
  await list.getByRole('button').last().click();
  let dialog=page.getByRole('dialog');
  await dialog.locator('.r10-curve circle').first().waitFor();
  await dialog.getByLabel('Model',{exact:true}).selectOption('ebm');
  await dialog.getByLabel('Sezon',{exact:true}).selectOption('2025');
  const sliceURL=page.waitForResponse(r=>r.url().includes('model=ebm') && r.url().includes('group=starter') && r.url().includes('season=2025'));
  await dialog.getByLabel('Oyuncu rolü').selectOption('starter');
  const { metrics }=await (await sliceURL).json();
  await dialog.locator('.r10-metrics dd').filter({hasText:integer(metrics.common)}).first().waitFor();
  check(await dialog.locator('.r10-curve circle').count()===metrics.calibration.filter(b=>b.count>0).length,'one calibration point per supported bin');
  await dialog.getByText('Süre aralıklarının sayısal sonuçları',{exact:true}).click();
  const bins=dialog.getByRole('table',{name:'Beklenen süre aralıklarında hata ve örnek sayısı'});
  check(await bins.locator('tbody tr').count()===12,'full range including empty bins');
  const supported=metrics.calibration.find(b=>b.count>0);
  const bin=bins.locator('tbody tr').nth(supported.fromSeconds/120);
  check((await bin.locator('td').nth(0).textContent())===integer(supported.count),'correct bin support');
  check((await bin.locator('td').nth(4).textContent())===number(supported.biasSeconds),'correct signed error');
  await dialog.getByText('Oyuncunun kendi değişimi ve oyuncular arası fark',{exact:true}).click();
  check(await dialog.getByRole('table',{name:'Oyuncu içi ve gruplar arası gözlenen ilişkiler'}).locator('tbody tr').count()===1+metrics.relationship.additional.length,'within/between measures');
  await dialog.getByText('Girdiyi eklemek tahmini ne kadar iyileştirdi?',{exact:true}).click();
  const effects=dialog.getByRole('table',{name:'Girdi sürümlerinin eşlenmiş kazanımı'});
  check(await effects.locator('tbody tr').count()===metrics.variantEffects.length,'paired variant comparisons');
  const last = metrics.variantEffects.at(-1);
  const expected = Number.isFinite(last.incrementalLow95Seconds) ? number(last.incrementalLow95Seconds)+' … '+number(last.incrementalHigh95Seconds) : '—';
  check(await effects.locator('tbody tr').last().locator('td').last().textContent()===expected,'paired comparator-specific CI');
  await dialog.getByLabel('Oyuncu rolü').selectOption('unknown');
  await dialog.getByText('Bu seçimde karşılaştırılabilir oyuncu-maç bulunmadığı için hata ölçülemedi.').waitFor();
  check(await dialog.locator('.r10-curve circle').count()===0,'unsupported cohort does not plot a zero');
  await dialog.getByText('Yöntem, veri kapsamı ve kaynak raporlar',{exact:true}).click();
  if(live){
    const sourceLink=dialog.getByText('Bu araştırmanın girdi sürümünü Model Karşılaştırma’da aç');
    check((await sourceLink.getAttribute('href')).includes('variant=q4'),'source link opens exact selected study');
    check(await dialog.locator('.r10-version code').count()===2,'source and research versions visible');
  }
  await dialog.getByText('Bu raporu Reports’ta aç',{exact:true}).click();
  await page.waitForURL('**/#/reports?reportId=*');
  dialog=page.getByRole('dialog');
  await dialog.locator('.r10-curve circle').first().waitFor();
  check((await dialog.getByRole('heading',{level:2}).textContent()).includes('H06'),'Reports detail matches H06');
  await page.keyboard.press('Escape');
  await page.getByRole('list',{name:'Araştırma raporları'}).getByText(firstTitle,{exact:true}).waitFor();
  await page.getByRole('button',{name:'Detayları göster: '+firstTitle,exact:true}).click();
  await dialog.locator('.r10-curve circle').first().waitFor();
  check((await dialog.getByRole('heading',{level:2}).textContent())===firstTitle,'H01 opens from Reports');
  await page.setViewportSize({width:390,height:844});
  check(await dialog.evaluate(el=>el.getBoundingClientRect().width <= window.innerWidth),'mobile modal fits viewport');
  check(!errors.length,errors.join('\n'));
  console.log(JSON.stringify({mode:live?'live':'fixture',checks}));
} finally { await browser.close(); }
