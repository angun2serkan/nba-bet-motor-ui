// Use a local completed R05 publication. All requests to the real API are read-only.
import assert from 'node:assert/strict';
import { writeFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
const host = process.env.R05_UI_URL || 'http://127.0.0.1:5389';
assert.equal(new URL(host).hostname,'127.0.0.1');
const {default:playwright} = await import(pathToFileURL(process.env.PLAYWRIGHT_MODULE).href);
const browser = await playwright.chromium.launch({executablePath:process.env.CHROMIUM_BIN});
const page = await browser.newPage({viewport:{width:1380,height:900}});
const requests = [], errors = [], checks = [];
const check = (name,result) => {assert.ok(result,name); checks.push(name);};
page.setDefaultTimeout(14000);
page.on('pageerror',e => errors.push(e.message));
await page.route('**/api/**',route => {
  assert.equal(route.request().method(),'GET');
  requests.push(new URL(route.request().url()).pathname);
  return route.continue();
});
try {
  await page.goto(host+'/#/models/h2-minutes');
  await page.getByRole('heading',{name:/R05 —/}).click();
  const open = page.getByRole('button',{name:'R05 bölümünü aç'});
  check('Explicit toggle and lazy R05 access',await open.isVisible() && !requests.some(url=>url.includes('trend-analyses')));
  await open.click();
  const reportLink=page.getByRole('link',{name:'R05 raporunu Reports’ta aç'});
  await reportLink.waitFor();
  const id = new URL(await reportLink.getAttribute('href'),page.url()).hash.split('reportId=')[1];
  if (process.env.R05_REPORT_ID) assert.equal(id,process.env.R05_REPORT_ID);
  check('H2 page displays the completed R05 result',await page.getByRole('table',{name:'Aynı oyuncu-maçlarda hata karşılaştırması'}).isVisible());
  const weight=page.getByLabel('Benzer roldeki oyuncuların ağırlığı (maç)');
  check('Default peer weight is five',await weight.inputValue()==='5');
  await weight.fill('0');
  check('Zero peer weight prevents invalid submission',await page.getByRole('button',{name:'Dört sezonu analiz et'}).isDisabled());
  await reportLink.click();
  const dialog=page.getByRole('dialog');
  await dialog.getByRole('heading',{name:'Aynı oyuncu-maçlarda hata değişimi'}).waitFor();
  const pairs=dialog.getByRole('table',{name:'Aynı oyuncu-maçlarda hata karşılaştırması'});
  check('Reports shows six paired comparisons and counts of changed predictions',await pairs.locator('tbody tr').count()===6 && await pairs.getByText('Tahmini değişen').count()===1);
  const full=await pairs.innerText();
  await dialog.getByLabel('Sonuç dönemi').selectOption('2024');
  await dialog.getByLabel('Transfer dönemi').selectOption('1-5');
  check('Season and transfer cohort change the evaluated sample',full!==await pairs.innerText());
  await dialog.getByText('Yöntemlerin hatası ve kapsamı',{exact:true}).click();
  check('Coverage and MAE are available for each method',await dialog.getByRole('table',{name:'H2 tahmin hataları'}).locator('tbody tr').count()===7);
  await dialog.getByText('Örnek transfer maçlarını incele',{exact:true}).click();
  await dialog.getByRole('button',{name:'Transferi incele'}).first().click();
  const player=dialog.getByRole('region',{name:'Oyuncunun süre trendi'});
  await player.waitFor();
  check('Direct transfer sample with personal and peer support',await player.getByText('Benzer roldeki diğer oyuncular',{exact:true}).isVisible());
  check('Distinct recent windows and previous non-overlapping window',await player.getByRole('table',{name:'Bu takımdaki rol pencereleri'}).locator('tbody tr').count()===4);
  await player.getByText('Kadro eksiklerinin etkisi',{exact:true}).click();
  check('Roster evidence displays raw and H1-matched cohorts',await player.getByRole('table',{name:'Öncelikli oyuncular varken ve yokken H2'}).locator('tbody tr').count()===2);
  await player.getByText(/Maç süreleri ve kadro koşulları/).click();
  check('Historical points include actual roster conditions',await player.getByRole('table',{name:'Geçmiş rol ve kadro maçları'}).isVisible());
  const older=player.getByLabel('Önceki takım dönemlerini göster');
  if(await older.count()){
    const n=await player.getByRole('table',{name:'Geçmiş rol ve kadro maçları'}).locator('tbody tr').count();
    await older.check();
    check('Earlier team period is optional in timeline',await player.getByRole('table',{name:'Geçmiş rol ve kadro maçları'}).locator('tbody tr').count()>n);
  }
  await dialog.getByRole('button',{name:'Oyuncu listesine dön'}).click();
  const roster=dialog.getByRole('table',{name:'Maçın oyuncu trendleri'});
  await roster.waitFor();
  check('Game presents both forecast and actual',await roster.getByRole('columnheader',{name:'Trend ve kadro tahmini'}).count()===1 && await roster.getByRole('columnheader',{name:'Gerçekleşen H2'}).count()===1);
  await dialog.getByRole('button',{name:'Maç listesine dön'}).click();
  await dialog.getByLabel('Analiz sezonu').selectOption('2024');
  const team=dialog.getByLabel('Takım',{exact:true});
  await team.locator('option').nth(1).waitFor({state:'attached'});
  await team.selectOption({index:1});
  const games=dialog.getByRole('table',{name:'R05 maç listesi'});
  await games.waitFor();
  check('Team and season navigation loads a page of matches',await games.locator('tbody tr').count()>0);
  await page.setViewportSize({width:390,height:844});
  check('Mobile layout fits viewport',await page.evaluate(()=>document.documentElement.scrollWidth <= innerWidth));
  await page.keyboard.press('Escape');
  await dialog.waitFor({state:'hidden'});
  check('Reports returns to title list',await page.getByRole('list',{name:'Araştırma raporları'}).isVisible());
  check('No browser runtime errors',!errors.length);
  const formPage=await browser.newPage();
  formPage.on('pageerror',e => errors.push(e.message));
  const fakeId='05ea0500-8ed6-43cb-a10d-d47f2830086e',submitted=[];
  await formPage.route('**/api/**',async route => {
    const req=route.request(),path=new URL(req.url()).pathname;
    if (!path.includes('/trend-analyses')) {
      assert.equal(req.method(),'GET');
      return route.continue();
    }
    const result={id:fakeId,sourceRunId:fakeId,toleranceSeconds:30,minGames:7,peerWeight:10,
      status:'running',createdAt:'2025-10-31T00:00:00Z',processedSeasons:0,totalSeasons:4};
    if (path.endsWith('/latest')) return route.fulfill({status:404,json:{}});
    if (path.endsWith('/cancel')) return route.fulfill({json:{...result,status:'cancelled'}});
    if (req.method()==='POST') {
      submitted.push(req.postDataJSON());
      if (submitted.length===1) return route.abort();
    }
    return route.fulfill({json:result});
  });
  await formPage.goto(host+'/#/models/h2-minutes');
  await formPage.getByRole('button',{name:'R05 bölümünü aç'}).click();
  await formPage.getByLabel('H1 yakınlığı (± dakika)').fill('0.5');
  await formPage.getByLabel('En az benzer maç').fill('7');
  await formPage.getByLabel('Benzer roldeki oyuncuların ağırlığı (maç)').fill('10');
  await formPage.getByRole('button',{name:'Dört sezonu analiz et'}).click();
  await formPage.getByRole('button',{name:'Aynı isteği yeniden dene'}).click();
  await formPage.getByRole('button',{name:'Analizi iptal et'}).click();
  await formPage.getByText('İptal edildi',{exact:true}).waitFor();
  check('All custom settings submitted and cancel confirmed',submitted[0].toleranceSeconds===30 && submitted[0].minGames===7 && submitted[0].peerWeight===10);
  check('Lost response retries identical R05 configuration and key',submitted.length===2 && JSON.stringify(submitted[0])===JSON.stringify(submitted[1]));
  check('No runtime errors during simulated retry/cancel',!errors.length);
  const proof={id,checks,errors,requests};
  if(process.env.R05_QA_OUT) await writeFile(process.env.R05_QA_OUT,JSON.stringify(proof,null,2));
  console.log(JSON.stringify({id,checks}));
} catch(e) {
  console.error({checks,errors,visible:(await page.locator('body').innerText()).slice(-2100)});
  throw e;
} finally { await browser.close(); }
