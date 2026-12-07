import { expect, test } from '@playwright/test';

test.beforeEach(async ({ page }) => {
  await page.route('https://tile.openstreetmap.org/**', (r) => r.abort());
  await page.route('https://*.basemaps.cartocdn.com/**', (r) => r.abort());
  await page.route('https://tiles.openfreemap.org/**', (r) => r.abort());
});

test('hash deep-link restores place on reload and dark mode toggles cleanly', async ({ page }) => {
  await page.goto('./#/p/gyeongbokgung');
  await expect(page.locator('.details h1')).toHaveText('景福宫');
  await page.reload();
  await expect(page.locator('.details h1')).toHaveText('景福宫');
  await expect(page.getByRole('button', { name: '分享' })).toHaveCount(0);
  await page.getByRole('button', { name: '切换暗夜模式' }).click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await page.getByRole('button', { name: '切换浅色模式' }).click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
});

test('practical info renders verified transit and hours on place detail', async ({ page }) => {
  await page.goto('./#/p/kyobo-gwanghwamun');
  await expect(page.locator('.practical-card')).toBeVisible();
  await expect(page.locator('.transit-chip')).toContainText('光化门站');
  await expect(page.locator('.practical-card')).toContainText('09:30–22:00');
});

test('private records persist across reload and support filtering and stats', async ({ page }) => {
  await page.goto('./#/p/gyeongbokgung');
  await page.getByRole('button', { name: '想去', exact: true }).click();
  await page.getByRole('button', { name: '收藏', exact: true }).click();
  await page.locator('.private-note-box textarea').fill('上午先看守门将换岗');
  await page.locator('.spent-field input').fill('3000');
  await page.getByRole('button', { name: '保存记录' }).click();
  await expect(page.locator('.note-feedback')).toContainText('已保存到本机');

  await page.reload();
  await expect(page.getByRole('button', { name: '想去', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByRole('button', { name: '收藏', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('.private-note-box textarea')).toHaveValue('上午先看守门将换岗');

  // Toggle visited on then off, and clear note; verify cleared state survives reload
  await page.getByRole('button', { name: '去过', exact: true }).click();
  await expect(page.locator('.private-toggles .priv-btn').nth(1)).toHaveAttribute('aria-pressed', 'true');
  await page.locator('.private-toggles .priv-btn').nth(1).click();
  await expect(page.locator('.private-toggles .priv-btn').nth(1)).toHaveAttribute('aria-pressed', 'false');
  await page.locator('.private-note-box textarea').fill('');
  await page.getByRole('button', { name: '保存记录' }).click();
  await expect(page.locator('.note-feedback')).toContainText('已保存到本机');
  await page.reload();
  await expect(page.locator('.private-toggles .priv-btn').nth(1)).toHaveAttribute('aria-pressed', 'false');
  await expect(page.locator('.private-note-box textarea')).toHaveValue('');

  // Filter by starred in place list
  await page.getByRole('button', { name: '返回地点列表' }).click();
  await page.locator('.private-chips').getByRole('button', { name: /收藏/ }).click();
  await expect(page.locator('.place-row')).toHaveCount(1);
  await expect(page.locator('.place-row').first()).toContainText('景福宫');

  // Verify info dialog private panel shows stats
  await page.getByRole('button', { name: '指南信息与署名' }).click();
  await expect(page.locator('.private-stats')).toContainText('想去: 1');
  await expect(page.locator('.private-stats')).toContainText('收藏: 1');
  await page.getByRole('button', { name: '关闭指南信息' }).click();
});

test('backdrop failure degrades gracefully without breaking map or places', async ({ page }) => {
  await page.route('**/context.geojson', (route) => route.fulfill({ status: 500, body: 'Error' }));
  await page.route('**/districts.geojson', (route) => route.fulfill({ status: 500, body: 'Error' }));
  await page.goto('./');
  await expect(page.locator('.region-card')).toHaveCount(6);
  await expect(page.locator('.region-pin')).toHaveCount(6);
  await expect(page.getByText('攻略数据加载失败')).toHaveCount(0);
});

test('events tab displays trip window events without routes', async ({ page }) => {
  await page.goto('./');
  await page.getByRole('button', { name: '限时活动' }).click();
  await expect(page.locator('.events-section h2')).toHaveText('限时活动');
  await expect(page.locator('.route-card')).toHaveCount(0);
  await expect(page.locator('.event-card')).toHaveCount(23);
  await page.locator('.event-card .mini-action').first().click();
  await expect(page.locator('.details')).toBeVisible();
});

test('overview map locks zoom-out at Seoul bounds', async ({ page }) => {
  await page.goto('./');
  await expect(page.locator('.region-pin')).toHaveCount(6);
  const zoomOut = page.getByRole('button', { name: '缩小地图' });
  await expect(zoomOut).toBeDisabled();
  await page.getByRole('button', { name: '放大地图' }).click();
  await expect(zoomOut).toBeEnabled();
});
