// Read-only archive integration. Submit/retry/cancel are exercised separately on intercepted fixtures.
import assert from 'node:assert/strict';
import { writeFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
const url = process.env.R04_UI_URL ?? 'http://127.0.0.1:5388';
assert.equal(new URL(url).hostname, '127.0.0.1');
const { default: playwright } = await import(pathToFileURL(process.env.PLAYWRIGHT_MODULE).href);
const browser = await playwright.chromium.launch();
const page = await browser.newPage({ viewport:{ width:1440,height:980 } });
const errors = [], requests = [], checks = [];
page.on('pageerror', err => errors.push(err.message));
await page.route('**/api/**', route => {
  const req = route.request();
  assert.equal(req.method(),'GET','The archive test must only issue read requests');
  requests.push(new URL(req.url()).pathname);
  return route.continue();
});
const check = (name, value) => { assert.ok(value,name); checks.push(name); };
try {
  await page.goto(url + '/#/models/h2-minutes');
  const open = page.getByRole('button',{ name:'R04 bölümünü aç' });
  await open.waitFor();
  await page.getByRole('heading',{name:/^R04 —/}).click();
  check('Heading leaves R04 shut, without archive reads',await open.isVisible() && !requests.some(s => s.includes('/role-analyses')));
  await open.click();
  const sourceLink = page.getByRole('link',{name:'R04 raporunu Reports’ta aç'});
  await sourceLink.waitFor();
  check('Default analysis settings are ±1 minute and 5 games',
    await page.getByLabel('H1 yakınlığı (± dakika)').inputValue() === '1' && await page.getByLabel('En az benzer maç').inputValue() === '5');
  await page.getByLabel('En az benzer maç').fill('0');
  check('Out-of-range sample blocks submission',await page.getByRole('button',{name:'Dört sezonu analiz et'}).isDisabled());
  await page.getByLabel('En az benzer maç').fill('5');
  check('No game detail fetched to show main results',!requests.some(s => /role-analyses.*\/games/.test(s)));
  await page.getByRole('table',{name:'R04 sezon kapsamı'}).waitFor();
  const scopeNote = 'Kadro, Q1 ve Q2 kaynak listelerinden belirlenir.';
  const controlNote = 'Eski kaynakla kontrol koşusu.';
  check('Main R04 results show the current quarter roster coverage', await page.getByText(scopeNote,{exact:false}).isVisible());
  if (process.env.R04_REPORT_ID) check('Latest H2 report opens the expected current archive',(await sourceLink.getAttribute('href')).includes(process.env.R04_REPORT_ID));
  const archiveUrl = process.env.R04_REPORT_ID ? url + '/#/reports?reportId=' + process.env.R04_REPORT_ID : new URL(await sourceLink.getAttribute('href'),page.url()).href;
  await page.goto(archiveUrl);
  const box = page.getByRole('dialog');
  const summary = box.getByRole('table',{name:'R04 sezon kapsamı'});
  await summary.waitFor();
  check('Reports shows eligible H1-zero reserves for the current archive', await box.getByText(scopeNote,{exact:false}).isVisible() && await box.getByText(controlNote,{exact:true}).count() === 0);
  await box.getByText('Hesaplama ve kaynak',{exact:true}).click();
  const currentSourceUrl = new URL(await box.getByRole('link',{name:'Kullanılan R03 raporunu aç'}).getAttribute('href'),page.url()).href;
  await box.getByText('Hesaplama ve kaynak',{exact:true}).click();
  check('Reports modal shows all four seasons and numeric coverage',(await summary.locator('tbody tr').count()) === 4 && (await summary.innerText()).includes('%'));
  await box.getByRole('button',{name:'Maç ve oyuncu analizlerini aç'}).click();
  await box.getByLabel('Analiz sezonu').selectOption('2024');
  const team = box.getByLabel('Takım',{exact:true});
  await team.locator('option').nth(1).waitFor({state:'attached'});
  await team.selectOption({index:1});
  await box.getByRole('button',{name:'Sezonun rol ve kadro kırılımını göster'}).click();
  await box.getByRole('table',{name:'Takım-maç başına gerçekleşen H2'}).waitFor();
  check('Season groups and backup availability shown',await box.getByRole('rowheader',{name:'Kadroda yok',exact:true}).count() === 1);
  const firstGame = box.getByRole('button',{name:/^Maç #\d+ süre analizini aç$/}).first();
  await firstGame.click();
  const roster = box.getByRole('table',{name:'Rol sırasına göre oyuncular'});
  await roster.waitFor();
  const budget = box.getByRole('table',{name:'Gerçekleşen takım ikinci yarı dakikaları'});
  check('Both team budgets shown with actual seconds discrepancy',(await budget.locator('tbody tr').count()) === 2 && (await budget.innerText()).includes('sn'));
  {
    await box.getByText('Pozisyonlara göre birinci tercihlerin kadro durumu').click();
    const firstChoices = box.getByRole('table',{name:'Pozisyonların birinci tercihleri'});
    check('Selected team shows rank-one players and availability by position',await firstChoices.locator('tbody tr').count() >= 5);
  }
  const ordered = await roster.locator('tbody tr td:nth-child(2)').allInnerTexts();
  check('First choices precede backups',ordered[0].startsWith('Birinci tercih') && ordered.some(s => s.startsWith('İkinci tercih')));
  await box.getByLabel('Depth chart grubu').selectOption('second');
  const candidates = roster.locator('tbody tr');
  const counts = await candidates.evaluateAll(rows => rows.map(row => Number(row.cells[4].textContent)));
  const mostHistory = counts.indexOf(Math.max(...counts));
  await candidates.nth(mostHistory).getByRole('button').click();
  const cohort = box.getByRole('table',{name:'Benzer H1 koşullarında H2 sonuçları'});
  await cohort.waitFor();
  check('Backup has both present and absent prior cohorts',await cohort.getByRole('rowheader',{name:'Birinci tercih kadroda yok',exact:true}).isVisible() && await cohort.getByRole('rowheader',{name:'Birinci tercih kadroda',exact:true}).isVisible());
  check('Player H1 × H2 scatter includes past matches',await box.locator('svg [data-point]').count() > 0);
  const point = box.locator('svg [data-point][tabindex="0"]');
  await point.focus();
  await page.keyboard.press('Enter');
  const selectedGame = await box.locator('.h2-role-point').innerText();
  await page.keyboard.press('ArrowRight');
  check('Keyboard navigation shows the selected match date and both durations', /H1 [0-9]+:[0-9]+ · H2 [0-9]+:[0-9]+/.test(selectedGame) && selectedGame !== await box.locator('.h2-role-point').innerText());
  const clickablePoint = box.locator('svg [data-point]').last();
  await clickablePoint.dispatchEvent('click');
  check('Activating a chart point updates its match readout',(await box.locator('.h2-role-point').innerText()).includes(await clickablePoint.getAttribute('aria-label')));
  await box.getByText(/^Grafiğin dayandığı geçmiş maçlar/).click();
  await box.getByLabel('Göster',{exact:true}).selectOption('all');
  const evidence = box.getByRole('table',{name:'Geçmiş oyuncu maçları'});
  check('Each point can be inspected by date, role, leader and both durations',await evidence.locator('tbody tr').count() >= await box.locator('svg [data-point]').count());
  await box.getByRole('button',{name:'Maç sırasına göre süreler'}).click();
  check('Date-ordered H1/H2 history can be viewed for the same player',await box.getByRole('img',{name:/geçmiş maçta tarih sırasıyla H1 ve H2/}).isVisible());
  check('Season, 5, 10 and 20-game empirical distributions',await box.getByRole('table',{name:'Geçmiş H1 ve H2 süre dağılımı'}).locator('tbody tr').count() === 4);
  await box.getByText('Maç öncesi kart bilgisi').click();
  const card = box.getByRole('table',{name:'Kayıtlı kart özetleri'});
  check('Frozen card includes weighted H1/H2 and separate denominator', await card.getByRole('columnheader',{name:'Ağırlıklı H1'}).isVisible() && await card.getByRole('columnheader',{name:'Ağırlıklı H2'}).isVisible() && await card.getByRole('columnheader',{name:'Kadro / oynanan maç'}).isVisible());
  await page.setViewportSize({width:390,height:844});
  check('Mobile archive has no page-level overflow',await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  await page.keyboard.press('Escape');
  await box.waitFor({state:'hidden'});
  await page.waitForURL(u => !u.hash.includes('reportId='));
  check('Modal closes to the report title list',!page.url().includes('reportId='));
  await page.goto(currentSourceUrl);
  await box.getByRole('table',{name:'R03 sezon sonuçları'}).waitFor();
  check('Linked R03 quarter roster matches its R04 report',await box.getByText(scopeNote,{exact:false}).isVisible());
  if (process.env.R04_LEGACY_ID) {
    await page.goto(url + '/#/reports?reportId=' + process.env.R04_LEGACY_ID);
    await box.getByText(controlNote,{exact:true}).waitFor();
    check('Old R04 result is a labelled control run with limited H1-zero coverage',await box.getByText(/maç boyunca süre almayan uygun yedeklerin kayıtları eksikti/).isVisible() && await box.getByText(scopeNote,{exact:false}).count() === 0);
    await box.getByText('Hesaplama ve kaynak',{exact:true}).click();
    await box.getByRole('link',{name:'Kullanılan R03 raporunu aç'}).click();
    await box.getByRole('table',{name:'R03 sezon sonuçları'}).waitFor();
    check('Linked R03 legacy snapshot keeps its own control notice',await box.getByText(controlNote,{exact:true}).isVisible());
  }
  check('No React/runtime errors',errors.length === 0);
  // No job is created on the real API. Only GET on unrelated endpoints may pass this route.
  const formPage = await browser.newPage();
  formPage.on('pageerror',err => errors.push(err.message));
  const fakeId = 'ea55ea00-9c2b-4363-91ab-6e93b82f346a';
  const submitted = [];
  await formPage.route('**/api/**',async route => {
    const req = route.request(), path = new URL(req.url()).pathname;
    if (!path.includes('/role-analyses')) {
      assert.equal(req.method(),'GET');
      return route.continue();
    }
    const result = {id:fakeId,sourceRunId:fakeId,toleranceSeconds:30,minGames:7,status:'running',createdAt:'2024-01-01T00:00:00Z',processedSeasons:1,totalSeasons:4};
    if (path.endsWith('/latest')) return route.fulfill({status:404,json:{}});
    if (path.endsWith('/cancel')) return route.fulfill({json:{...result,status:'cancelled'}});
    if (req.method() === 'POST') {
      submitted.push(req.postDataJSON());
      if (submitted.length === 1) return route.abort();
    }
    return route.fulfill({json:result});
  });
  await formPage.goto(url + '/#/models/h2-minutes');
  await formPage.getByRole('button',{name:'R04 bölümünü aç'}).click();
  await formPage.getByLabel('H1 yakınlığı (± dakika)').fill('0.5');
  await formPage.getByLabel('En az benzer maç').fill('7');
  await formPage.getByRole('button',{name:'Dört sezonu analiz et'}).click();
  await formPage.getByRole('button',{name:'Aynı isteği yeniden dene'}).click();
  await formPage.getByRole('button',{name:'Analizi iptal et'}).click();
  await formPage.getByText('İptal edildi',{exact:true}).waitFor();
  check('Custom H1 band and sample launch four-season analysis with exact seconds',submitted[0].toleranceSeconds === 30 && submitted[0].minGames === 7);
  check('Lost reply can be retried using the same idempotency key and cancelled',submitted.length === 2 && submitted[0].idempotencyKey === submitted[1].idempotencyKey);
  const evidenceResult = { archiveUrl, checks, requests, errors };
  if (process.env.R04_QA_OUT) await writeFile(process.env.R04_QA_OUT,JSON.stringify(evidenceResult,null,2));
  console.log(JSON.stringify(evidenceResult));
} catch (err) {
  console.error({ checks, requests: requests.slice(-10), errors, visible: (await page.locator('body').innerText()).slice(-2200) });
  throw err;
} finally { await browser.close(); }
