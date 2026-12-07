import { test, expect } from '@playwright/test';

test.beforeEach(async ({ page }) => {
  // Do not generate traffic against community tile infrastructure in automated tests.
  await page.route('https://tile.openstreetmap.org/**', (r) => r.abort());
  await page.route('https://*.basemaps.cartocdn.com/**', (r) => r.abort());
  await page.route('https://tiles.openfreemap.org/**', (r) => r.abort());
});

test('subpath, refresh, local assets and photo credits', async ({ page, request }) => {
  const requests: string[] = [],
    errors: string[] = [];
  page.on('request', (r) => requests.push(r.url()));
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  await page.goto('./');
  await expect(page.locator('.region-card')).toHaveCount(6);
  await expect(page.locator('.region-pin')).toHaveCount(6);
  await expect(page.locator('.leaflet-control-attribution')).toContainText('OpenStreetMap');
  await page.reload();
  await expect(page.locator('.region-card')).toHaveCount(6);
  await expect
    .poll(() =>
      page
        .locator('.region-card img')
        .evaluateAll((imgs) => imgs.every((img) => (img as HTMLImageElement).naturalWidth > 0)),
    )
    .toBe(true);
  await page.getByRole('button', { name: '指南信息与署名' }).click();
  await expect(page.getByRole('dialog')).toContainText('CC BY-SA 4.0');
  await page.getByRole('button', { name: '关闭指南信息' }).click();
  for (const path of ['license.txt', 'MAP-DATA.md', '3rdpartylicenses.txt', 'data/seoul/guides/anam.md']) {
    expect((await request.get(path)).ok()).toBe(true);
  }
  expect(requests.filter((url) => !url.startsWith('http://127.0.0.1:4174/TravelAtlas/'))).toEqual([]);
  expect(errors).toEqual([]);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test('region marker, guide, clustering, selection from the map and list', async ({ page }) => {
  await page.goto('./');
  await page.locator('.pin-title').filter({ hasText: '明洞·光化门' }).click();
  await expect(page.locator('.region-detail h1')).toHaveText('明洞·乙支路与光化门');
  expect(await page.locator('.place-row').count()).toBeGreaterThanOrEqual(24);
  await page.getByRole('button', { name: '区域攻略', exact: true }).click();
  await expect(page.locator('.markdown')).toContainText('世宗大王');
  await expect(page.locator('.map-caption')).not.toContainText('城市全览');
  // Fix the tier for this assertion across the three viewport sizes.
  while ((await page.locator('.map-caption').innerText()) === '街区探索')
    await page.getByRole('button', { name: '缩小地图' }).click();
  await expect(page.locator('.custom-cluster').first()).toBeAttached();
  await page.locator('.place-row').filter({ hasText: '경복궁' }).click();
  await expect(page.locator('.details h1')).toHaveText('景福宫');
  await expect(page.locator('.map-caption')).toHaveText('街区探索');
  await expect(page.locator('.details .source')).toHaveCount(2);
  await expect(page.getByRole('link', { name: '打开 Kakao Map' })).toHaveAttribute('href', /37\.575928,126\.976818$/);
  await expect(page.getByRole('link', { name: '在 Naver Map 搜索' })).toHaveAttribute(
    'href',
    'https://map.naver.com/p/search/' + encodeURIComponent('경복궁'),
  );
  await page.getByRole('button', { name: '复制韩文地址' }).click();
  await expect(page.getByRole('status')).toContainText('韩文地址已复制');
  await expect(page.locator('.chosen')).toHaveCount(1);
  // Include the square south of the palace in the shorter iPhone map viewport.
  await page.getByRole('button', { name: '缩小地图' }).click();
  await page.locator('.leaflet-marker-icon[title="光化门广场"]').click();
  await expect(page.locator('.details h1')).toHaveText('光化门广场');
  await page.getByRole('button', { name: '返回城市全览', exact: true }).click();
  await expect(page.locator('.map-caption')).toHaveText('城市全览');
});

test('categories, viewport list, search and tile failure recovery', async ({ page }) => {
  await page.goto('./');
  await page.getByRole('button', { name: '分类筛选', exact: true }).click();
  await page.getByRole('button', { name: '书店', exact: true }).click();
  const rows = page.locator('.place-row');
  await expect(rows.first()).toBeVisible();
  const rowCount = await rows.count();
  expect(rowCount).toBeLessThan(16);
  await expect
    .poll(async () => {
      const singles = await page.locator('.place-anchor').count();
      const clustered = await page
        .locator('.custom-cluster')
        .evaluateAll((els) => els.reduce((sum, el) => sum + Number(el.textContent?.trim() || 0), 0));
      return singles + clustered;
    })
    .toBe(rowCount);
  await page.getByLabel('仅看当前视野').check();
  await rows.first().click();
  await expect(page.locator('.details')).toBeVisible();
  await page.getByRole('button', { name: '街道底图暂不可用 · 查看攻略列表' }).click();
  await expect(page.locator('.list-view')).toBeVisible();
  await page.getByRole('button', { name: 'TravelAtlas 城市全览' }).click();
  const search = page.getByRole('searchbox');
  await search.fill('경복궁');
  await expect(rows).toHaveCount(1);
  await search.fill('no-such-place');
  await expect(page.getByText('没有符合条件的地点。')).toBeVisible();
});

test('guide retry after a failed catalog request', async ({ page }) => {
  await page.route('**/places.json', (route) => route.fulfill({ status: 503, body: 'Unavailable' }), { times: 1 });
  await page.goto('./');
  await expect(page.getByText('攻略数据加载失败')).toBeVisible();
  await page.getByRole('button', { name: '重新加载' }).click();
  await expect(page.locator('.region-pin')).toHaveCount(6);
});

test('phone sheet states, touch selection and small keyboard viewport', async ({ page, isMobile }) => {
  test.skip(!isMobile, 'Phone layout');
  await page.goto('./');
  await page.getByRole('button', { name: '展开面板', exact: true }).tap();
  await expect(page.locator('main')).toHaveAttribute('data-sheet', 'full');
  await page.getByRole('button', { name: '收起面板', exact: true }).tap();
  await expect(page.locator('main')).toHaveAttribute('data-sheet', 'peek');
  await page.getByRole('button', { name: '半展开面板', exact: true }).tap();
  const width = page.viewportSize()!.width;
  await page.setViewportSize({ width, height: 515 });
  await page.getByRole('searchbox').fill('大学');
  await expect(page.locator('.place-row').first()).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.locator('.place-row').first().tap();
  await expect(page.locator('.details')).toBeVisible();
});

test('Android touch pan and pinch change viewport and zoom tier', async ({ page, context }, info) => {
  test.skip(info.project.name !== 'android', 'Chromium CDP touch injection');
  await page.goto('./');
  await expect(page.locator('.region-pin')).toHaveCount(6);
  const map = page.locator('#map'),
    bbox = (await map.boundingBox())!;
  const x = Math.round(bbox.x + bbox.width / 2),
    y = Math.round(bbox.y + bbox.height / 2);
  const cdp = await context.newCDPSession(page);
  const touch = async (
    type: 'touchStart' | 'touchMove' | 'touchEnd',
    points: { x: number; y: number; id: number }[],
  ) => {
    await cdp.send('Input.dispatchTouchEvent', { type, touchPoints: points });
  };
  const before = await page.locator('.leaflet-map-pane').getAttribute('style');
  await touch('touchStart', [{ id: 0, x, y }]);
  for (let i = 1; i <= 6; i++) await touch('touchMove', [{ id: 0, x: x + i * 12, y: y + i * 3 }]);
  await touch('touchEnd', []);
  await expect.poll(() => page.locator('.leaflet-map-pane').getAttribute('style')).not.toBe(before);
  await touch('touchStart', [
    { id: 0, x: x - 16, y },
    { id: 1, x: x + 16, y },
  ]);
  for (let i = 1; i <= 8; i++)
    await touch('touchMove', [
      { id: 0, x: x - 16 - i * 13, y },
      { id: 1, x: x + 16 + i * 13, y },
    ]);
  await touch('touchEnd', []);
  await expect(page.locator('.map-caption')).not.toContainText('城市全览');
  // Entering a region and pinching back out to overview returns cleanly to the home overview.
  await page.getByRole('button', { name: '返回城市全览', exact: true }).click();
  await page.locator('.pin-title').filter({ hasText: '圣水洞' }).click();
  await expect(page.locator('.region-detail h1')).toHaveText('圣水洞');
  await touch('touchStart', [
    { id: 2, x: x - 115, y: Math.round(bbox.y + 160) },
    { id: 3, x: x + 115, y: Math.round(bbox.y + 160) },
  ]);
  for (let i = 1; i <= 7; i++)
    await touch('touchMove', [
      { id: 2, x: x - 115 + i * 12, y: Math.round(bbox.y + 160) },
      { id: 3, x: x + 115 - i * 12, y: Math.round(bbox.y + 160) },
    ]);
  await touch('touchEnd', []);
  await expect(page.locator('.map-caption')).toHaveText('城市全览');
  await expect(page.locator('.region-pin')).toHaveCount(6);
  await expect(page.locator('.region-card')).toHaveCount(6);
  await expect(page.locator('.place-anchor')).toHaveCount(0);
});

test('browse the list without requesting street tiles', async ({ page }) => {
  const tiles: string[] = [];
  page.on('request', (r) => {
    if (
      r.url().includes('tile.openstreetmap.org/') ||
      r.url().includes('basemaps.cartocdn.com/') ||
      r.url().includes('tiles.openfreemap.org/')
    )
      tiles.push(r.url());
  });
  await page.goto('./');
  await page.getByRole('button', { name: '攻略列表', exact: true }).click();
  await page.locator('.region-card').filter({ hasText: '圣水洞' }).click();
  await expect(page.locator('.region-detail h1')).toHaveText('圣水洞');
  await page.locator('.place-row').first().click();
  await expect(page.locator('.details .source').first()).toBeVisible();
  expect(tiles).toEqual([]);
  await page.getByRole('button', { name: '探索地图', exact: true }).click();
  await expect(page.locator('.chosen')).toHaveCount(1);
});

test('toggle independent layers and recompute the list after panning', async ({ page }, info) => {
  test.skip(info.project.name !== 'desktop', 'Desktop controls and pointer pan');
  await page.goto('./');
  await page.getByRole('button', { name: '图层', exact: true }).click();
  await page.getByLabel('行政区边界').uncheck();
  await expect(page.locator('.district-label')).toHaveCount(0);
  await expect(page.locator('.region-pin')).toHaveCount(6);
  await page.getByLabel('旅游区域', { exact: true }).uncheck();
  await expect(page.locator('.region-pin')).toHaveCount(0);
  await page.getByLabel('放大时显示在线街道').uncheck();
  await page.getByRole('button', { name: '图层', exact: true }).click();
  await page.locator('.region-card').filter({ hasText: '明洞·乙支路与光化门' }).click();
  await page.getByLabel('仅看当前视野').check();
  const initialCount = await page.locator('.place-row').count();
  expect(initialCount).toBeGreaterThan(4);
  const area = (await page.locator('#map').boundingBox())!;
  await page.mouse.move(area.x + area.width * 0.45, area.y + area.height * 0.55);
  await page.mouse.down();
  await page.mouse.move(area.x + area.width * 0.92, area.y + area.height * 0.55, { steps: 12 });
  await page.mouse.up();
  await expect(page.locator('.place-row')).not.toHaveCount(initialCount);
});
