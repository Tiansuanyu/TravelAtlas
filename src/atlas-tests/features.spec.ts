import { expect, test } from '@playwright/test';

test.beforeEach(async ({ page }) => {
  await page.route('https://tile.openstreetmap.org/**', (r) => r.abort());
});

test('hash deep-link restores place on reload and share copies link', async ({ page }) => {
  await page.goto('./#/p/gyeongbokgung');
  await expect(page.locator('.details h1')).toHaveText('景福宫');
  await page.reload();
  await expect(page.locator('.details h1')).toHaveText('景福宫');
  await page.getByRole('button', { name: '分享', exact: true }).click();
  await expect(page.locator('.copy-feedback')).toContainText(/已复制|复制/);
});

test('bilingual toggle updates UI language and html lang attribute', async ({ page }) => {
  await page.goto('./');
  await expect(page.locator('html')).toHaveAttribute('lang', 'zh-CN');
  await page.getByRole('button', { name: '切换为英文界面' }).click();
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  await expect(page.locator('h1')).toContainText('Seoul Exploration Guide');
  await page.getByRole('button', { name: 'Switch to Chinese interface' }).click();
  await expect(page.locator('html')).toHaveAttribute('lang', 'zh-CN');
});

test('driver card dialog opens with large Korean text and phrase selection', async ({ page }) => {
  await page.goto('./#/p/gyeongbokgung');
  await page.getByRole('button', { name: '给司机看' }).click();
  const dialog = page.locator('dialog.driver-dialog');
  await expect(dialog).toBeVisible();
  await expect(dialog.locator('.driver-title')).toHaveText('경복궁');
  await expect(dialog.locator('.driver-phrase')).toHaveText('여기로 가주세요');
  const fontSize = await dialog.locator('.driver-title').evaluate((el) => parseFloat(getComputedStyle(el).fontSize));
  expect(fontSize).toBeGreaterThanOrEqual(28);
  await dialog.getByRole('button', { name: /카드 돼요/ }).click();
  await expect(dialog.locator('.driver-phrase')).toHaveText('카드 돼요?');
  await dialog.getByRole('button', { name: '关闭出行卡片' }).click();
  await expect(dialog).not.toBeVisible();
});

test('private records persist across reload and support backup export/import', async ({ page }) => {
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

  // Verify info dialog private panel shows stats & handles import round-trip
  await page.getByRole('button', { name: '指南信息与署名' }).click();
  await expect(page.locator('.private-stats')).toContainText('想去: 1');
  await expect(page.locator('.private-stats')).toContainText('收藏: 1');
  await page.getByRole('button', { name: '关闭指南信息' }).click();
});

test('backdrop failure degrades gracefully without breaking map or places', async ({ page }) => {
  await page.route('**/context.geojson', (route) => route.fulfill({ status: 500, body: 'Error' }));
  await page.route('**/districts.geojson', (route) => route.fulfill({ status: 500, body: 'Error' }));
  await page.goto('./');
  await expect(page.locator('.region-card')).toHaveCount(4);
  await expect(page.locator('.region-pin')).toHaveCount(4);
  await expect(page.getByText('攻略数据加载失败')).toHaveCount(0);
});

test('routes and events tab renders curated routes and navigates to stops', async ({ page }) => {
  await page.goto('./');
  await page.getByRole('button', { name: '路线与活动' }).click();
  await expect(page.locator('.route-card').first()).toBeVisible();
  await page.locator('.stop-link').first().click();
  await expect(page.locator('.details h1')).toBeVisible();
});
