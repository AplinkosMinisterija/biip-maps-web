import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdir, readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import vue from '@vitejs/plugin-vue';
import { createServer } from 'vite';
import {
  basemapStyle,
  basemapTile,
  emptySeason,
  emptyTiles,
  line,
  nextSeason,
  point,
  pollutedSeason,
  privateMarker,
  seasonData,
  seasons,
  snapshots,
} from './fixtures.mjs';

const require = createRequire(import.meta.url);
function playwright() {
  if (process.env.PLAYWRIGHT_MODULE) return require(resolve(process.env.PLAYWRIGHT_MODULE, 'test'));
  try {
    return require('playwright/test');
  } catch {
    const globalRoot = execFileSync('npm', ['root', '-g'], { encoding: 'utf8' }).trim();
    return require(resolve(globalRoot, '@playwright/mcp/node_modules/playwright/test'));
  }
}

const server = await createServer({
  configFile: false,
  envFile: false,
  plugins: [vue()],
  resolve: { alias: { '@': resolve('src') } },
  optimizeDeps: { include: ['ol/Feature', 'ol/geom/MultiLineString', 'ol/geom/Point'] },
  server: { host: '127.0.0.1', port: 0, hmr: false },
});

const artifacts = resolve(process.env.HUNTING_BROWSER_ARTIFACTS || 'artifacts/hunting-browser');
const question = 'Ką parodė pėdsakų sniege apskaitos?';
let browser;
let origin;

async function runUnitChecks() {
  const { runHubUnitChecks } = await server.ssrLoadModule('/src/utils/hunting/hub/selfcheck.ts');
  const { runSelfChecks } = await server.ssrLoadModule('/src/utils/hunting/selfcheck.ts');
  for (const [name, checks] of [
    ['Hunting hub', runHubUnitChecks()],
    ['Hunting', runSelfChecks()],
  ]) {
    const failures = checks.filter((check) => !check.ok);
    assert.deepEqual(failures, [], name);
    console.log(`PASS ${name} self-checks (${checks.length})`);
  }

  const model = await server.ssrLoadModule('/src/utils/hunting/hub/pedsakai/model.ts');
  const { summarize } = await server.ssrLoadModule('/src/utils/hunting/hub/pedsakai/tables.ts');
  const data = model.parseSeasonData(pollutedSeason(), 2026);
  assert.doesNotMatch(JSON.stringify(data), new RegExp(privateMarker));
  assert.equal(model.surveyTimes(data.surveys[0]), '');
  assert.equal(model.surveyTimes(data.surveys[1]), '11:30');
  assert.equal(model.surveyTimes(data.surveys[2]), '08:05–10:40');
  assert.equal(model.formatValue(data.surveys[2].track.length, 'km'), '4,75 km');
  assert.equal(data.surveys[3].track, null);
  const summary = summarize(data.surveys, null);
  assert.deepEqual(
    [summary.done, summary.planned, summary.tracks.size, summary.footprints],
    [3, 1, 3, 20],
  );
  assert.deepEqual(
    summary.species.map((row) => [row.name, row.footprints, row.surveys, row.tracks.size]),
    [
      ['Briedis', 7, 1, 1],
      ['Pilkas kiškis', 10, 2, 1],
      ['Vilkas', 3, 1, 1],
    ],
  );
  assert.equal(data.records.find((row) => row.animalName === 'Pilkas kiškis').count, 1);
  assert.throws(() => model.parseSeasonData({ ...seasonData, records: { features: [] } }, 2026));
  const missingNames = structuredClone(seasonData);
  missingNames.surveys[0].municipality.name = '';
  missingNames.surveys[0].huntingArea.name = '';
  const unnamed = model.parseSeasonData(missingNames, 2026).surveys[0];
  assert.equal(unnamed.municipality.id, 21);
  assert.equal(model.municipalityLabel(unnamed.municipality), 'Savivaldybė Nr. 21');
  assert.equal(model.areaLabel(unnamed.huntingArea), 'MPV-901');
  assert.equal(
    model.filterSurveys(
      [unnamed],
      {
        from: '2026-04-01',
        to: '2027-03-31',
        status: null,
        animal: null,
        municipality: 21,
        search: 'MPV-901',
      },
      2026,
    ).length,
    1,
  );
  console.log('PASS snow footprint allowlist, local times, totals and invalid responses');
}

