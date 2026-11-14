// GET-only browser verification of two completed, locally published R06 reports.
import assert from 'node:assert/strict';
import { writeFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
const { default: playwright } = await import(pathToFileURL(process.env.PLAYWRIGHT_MODULE).href);
const ui = process.env.R06_UI_URL || 'http://127.0.0.1:5389';
assert.equal(new URL(ui).hostname, '127.0.0.1');
const browser = await playwright.chromium.launch({executablePath:process.env.CHROMIUM_BIN});
const page = await browser.newPage({viewport:{width:1380,height:900}});
page.setDefaultTimeout(12000);
const errors = [], checks = [], requests = [];
page.on('pageerror', e => errors.push(e.message));
const check = (name, result) => { assert.ok(result,name); checks.push(name); };
await page.route('**/api/**', route => {
  assert.equal(route.request().method(),'GET');
  requests.push(new URL(route.request().url()).pathname);
  return route.continue();
});
try {
  await page.goto(ui + '/#/models/h2-minutes');
  const open = page.getByRole('button',{name:'R06 bölümünü aç'});
  await open.waitFor();
  await page.getByRole('heading',{name:/R06 —/}).click();
  check('Workspace opens only via explicit button and defers report access',await open.isVisible() && !requests.some(s => s.includes('deviation-analyses')));
  await open.click();
  const form = page.getByLabel('Oyuncu geçmişi (son maç sayısı)');
  check('Default recent history has ten games',await form.inputValue() === '10');
  await form.fill('4');
  check('Minimum history cannot exceed window',await page.getByRole('button',{name:'Dört sezonu analiz et'}).isDisabled());
  await form.fill('10');
  const mainLink = page.getByRole('link',{name:'H1 sapması raporunu Reports’ta aç'});
  const marginLink = page.getByRole('link',{name:'Devre skor farkı raporunu Reports’ta aç'});
  await mainLink.waitFor();
  const mainHref = await mainLink.getAttribute('href'), marginHref = await marginLink.getAttribute('href');
  check('Different permanent report links',mainHref && marginHref && mainHref !== marginHref);
  await page.getByRole('button',{name:'H1 sapması ve oyuncu grupları',exact:true}).click();
  check('Main result opens on H2 page',await page.getByRole('table',{name:'Oyuncu gruplarına göre R05 hatası'}).isVisible());
  await page.getByRole('button',{name:'Devre skor farkına göre hata',exact:true}).click();
  check('Margin result opens separately on H2 page',await page.getByRole('table',{name:'Devre skor farkına göre R05 hatası'}).isVisible()
    && !await page.getByRole('table',{name:'Oyuncu gruplarına göre R05 hatası'}).count());
  await marginLink.click();
  const dialog = page.getByRole('dialog');
  const scoreTable = dialog.getByRole('table',{name:'Devre skor farkına göre R05 hatası'});
  await scoreTable.waitFor();
  const ratesTable = dialog.getByRole('table',{name:'Yakın ve açık farkta oyuncu grupları'});
  check('Close vs wide margin summary separates starts and both bench groups',await ratesTable.locator('tbody tr').count() === 3);
  const fullRates = await ratesTable.innerText();
  await dialog.getByLabel('Sonuç dönemi').selectOption('2024');
  check('Season filter updates comparison',fullRates !== await ratesTable.innerText());
  await dialog.getByLabel('Oyuncu grubu').selectOption('bench_zero');
  check('H1-zero group selectable',await ratesTable.locator('tbody tr').count() === 1);
  const direction=dialog.getByLabel('Takımın devre durumu');
  await direction.selectOption('leading');
  const lead=await scoreTable.innerText();
  await direction.selectOption('trailing');
  check('Leading and trailing yield different metrics', lead !== await scoreTable.innerText());
  await direction.selectOption('tied');
  check('Ties isolated in single zero-point row', await scoreTable.locator('tbody tr').count() === 1 && (await scoreTable.innerText()).includes('0 (berabere)'));
  await page.setViewportSize({width:390,height:844});
  check('Mobile modal fits width', await page.evaluate(()=> document.documentElement.scrollWidth <= innerWidth));
  await page.keyboard.press('Escape');
  await dialog.waitFor({state:'hidden'});
  const list=page.getByRole('list',{name:'Araştırma raporları'});
  check('Closing modal restores title list',await list.isVisible());
  await page.waitForURL(url => !url.hash.includes('reportId='));
  await list.getByRole('button',{name:/Detayları göster: R06 · H1 sapması/}).first().click();
  const pairs=dialog.getByRole('table',{name:'R06 ortak oyuncu-maç karşılaştırmaları'});
  await pairs.waitFor();
  check('Four matched comparisons include coverage and magnitude',await pairs.locator('tbody tr').count() === 4 && (await pairs.innerText()).includes('Ortak oyuncu-maç'));
  const all=await pairs.innerText();
  await dialog.getByLabel('Oyuncu grubu').selectOption('starter');
  check('Group filter changes paired estimates',all!==await pairs.innerText());
  await dialog.getByText('Alışılmış H1 süresi, çeyrekler ve gerçekleşen H2',{exact:true}).click();
  check('Quarter usage and H2 distribution visible by deviation band',await dialog.getByRole('table',{name:'H1 sapmasına göre gerçekleşen H2'}).locator('tbody tr').count()===4);
  await dialog.getByText('Örnek oyuncu-maçları incele',{exact:true}).click();
  check('Historical H1, Q1, Q2, predicted and actual are distinguishable',await dialog.getByRole('table',{name:'R06 örnek oyuncu-maçlar'}).getByRole('columnheader',{name:'Gerçekleşen H2'}).isVisible());
  await dialog.getByText('Hesaplama ve kaynak raporlar',{exact:true}).click();
  check('Quarter coefficient and inputs documented in archive',await dialog.getByText('Çeyrekli Ridge tahmini',{exact:true}).isVisible());
  check('Frozen R05 and R03 archives linked',await dialog.getByRole('link',{name:'Kaynak R05 tahmin raporu'}).isVisible() && await dialog.getByRole('link',{name:'Kaynak R03 devre kayıtları'}).isVisible());
  const formPage = await browser.newPage();
  const writes = [], fakeId = '4a1c3ed6-a368-4114-857b-c8ccdcdcec87';
  formPage.on('pageerror', e => errors.push(e.message));
  await formPage.route('**/api/**', route => {
    const request = route.request(), path = new URL(request.url()).pathname;
    if (!path.includes('/deviation-analyses')) {
      assert.equal(request.method(),'GET');
      return route.continue();
    }
    const job = {id:fakeId,sourceRunId:fakeId,historyWindow:12,minGames:6,processedSeasons:0,totalSeasons:4,status:'running'};
    if (path.endsWith('/latest')) return route.fulfill({status:404,json:{}});
    if (path.endsWith('/cancel')) return route.fulfill({json:{...job,status:'cancelled'}});
    if (request.method() === 'POST') {
      writes.push(request.postDataJSON());
      if (writes.length === 1) return route.abort();
    }
    return route.fulfill({json:job});
  });
  await formPage.goto(ui + '/#/models/h2-minutes');
  await formPage.getByRole('button',{name:'R06 bölümünü aç'}).click();
  await formPage.getByLabel('Oyuncu geçmişi (son maç sayısı)').fill('12');
  await formPage.getByLabel('H1 sapması için en az geçmiş maç').fill('6');
  await formPage.getByRole('button',{name:'Dört sezonu analiz et'}).click();
  await formPage.getByRole('button',{name:'Aynı isteği yeniden dene'}).click();
  await formPage.getByRole('button',{name:'Analizi iptal et'}).click();
  await formPage.getByText('İptal edildi',{exact:true}).waitFor();
  check('Run submits both custom settings; interrupted submission and cancellation supported',writes[0].historyWindow === 12 && writes[0].minGames === 6);
  check('Retry keeps original intent and deduplication key',writes.length === 2 && JSON.stringify(writes[0]) === JSON.stringify(writes[1]));
  check('No browser runtime errors',errors.length===0);
  const result={checks,errors,mainHref,marginHref,requests};
  if (process.env.R06_QA_OUT) await writeFile(process.env.R06_QA_OUT,JSON.stringify(result,null,2));
  console.log(JSON.stringify(result));
} catch(e) {
  console.error({checks,errors,body:(await page.locator('body').innerText()).slice(-2800)});
  throw e;
} finally { await browser.close(); }
