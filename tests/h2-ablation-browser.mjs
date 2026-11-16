import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
import { integer, number } from '../src/format.js';
import { fixtureReport, fixtureSlice } from './h2-ablation-fixture.js';

const { chromium } = await import(pathToFileURL(process.env.PLAYWRIGHT_MODULE).href);
const base = process.env.ABLATION_UI_URL || 'http://127.0.0.1:5396';
const live = process.argv.includes('--live') || process.argv.includes('--progress');
const browser = await chromium.launch({executablePath:process.env.CHROMIUM_BIN});
const page = await browser.newPage({viewport:{width:1280,height:900}});
const errors = [], paths = [];
page.setDefaultTimeout(15000);
page.on('pageerror',error => errors.push(error.message));
page.on('request',r => paths.push(new URL(r.url()).pathname));
let checks = 0;
function check(value,label) { assert.ok(value,label);checks++; }
try {
  if (!live) {
    await page.route('**/health/database',r => r.fulfill({body:'Healthy'}));
    await page.route('**/api/**',r => {
      const { pathname,searchParams:q } = new URL(r.request().url());
      const send = json => r.fulfill({json});
      if (pathname === '/api/scraping/active-run') return send({run:null});
      if (pathname.endsWith('/ablations/progress')) return send({run:{id:fixtureReport.id,status:'running',completedUnits:6,totalUnits:100,unitLabel:'eğitim'}});
      if (pathname.endsWith('/ablations') || pathname === '/api/reports') return send({page:+q.get('page'),pageSize:+q.get('pageSize'),
        total:1,items:[{id:fixtureReport.id,title:fixtureReport.title}]});
      if (pathname === '/api/reports/'+fixtureReport.id) return send(fixtureReport);
      if (pathname.endsWith('/slice')) return send(fixtureSlice(+q.get('season'),q.get('group')));
      return r.fulfill({status:404,json:{}});
    });
  }
  await page.goto(base+'/#/models/h2-minutes');
  const region = page.getByRole('region',{name:'R12 — Sekiz bilgi grubunun tahmine katkısı'});
  await region.waitFor();
  check(!paths.some(p => p.includes('/ablations')),'collapsed R12 fetches nothing');
  await region.getByLabel('R12 bölümünü aç').click();
  if (process.argv.includes('--progress')) {
    await region.getByRole('progressbar').waitFor();
    check(await region.getByRole('progressbar').getAttribute('max') > 0,'live training has a real work denominator');
    console.log(JSON.stringify({mode:'live progress',checks}));
  } else {
    const list = region.getByRole('list',{name:'R12 raporları'});
    await list.waitFor();
    if (!live) {
      await region.getByRole('progressbar').waitFor();
      check(await region.getByRole('progressbar').getAttribute('value') === '6','unfinished run can coexist with archived results');
    }
    check(!paths.some(p => p.endsWith('/slice')),'titles are loaded without metrics');
    const documentResponse = page.waitForResponse(r => /\/api\/reports\/[\da-f-]+$/.test(new URL(r.url()).pathname));
    const pooledResponse = page.waitForResponse(r => new URL(r.url()).pathname.endsWith('/slice'));
    await list.getByRole('button').first().click();
    const report = await (await documentResponse).json();
    let dialog = page.getByRole('dialog');
    const overview = dialog.getByRole('table',{name:'Sekiz grubun ekleme ve çıkarma katkısı'});
    await overview.waitFor();
    check(await overview.locator('tbody tr').count() === 8,'eight add/drop pairs');
    await dialog.getByLabel('Değerlendirme kapsamı').selectOption('operational');
    check(await dialog.getByText('B2 güncel H1 süresini kullanır.',{exact:false}).isVisible(),'operational H1 comparison discloses H1 in B2 fallback');
    await dialog.getByLabel('Değerlendirme kapsamı').selectOption('common');
    await dialog.getByLabel('Model',{exact:true}).selectOption('catboost');
    const target = report.groups.find(g => g.id === 'trend');
    await overview.getByRole('button',{name:target.label+' ayrıntıları'}).click();
    check(await dialog.getByRole('heading',{name:target.label,exact:true}).isVisible(),'group focus and label');
    const {metrics:pooled} = await (await pooledResponse).json();
    const pooledTransfer = pooled.rows.find(r => r.groupId === target.id && r.model === 'catboost' && r.mode === 'drop')
      .breakdowns.find(b => b.id === 'recentTransfer');
    await dialog.getByText('Oyuncunun durumuna göre',{exact:true}).click();
    const transferRow = dialog.getByRole('table',{name:'Oyuncunun durumuna göre'}).locator('tbody tr')
      .filter({has:page.getByRole('rowheader',{name:pooledTransfer.label})});
    check(await transferRow.locator('td').first().textContent() === integer(pooledTransfer.players),'all-season controlled transfer count');
    await dialog.getByLabel('Değerlendirme kapsamı').selectOption('operational');
    check(await transferRow.locator('td').first().textContent() === integer(pooledTransfer.operational.players),'all-season operational transfer count');
    await dialog.getByLabel('Değerlendirme kapsamı').selectOption('common');
    const allModels = dialog.getByRole('table',{name:'Seçili grubun dört modelde karşılaştırması'});
    check(await allModels.locator('tbody tr').count() === 4,'all four learners visible');
    await dialog.getByLabel('Ayrıntılı karşılaştırma').selectOption('add');
    await dialog.getByLabel('Sezon',{exact:true}).selectOption('2024');
    const cohortPromise = page.waitForResponse(r => r.url().includes('season=2024') && r.url().includes('group=starter'));
    await dialog.getByLabel('Oyuncu rolü',{exact:true}).selectOption('starter');
    const {metrics} = await (await cohortPromise).json();
    const original = metrics.rows.find(r => r.model === 'catboost' && r.groupId === target.id && r.mode === 'add');
    await allModels.waitFor();
    const cat = allModels.locator('tbody tr').filter({has:page.getByRole('rowheader',{name:'CatBoost'})});
    check(await cat.locator('td').first().textContent() === number(original.common.allocatedBeforeMae),'common cohort source matches displayed MAE');
    await dialog.getByLabel('Değerlendirme kapsamı').selectOption('operational');
    check(await cat.locator('td').nth(1).textContent() === number(original.operational.allocatedAfterMae),'all-player fallback source shown');
    await dialog.getByText('CatBoost için hata ölçüleri ve kapsam',{exact:true}).click();
    check(await dialog.getByRole('table',{name:'Ham ve dağıtılmış hata ölçüleri'}).locator('tbody tr').count() === 4,'raw/allocated MAE, RMSE and bias diagnostics');
    await dialog.getByText('Beklenen H2 süresine göre',{exact:true}).click();
    check(await dialog.getByRole('table',{name:'Beklenen H2 süresine göre'}).locator('tbody tr').count() > 0,'expected H2 and direction using fixed bins');
    const firstExpected = original.breakdowns.find(b => b.kind === 'expected');
    const displayedCount = await dialog.getByRole('table',{name:'Beklenen H2 süresine göre'}).locator('tbody tr').first().locator('td').first().textContent();
    check(displayedCount === integer(firstExpected.operational.players),'subgroup diagnostics use selected operational population');
    check(await dialog.getByRole('img',{name:'Beklenen H2 dakika aralıklarına göre bilgi grubunun kazanımı ve yüzde 95 aralığı'}).isVisible(),'expected-H2 groups have a readable gain and uncertainty plot');
    if (metrics.components?.some(c => c.groupId === target.id && c.model === 'catboost')) {
      await dialog.getByText(target.label+' içindeki tek tek girdiler',{exact:true}).click();
      check(await dialog.getByRole('table',{name:'Bileşenlerin tam modele katkısı'}).locator('tbody tr').count() > 0,'groups resolve into component experiments');
      await dialog.getByText('Bileşenin farklı koşullardaki katkısı',{exact:true}).click();
      const componentTable = dialog.getByRole('table',{name:'Bileşenin koşullara göre katkısı'});
      const condition = metrics.components.find(c => c.groupId === target.id && c.model === 'catboost').breakdowns.find(b => b.id === 'recentTransfer');
      const transfer = componentTable.locator('tbody tr').filter({has:page.getByRole('rowheader',{name:condition.label})});
      check(await transfer.locator('td').first().textContent() === integer(condition.operational.players),'transfer operational component support matches archive');
      check(await transfer.locator('td').last().textContent() === integer(condition.operational.bothLearnedPlayers),'direct learned-pair count visible');
      await dialog.getByLabel('Değerlendirme kapsamı').selectOption('common');
      if (!condition.players && condition.operational.players) {
        check(await componentTable.locator('..').locator('..').getByText('için ortak model tahmini olan kadro yok.',{exact:false}).isVisible(),'zero-control transfer data explicitly disclosed');
      }
    }
    await dialog.getByLabel('Oyuncu rolü',{exact:true}).selectOption('unknown');
    await dialog.getByText('Bu seçimde değerlendirilebilir oyuncu-maç yok.').waitFor();
    await dialog.getByText('Bu raporu Reports’ta aç',{exact:true}).click();
    await page.waitForURL('**/#/reports?reportId='+report.id);
    dialog = page.getByRole('dialog');
    await dialog.getByRole('table',{name:'Sekiz grubun ekleme ve çıkarma katkısı'}).waitFor();
    await page.setViewportSize({width:390,height:844});
    check(await dialog.evaluate(el => el.getBoundingClientRect().width <= window.innerWidth),'mobile modal fits viewport');
    await page.keyboard.press('Escape');
    check(await dialog.count() === 0,'Reports modal closes with Escape');
    check(!errors.length,errors.join('\n'));
    console.log(JSON.stringify({mode:live ? 'live' : 'fixture',checks}));
  }
} finally { await browser.close(); }