async function newContext(width, controls = {}) {
  const context = await browser.newContext({
    viewport: { width, height: width === 390 ? 844 : 900 },
    isMobile: width === 390,
    hasTouch: width === 390,
    deviceScaleFactor: 1,
    locale: 'lt-LT',
    timezoneId: 'America/New_York',
    serviceWorkers: 'block',
  });
  context.setDefaultTimeout(10_000);
  await context.addInitScript(() => {
    const NativeDate = Date;
    const offset = new NativeDate('2027-02-11T12:30:00Z').getTime() - NativeDate.now();
    window.Date = class extends NativeDate {
      constructor(...args) {
        super(...(args.length ? args : [NativeDate.now() + offset]));
      }
      static now() {
        return NativeDate.now() + offset;
      }
    };
  });

  await context.route('**/*', async (route) => {
    const url = new URL(route.request().url());
    const json = (body) => route.fulfill({ json: body });
    if (
      url.pathname === '/styles/positron/style.json' ||
      url.pathname === '/styles/bright/style.json'
    )
      return json(basemapStyle);
    const tile = /^\/synthetic\/(\d+)\/(\d+)\/(\d+)\.pbf$/.exec(url.pathname);
    if (tile)
      return route.fulfill({
        body: basemapTile(Number(tile[1]), Number(tile[2]), Number(tile[3])),
        contentType: 'application/x-protobuf',
      });
    if (url.pathname.endsWith('.pmtiles'))
      return route.fulfill({ body: emptyTiles, contentType: 'application/octet-stream' });
    if (url.origin === 'https://maps.biip.lt' && controls.productionGate) {
      if (url.pathname.startsWith('/proxy/')) {
        controls.apiRequests++;
        return route.abort();
      }
      const response = await route.fetch({
        url: origin + url.pathname + url.search,
        maxRedirects: 0,
      });
      return route.fulfill({ response });
    }
    if (url.origin !== origin) return route.abort();
    if (url.pathname === '/synthetic-parent') {
      return route.fulfill({
        contentType: 'text/html',
        body: `<!doctype html>
          <meta name="viewport" content="width=device-width, initial-scale=1">
          <script>
            window.messages = [];
            window.addEventListener('message', (event) => {
              if (event.source === document.querySelector('iframe').contentWindow && event.origin === location.origin)
                window.messages.push(event.data.biipHunting);
            });
          </script>
          <iframe title="Duomenys" style="border:0;width:100%;height:90vh"
            src="/hunting/data?tema=pedsakai&embed=1&parent=${encodeURIComponent(origin)}&busena=ENDED"></iframe>`,
      });
    }
    if (url.pathname === '/proxy/medziokle/footprintSurveys/public/seasons') {
      if (controls.failSeasons) return route.fulfill({ status: 503 });
      return json(controls.currentSeasonEmpty ? { seasons: [seasons.seasons[0]] } : seasons);
    }
    if (url.pathname === '/proxy/medziokle/footprintSurveys/public') {
      if (controls.failSeason) return route.fulfill({ status: 503 });
      const season = Number(url.searchParams.get('season'));
      if (season === 2026 && !controls.currentSeasonEmpty) {
        return json(controls.polluted ? pollutedSeason() : seasonData);
      }
      return json(season === 2027 ? nextSeason : emptySeason(season));
    }
    if (url.pathname.startsWith('/data/hunting/v1/')) {
      const fixture = snapshots[url.pathname.split('/').pop()];
      return fixture ? json(fixture) : route.abort();
    }
    if (url.pathname.startsWith('/proxy/')) {
      return json({ rows: [], total: 0, totalPages: 0, pageSize: 100 });
    }
    return route.continue();
  });
  return context;
}

async function openTopic(page, params = '') {
  await page.goto(origin + '/hunting/data?tema=pedsakai' + params);
  await page.locator('#mapLoader').waitFor({ state: 'hidden', timeout: 15_000 });
}

async function screenshot(page, viewport, view) {
  await page.screenshot({
    path: resolve(artifacts, `${viewport}-${view}.png`),
    animations: 'disabled',
  });
}

