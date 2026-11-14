// The live report is read-only. Only the isolated request/retry check intercepts writes.
import assert from 'node:assert/strict';
import { writeFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
const { default: playwright } = await import(pathToFileURL(process.env.PLAYWRIGHT_MODULE).href);
const ui = process.env.R07_UI_URL || 'http://127.0.0.1:5390';
assert.equal(new URL(ui).hostname,'127.0.0.1');
const browser = await playwright.chromium.launch({executablePath:process.env.CHROMIUM_BIN});
const page = await browser.newPage({viewport:{width:1400,height:900}});
page.setDefaultTimeout(14000);
const checks = [], errors = [], reads = [];
page.on('pageerror',e=>errors.push(e.message));
const check = (label, result) => {assert.ok(result,label);checks.push(label);};
await page.route('**/api/**',route=>{
  assert.equal(route.request().method(),'GET');
  reads.push(new URL(route.request().url()).pathname);
  return route.continue();
});
try {
  await page.goto(ui+'/#/models/h2-minutes');
  const open = page.getByRole('button',{name:'R07 bölümünü aç'});
  await open.waitFor(); await page.getByRole('heading',{name:/^R07 —/}).click();
  check('Explicit toggle and lazy data access',await open.isVisible() && !reads.some(url=>url.includes('foul-analyses')));
  await open.click();
  const width = page.getByLabel('Benzer H1 süre aralığının genişliği (dk)');
  check('Default H1 matching width is two minutes',await width.inputValue()==='2');
  await width.fill('7');
  check('Overwide H1 subgroup is rejected in UI',await page.getByRole('button',{name:'Dört sezonu analiz et'}).isDisabled());
  await width.fill('2');
  const link = page.getByRole('link',{name:'R07 raporunu Reports’ta aç'});
  await link.waitFor();
  const href = await link.getAttribute('href');
  const runId = href.split('reportId=')[1];
  const source = await (await page.request.get(ui+'/api/reports/'+runId)).json();
  check('Published default R07 is rendered on H2 workspace',await page.getByRole('table',{name:'Faul yöntemlerinin ortak oyuncu-maçlarda karşılaştırması'}).isVisible());
  await link.click();
  const dialog = page.getByRole('dialog');
  const main=dialog.getByRole('table',{name:'Faul yöntemlerinin ortak oyuncu-maçlarda karşılaştırması'});
  await main.waitFor();
  check('Three feature additions use same-method no-foul baseline',await main.locator('tbody tr').count()===3);
  await dialog.getByLabel('Yöntem karşılaştırmasının referansı').selectOption('r05');
  check('R05 comparison covers all four current candidate predictions',await main.locator('tbody tr').count()===4);
  const year=dialog.getByLabel('Sonuç dönemi'), group=dialog.getByLabel('Oyuncu grubu');
  await group.selectOption('starter');
  const observed=dialog.getByRole('table',{name:'Bir ve üç faulde eşleştirilmiş H2 süreleri'});
  const matched=source.evaluation.matched.find(x=>x.group==='starter');
  const within=source.evaluation.playerMatched.find(x=>x.group==='starter');
  const number=n=>Number(n).toLocaleString('tr-TR',{maximumFractionDigits:2});
  const display=n=>(n>0?'+':'') + number(n);
  check('Matched and same-player starter effects agree with archived values',await observed.locator('tbody tr').count()===2 &&
    (await observed.locator('tbody tr').nth(0).innerText()).includes(display(matched.differenceSeconds)) &&
    (await observed.locator('tbody tr').nth(1).innerText()).includes(display(within.differenceSeconds)));
  const before=await main.innerText(); await year.selectOption('2025');
  check('Season selection updates paired sample',before!==await main.innerText());
  const margins=dialog.getByRole('table',{name:'Devre skor farkına göre faul bilgisinin katkısı'});
  const side=dialog.getByLabel('Takımın devre durumu');
  await side.selectOption('leading');const leading=await margins.innerText();
  await side.selectOption('trailing');
  check('Leading and trailing teams have distinct comparisons',leading!==await margins.innerText());
  const rawMargin=await margins.innerText();await dialog.getByLabel('Karşılaştırma referansı',{exact:true}).selectOption('r05Comparison');
  check('Margin reference switches from controlled baseline to frozen R05',rawMargin!==await margins.innerText());
  await side.selectOption('tied');
  check('Ties isolated from positive/negative score magnitudes',await margins.locator('tbody tr').count()===1 && (await margins.innerText()).includes('0 (berabere)'));
  await dialog.getByText('H1 süresine ve faul sayısına göre gerçekleşen H2',{exact:true}).click();
  await dialog.getByLabel('İlk yarı süresi',{exact:true}).selectOption('6');
  await dialog.getByLabel('İlk yarı faul grubu',{exact:true}).selectOption('3');
  const ft=dialog.getByRole('table',{name:'Faul grubuna göre gerçekleşen süreler'});
  check('H1-time and foul filters combine on observed outcomes',await ft.locator('tbody tr').count()===1 && (await ft.innerText()).includes('3 faul'));
  await group.selectOption('bench_zero');
  check('Impossible H1-positive cell for H1-zero bench shows explicit empty state',await dialog.getByText('Bu H1 süresi ve faul grubunda oyuncu-maç kaydı yok.').isVisible());
  await dialog.getByLabel('İlk yarı süresi',{exact:true}).selectOption('zero');
  await dialog.getByLabel('İlk yarı faul grubu',{exact:true}).selectOption('0');
  check('H1-zero eligible observations stay visible', await ft.locator('tbody tr').count()===1);
  await dialog.getByText('Hesaplama ve kaynak raporlar',{exact:true}).click();
  check('Methods explained and three immutable sources linked',await dialog.getByText('Faul sayısı ve faul grubu',{exact:true}).isVisible() &&
    (await dialog.getByRole('link',{name:/Kaynak R0/}).count())===3);
  await page.setViewportSize({width:390,height:844});
  check('Mobile report stays within viewport',await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  await page.keyboard.press('Escape'); await dialog.waitFor({state:'hidden'});
  const list=page.getByRole('list',{name:'Araştırma raporları'});
  await list.getByRole('button',{name:/Detayları göster: R07/}).first().click();
  check('Title-only archive opens full report in modal',await main.isVisible({timeout:3000}) || await main.waitFor().then(()=>true));
  await page.reload(); await main.waitFor();
  check('Deep link restores report after refresh',page.url().endsWith(href));
  const sim=await browser.newPage(), requests=[];
  sim.on('pageerror',e=>errors.push(e.message));
  await sim.route('**/api/**',route=>{
    const req=route.request(), path=new URL(req.url()).pathname;
    if (!path.includes('foul-analyses')) {assert.equal(req.method(),'GET');return route.continue();}
    const job={id:runId,sourceRunId:runId,status:'running',h1BandMinutes:3,processedSeasons:0,totalSeasons:4};
    if(path.endsWith('/latest'))return route.fulfill({status:404,json:{}});
    if(path.endsWith('/cancel'))return route.fulfill({json:{...job,status:'cancelled'}});
    if(req.method()==='POST'){requests.push(req.postDataJSON());if(requests.length===1)return route.abort();}
    return route.fulfill({json:job});
  });
  await sim.goto(ui+'/#/models/h2-minutes');
  await sim.getByRole('button',{name:'R07 bölümünü aç'}).click();
  await sim.getByLabel('Benzer H1 süre aralığının genişliği (dk)').fill('3');
  await sim.getByRole('button',{name:'Dört sezonu analiz et'}).click();
  await sim.getByRole('button',{name:'Aynı isteği yeniden dene'}).click();
  await sim.getByRole('button',{name:'Analizi iptal et'}).click();
  await sim.getByText('İptal edildi',{exact:true}).waitFor();
  check('Cancelled retry preserves parameters and original idempotency key',requests.length===2 && requests[0].h1BandMinutes===3 && JSON.stringify(requests[0])===JSON.stringify(requests[1]));
  check('Clean browser runtime',errors.length===0);
  const result={checks,errors,url:ui+'/'+href};
  if(process.env.R07_QA_OUT)await writeFile(process.env.R07_QA_OUT,JSON.stringify(result,null,2));
  console.log(JSON.stringify(result));
} catch(error) {
  console.error({checks,errors,body:(await page.locator('body').innerText()).slice(-2200)});
  throw error;
} finally {await browser.close();}