async function withMap(page, read, arg) {
  const handle = await page.evaluateHandle(
    () => document.querySelector('#app').__vue_app__._context.provides.mapLayers.map,
  );
  try {
    return await handle.evaluate(read, arg);
  } finally {
    await handle.dispose();
  }
}
const mercator = ([lon, lat]) => [
  (lon * 20037508.342789244) / 180,
  Math.log(Math.tan(Math.PI / 4 + (lat * Math.PI) / 360)) * 6378137,
];
async function clickMap(page, coordinates, zoom) {
  const pixel = await withMap(
    page,
    (map, { coord, zoom }) => {
      if (zoom) {
        map.getView().setZoom(zoom);
        map.getView().setCenter(coord);
      }
      map.renderSync();
      return map.getPixelFromCoordinate(coord);
    },
    { coord: mercator(coordinates), zoom },
  );
  const box = await page.locator('.hub-map .ol-viewport').boundingBox();
  await page.mouse.click(box.x + pixel[0], box.y + pixel[1]);
}

async function layerData(page, id) {
  return withMap(
    page,
    (map, id) => {
      const layer = map
        .getLayers()
        .getArray()
        .find((item) => item.get('id') === id);
      if (!layer) return null;
      return {
        visible: layer.getVisible(),
        features: layer
          .getSource()
          .getFeatures?.()
          .map((feature) => ({
            id: feature.getId(),
            status: feature.get('status'),
            rotation: feature.get('detailStyle')?.getImage()?.getRotation(),
          })),
      };
    },
    id,
  );
}

async function getCsv(page) {
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: 'Atsisiųsti CSV' }).click(),
  ]);
  const text = await readFile(await download.path(), 'utf8');
  assert.doesNotMatch(
    text,
    /PRIVATE_FIXTURE_ONLY|createdBy|executor|phone|email|tenant|notes|comment|photo|03:57|04:58/,
  );
  return { name: download.suggestedFilename(), text };
}

async function desktop(expect) {
  const context = await newContext(1440, { polluted: true });
  const page = await context.newPage();
  const exceptions = [];
  page.on('pageerror', (error) => exceptions.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'warning' && message.text().includes('[Vue warn]')) {
      exceptions.push(message.text());
    }
  });
  await openTopic(page, '&debug=1');
  const initialHistory = await page.evaluate(() => history.length);
  const topic = page.getByRole('tab', { name: 'Pėdsakai sniege' });
  await expect(topic).toHaveAttribute('aria-selected', 'true');
  await expect(page.getByRole('heading', { name: question })).toBeVisible();
  await expect(
    page.getByText('Apskaitose suskaičiuota 20 pėdsakų.', { exact: true }).last(),
  ).toBeVisible();
  await expect(
    page.getByText('Duomenys atnaujinti 2027-02-11 14:15', { exact: false }),
  ).toBeVisible();
  await expect
    .poll(async () => (await layerData(page, 'pedsakai-routes'))?.features)
    .toEqual([
      { id: 101, status: 'PLANNED' },
      { id: 102, status: 'STARTED' },
      { id: 103, status: 'ENDED' },
    ]);
  await expect(page.getByRole('button', { name: 'Lentelė', exact: true })).toBeVisible();
  assert.deepEqual(exceptions, []);
  await screenshot(page, 1440, 'map');
  const allRoutes = page.getByRole('checkbox', { name: 'Rodyti visus apskaitų maršrutus' });
  await expect
    .poll(async () => (await layerData(page, 'pedsakai-all-routes'))?.visible)
    .toBe(false);
  await allRoutes.check();
  await expect.poll(async () => (await layerData(page, 'pedsakai-all-routes'))?.visible).toBe(true);
  await expect(page.getByText('Visi maršrutai', { exact: true })).toBeVisible();
  await allRoutes.uncheck();

  const cluster = await withMap(page, (map) => {
    const clusters = map
      .getLayers()
      .getArray()
      .find((item) => item.get('id') === 'pedsakai-clusters');
    const feature = clusters
      .getSource()
      .getFeatures()
      .find((item) => item.get('features').length > 1);
    return {
      point: map.getPixelFromCoordinate(feature.getGeometry().getCoordinates()),
      zoom: map.getView().getZoom(),
    };
  });
  const box = await page.locator('.hub-map .ol-viewport').boundingBox();
  await page.mouse.click(box.x + cluster.point[0], box.y + cluster.point[1]);
  await expect
    .poll(() => withMap(page, (map) => map.getView().getZoom()))
    .toBeGreaterThan(cluster.zoom);

  await clickMap(page, point, 13);
  const pointCard = page.getByRole('region', { name: 'Briedis' });
  await expect(pointCard.getByText('Šiaurės rytai')).toBeVisible();
  await expect(pointCard.getByText('2027-01-21')).toBeVisible();
  await expect(pointCard.getByText('SN-17')).toBeVisible();
  assert.equal((await layerData(page, 'pedsakai-points')).features[0].rotation, Math.PI / 4);
  await pointCard.getByRole('button', { name: 'Uždaryti' }).click();

  await clickMap(page, [23.87, 55.27], 11);
  const routeCard = page.getByRole('region', { name: 'Maršrutas Nr. SN-17' });
  await expect(routeCard.getByText('Suplanuota')).toBeVisible();
  await expect(routeCard.getByText('Atlikta')).toBeVisible();
  await expect(routeCard.getByText('08:05–10:40')).toBeVisible();
  await expect(routeCard.getByText('4,75 km')).toBeVisible();
  await expect(routeCard.getByText('18,5 cm')).toBeVisible();
  await expect(routeCard.getByText('Pilkas kiškis')).toBeVisible();
  await expect(routeCard).not.toContainText(/03:57|04:58|PRIVATE_FIXTURE_ONLY/);
  await screenshot(page, 1440, 'card');
  await routeCard.getByRole('button', { name: 'Uždaryti' }).click();

  await clickMap(page, line, 11);
  const startedCard = page.getByRole('region', { name: 'Maršrutas Nr. PG-08' });
  await expect(startedCard.getByText('Vykdoma')).toBeVisible();
  await expect(startedCard.getByText('11:30')).toBeVisible();
  await startedCard.getByRole('button', { name: 'Uždaryti' }).click();

  await page.getByRole('button', { name: 'Lentelė', exact: true }).click();
  const table = page.locator('#pedsakai-table');
  await expect(table.getByRole('row')).toHaveCount(6);
  await expect(table.getByRole('cell', { name: '4,75' }).first()).toBeVisible();
  await expect(table.getByRole('row', { name: /2026-12-03/ })).toContainText('–');
  await expect(table).not.toContainText(privateMarker);
  await screenshot(page, 1440, 'table');
  const surveyCsv = await getCsv(page);
  assert.equal(surveyCsv.name, 'pedsakai-2026-apskaitos.csv');
  assert.match(
    surveyCsv.text,
    /2027-01-21;Atlikta;Sniego sav\.;Sniego slėnis · MPV-901;SN-17;4,75;-5,5;12,5;18,5;12/,
  );
  assert.match(surveyCsv.text, /2027-02-10;Suplanuota;/);
  assert.match(surveyCsv.text, /2026-12-03;Atlikta;Pūgos sav\.;;;;-5,5;/);
  assert.equal(
    surveyCsv.text.split(/\r?\n/)[2],
    'Data;Būsena;Savivaldybė;MPV;Maršruto Nr.;Ilgis, km;Oro temperatūra, °C;Po snygio, val.;Sniego storis, cm;Visi apskaitos pėdsakai',
  );

  await table.getByRole('tab', { name: 'Rūšys' }).click();
  await expect(table.getByRole('row', { name: 'Pilkas kiškis 10 2 1' })).toBeVisible();
  assert.match((await getCsv(page)).text, /Pilkas kiškis;10;2;1/);
  await table.getByRole('tab', { name: 'Savivaldybės' }).click();
  await expect(table.getByRole('row', { name: 'Sniego sav. 1 1 1 12' })).toBeVisible();
  assert.match((await getCsv(page)).text, /Sniego sav\.;1;1;1;12/);
  await table.getByRole('tab', { name: 'Apskaitos' }).click();

  const filters = page.getByRole('button', { name: 'Filtrai' });
  await filters.click();
  const popover = page.locator('#pedsakai-filters');
  const status = popover.getByLabel('Būsena');
  const species = popover.getByLabel('Rūšis', { exact: true });
  const municipality = popover.getByLabel('Savivaldybė', { exact: true });
  const dateFrom = popover.getByLabel('Nuo', { exact: true });
  const dateTo = popover.getByLabel('Iki', { exact: true });
  const search = popover.getByRole('searchbox');
  await status.selectOption('STARTED');
  await expect(table.getByRole('row')).toHaveCount(2);
  await expect(table.getByRole('row', { name: /PG-08/ })).toBeVisible();
  await expect(page).toHaveURL(/busena=STARTED/);
  await status.selectOption('');
  await species.selectOption('2');
  await expect(table.getByRole('row')).toHaveCount(3);
  await expect(page).toHaveURL(/pedsaku-rusis=2/);
  await species.selectOption('');
  await municipality.selectOption('21');
  await expect(table.getByRole('row')).toHaveCount(3);
  await expect(page).toHaveURL(/sav=21/);
  await municipality.selectOption('');
  await dateFrom.fill('2027-01-21');
  await expect(table.getByRole('row')).toHaveCount(4);
  await dateTo.fill('2027-01-21');
  await expect(table.getByRole('row')).toHaveCount(2);
  await expect(page).toHaveURL(/nuo=2027-01-21.*iki=2027-01-21/);
  await popover.getByRole('button', { name: 'Atstatyti filtrus' }).click();
  await expect(table.getByRole('row')).toHaveCount(6);
  await search.fill('mpv-901');
  await search.press('Enter');
  await expect(table.getByRole('row')).toHaveCount(5);
  await search.fill('pg-08');
  await search.press('Enter');
  await expect(table.getByRole('row')).toHaveCount(2);
  await expect(page).toHaveURL(/marsrutas=pg-08/);
  assert.equal(await page.evaluate(() => history.length), initialHistory);

  await page.getByRole('tab', { name: 'Stebėjimai' }).click();
  await expect(page.getByRole('heading', { name: 'Kur ir kokie gyvūnai stebėti?' })).toBeVisible();
  await expect(page).not.toHaveURL(/marsrutas/);
  await expect.poll(() => layerData(page, 'pedsakai-routes')).toBeNull();
  await page.goBack();
  await expect(topic).toHaveAttribute('aria-selected', 'true');
  await expect(table.getByRole('row', { name: /PG-08/ })).toBeVisible();
  await expect(page).toHaveURL(/marsrutas=pg-08/);
  await page.goForward();
  await expect(page.getByRole('tab', { name: 'Stebėjimai' })).toHaveAttribute(
    'aria-selected',
    'true',
  );

  await openTopic(page);
  await page.getByLabel('Sezonas', { exact: true }).selectOption('2027');
  await expect(page).toHaveURL(/sezonas=2027-2028/);
  await page.getByRole('button', { name: 'Lentelė', exact: true }).click();
  await expect(table.getByRole('row', { name: /2027-12-17/ })).toBeVisible();
  await expect(table.getByRole('row')).toHaveCount(2);
  await page.getByRole('button', { name: 'Žemėlapis', exact: true }).click();
  await expect(table).toBeHidden();
  await page.getByRole('tab', { name: 'Apžvalga' }).click();
  const overview = page.getByRole('article', { name: question });
  await expect(overview).toContainText('20');
  await overview.getByRole('button', { name: 'Rodyti lentelę: Pėdsakai sniege' }).click();
  await expect(table.getByRole('row')).toHaveCount(6);

  await page.getByRole('button', { name: 'Apie duomenis', exact: true }).first().click();
  const about = page.getByRole('dialog');
  await expect(about).toContainText('2026/27');
  await expect(about).toContainText('BIOMON');
  await expect(about).toContainText('Lietuvos laiku');
  await expect(about).toContainText('komentarai ir nuotraukos neskelbiami');
  await expect(about).not.toContainText(/PRIVATE_FIXTURE_ONLY|būrelis/i);
  await about.getByRole('button', { name: /Uždaryti/ }).click();
  assert.deepEqual(exceptions, []);
  await context.close();
  console.log('PASS 1440px map, cards, table/CSV, filters, navigation, overview and About');
}

async function errors(expect) {
  const controls = { currentSeasonEmpty: true };
  const context = await newContext(1440, controls);
  const page = await context.newPage();
  await openTopic(page);
  await expect(
    page
      .getByText('Šį sezoną apskaitų nėra. Pėdsakų sniege apskaitos vyksta žiemą.', { exact: true })
      .last(),
  ).toBeVisible();
  await expect(page.getByLabel('Sezonas', { exact: true })).toHaveValue('2026');
  controls.currentSeasonEmpty = false;
  await openTopic(page, '&busena=PLANNED&pedsaku-rusis=1');
  await expect(
    page.getByText('Apskaitų pagal pasirinktus filtrus nėra.', { exact: true }).last(),
  ).toBeVisible();
  await expect.poll(async () => (await layerData(page, 'pedsakai-routes'))?.features).toEqual([]);
  await expect.poll(async () => (await layerData(page, 'pedsakai-points'))?.features).toEqual([]);
  await page.getByRole('button', { name: 'Lentelė', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Atsisiųsti CSV' })).toBeDisabled();

  controls.failSeason = true;
  await openTopic(page, '&lentele=rusys');
  await expect(page.getByRole('alert')).toContainText('Nepavyko įkelti duomenų');
  await expect(page.locator('#pedsakai-table')).toBeHidden();
  await expect(page.getByRole('button', { name: 'Lentelė', exact: true })).toBeDisabled();
  controls.failSeason = false;
  await page.getByRole('button', { name: 'Bandyti dar kartą' }).click();
  await expect(page.getByRole('tab', { name: 'Rūšys' })).toHaveAttribute('aria-selected', 'true');

  controls.failSeasons = true;
  await openTopic(page);
  await expect(page.getByRole('alert')).toContainText('Nepavyko įkelti duomenų');
  controls.failSeasons = false;
  await page.getByRole('button', { name: 'Bandyti dar kartą' }).click();
  await expect(
    page.getByRole('checkbox', { name: 'Rodyti visus apskaitų maršrutus' }),
  ).toBeVisible();
  await context.close();
  console.log('PASS empty seasons, empty filters and errors/retry for both endpoints');
}

async function mobile(expect) {
  const context = await newContext(390);
  const page = await context.newPage();
  await openTopic(page);
  await expect(page.getByRole('heading', { name: question })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Lentelė', exact: true })).toBeEnabled();
  await expect(page.getByText('Legenda', { exact: true })).toBeInViewport();
  await expect
    .poll(async () => (await layerData(page, 'pedsakai-routes'))?.features.length)
    .toBe(3);
  await screenshot(page, 390, 'map');

  await page.getByRole('button', { name: 'Filtrai', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Filtrai' });
  await expect(dialog).toBeVisible();
  await dialog.getByLabel('Būsena').selectOption('ENDED');
  await dialog.getByRole('button', { name: /Uždaryti/ }).click();
  await expect(page).toHaveURL(/busena=ENDED/);
  await expect
    .poll(async () => (await layerData(page, 'pedsakai-routes'))?.features.length)
    .toBe(2);

  await page.getByRole('button', { name: /Filtrai/ }).click();
  await dialog.getByRole('button', { name: 'Atstatyti filtrus' }).click();
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();

  await page.getByRole('button', { name: 'Rodyti daugiau' }).click();
  await expect(page.getByText('Pėdsakų suskaičiuota', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Išskleisti visą ekraną' }).click();
  await expect(page.locator('.hub-map')).toHaveAttribute('inert', '');
  await page.getByRole('button', { name: 'Suskleisti' }).click();

  await page.getByRole('button', { name: 'Lentelė', exact: true }).click();
  const table = page.locator('#pedsakai-table');
  await expect(table.getByRole('listitem')).toHaveCount(5);
  await expect(table.getByText('SN-17', { exact: true }).first()).toBeVisible();
  await screenshot(page, 390, 'table');
  assert.match((await getCsv(page)).text, /4,75/);
  await table.getByRole('button', { name: 'Uždaryti' }).click();

  await clickMap(page, [23.87, 55.27], 11);
  const routeCard = page.getByRole('region', { name: 'Maršrutas Nr. SN-17' });
  await expect(routeCard.getByText('Suplanuota')).toBeVisible();
  await expect(routeCard.getByText('Atlikta')).toBeVisible();
  await screenshot(page, 390, 'card');
  await routeCard.getByRole('button', { name: 'Uždaryti' }).click();

  await clickMap(page, point, 13);
  const pointCard = page.getByRole('region', { name: 'Briedis' });
  await expect(pointCard.getByText('Šiaurės rytai')).toBeVisible();
  await pointCard.getByRole('button', { name: 'Uždaryti' }).click();
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 390);

  await openTopic(page, '&sezonas=2025-2026');
  await expect(page.getByText(/apskaitos vyksta žiemą/).last()).toBeVisible();
  await page.getByRole('button', { name: 'Pėdsakai sniege', exact: true }).click();
  await page.getByRole('option', { name: /^Stebėjimai/ }).click();
  await expect(page.getByRole('button', { name: 'Stebėjimai', exact: true })).toBeVisible();
  await page.goBack();
  await expect(page.getByRole('heading', { name: question })).toBeVisible();
  await context.close();
  console.log('PASS 390px mobile filters, sheet, cards, CSV and empty season');
}

async function embed(expect) {
  const context = await newContext(390);
  const page = await context.newPage();
  await page.goto(origin + '/synthetic-parent');
  const frame = page.frameLocator('iframe');
  await expect(frame.getByRole('heading', { name: question })).toBeVisible();
  await expect(frame.getByRole('button', { name: 'Lentelė', exact: true })).toHaveCount(0);
  const stateMatches = (data) =>
    page.evaluate(
      (filters) =>
        window.messages.some(
          (message) =>
            message?.type === 'state' &&
            Object.entries(filters).every(([key, value]) => message[key] === value),
        ),
      data,
    );
  await expect
    .poll(() => stateMatches({ tema: 'pedsakai', view: 'map', hasTable: true }))
    .toBe(true);
  const iframe = page.frames()[1];
  const initialHistory = await iframe.evaluate(() => history.length);
  const command = (fields) =>
    page.evaluate(
      (data) =>
        document
          .querySelector('iframe')
          .contentWindow.postMessage({ biipHunting: { v: 1, ...data } }, location.origin),
      fields,
    );
  await command({ type: 'set', view: 'table', lentele: 'rusys' });
  await expect(frame.getByRole('tab', { name: 'Rūšys' })).toHaveAttribute('aria-selected', 'true');
  await expect
    .poll(() => stateMatches({ tema: 'pedsakai', view: 'table', hasTable: true }))
    .toBe(true);
  const latest = await page.evaluate(() =>
    window.messages.filter((message) => message?.type === 'state').pop(),
  );
  assert.equal(latest.query.busena, 'ENDED');
  assert.equal(latest.query.lentele, 'rusys');
  assert.equal(latest.shareQuery.sezonas, '2026-2027');
  assert.equal(latest.provenance.kind, 'live');
  await command({ type: 'set', tema: 'stebejimai', view: 'map' });
  await expect(frame.getByRole('heading', { name: 'Kur ir kokie gyvūnai stebėti?' })).toBeVisible();
  await command({ type: 'set', tema: 'pedsakai', view: 'table', lentele: 'savivaldybes' });
  await expect(frame.getByRole('tab', { name: 'Savivaldybės' })).toHaveAttribute(
    'aria-selected',
    'true',
  );
  assert.equal(await iframe.evaluate(() => history.length), initialHistory);
  await command({ type: 'about' });
  await expect(frame.getByRole('dialog')).toContainText('Vykdytojų vardai ir kontaktai');
  await context.close();
  console.log('PASS iframe direct link, parent commands, share state and replace-only history');
}

async function gate(expect) {
  const controls = { productionGate: true, apiRequests: 0 };
  const context = await newContext(1440, controls);
  const page = await context.newPage();
  // Every production-host resource is fulfilled from this harness or the loopback Vite server.
  await page.goto('https://maps.biip.lt/hunting/data?tema=pedsakai');
  await page.locator('#mapLoader').waitFor({ state: 'hidden' });
  await expect(page.getByRole('heading', { name: question })).toHaveCount(0);
  await expect(page.getByRole('heading', { name: 'Puslapis ruošiamas' })).toBeVisible();
  assert.equal(controls.apiRequests, 0);
  await context.close();
  console.log('PASS production hostname gate without upstream requests');
}

try {
  if (process.argv.includes('--unit')) {
    await runUnitChecks();
  } else {
    await server.listen();
    origin = 'http://127.0.0.1:' + server.httpServer.address().port;
    const { chromium, expect } = playwright();
    browser = await chromium.launch({
      ...(process.env.CHROME_EXECUTABLE ? { executablePath: process.env.CHROME_EXECUTABLE } : {}),
      args: [
        '--disable-background-networking',
        '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1',
      ],
    });
    await mkdir(artifacts, { recursive: true });
    await desktop(expect);
    await errors(expect);
    await mobile(expect);
    await embed(expect);
    await gate(expect);
  }
} finally {
  await browser?.close();
  await server.close();
}
