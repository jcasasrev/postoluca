import { expect, test } from '@playwright/test';

test.beforeEach(async ({ page }) => {
  await page.goto('/');
  await page.evaluate(() => { sessionStorage.clear(); });
  await page.reload();
});

test('login incorrecto muestra error y no entra', async ({ page }) => {
  await page.fill('#loginUser', 'admin');
  await page.fill('#loginPassword', 'mal');
  await page.click('button[type=submit]');
  await expect(page.getByRole('alert')).toContainText('incorrectos');
});

test('cajero01 entra a Venta y ve su caja', async ({ page }) => {
  await page.fill('#loginUser', 'cajero01');
  await page.fill('#loginPassword', '1234');
  await page.click('button[type=submit]');
  await expect(page.locator('h1').first()).toHaveText('Venta');
  await expect(page.locator('.context-row')).toContainText('Caja 01');
});

test('no se puede cambiar de empresa con turno abierto', async ({ page }) => {
  await page.fill('#loginUser', 'admin');
  await page.fill('#loginPassword', 'admin123');
  await page.click('button[type=submit]');
  await page.click('.company-switch');
  await page.getByRole('button', { name: /Refacciones La Rueda/ }).click();
  await expect(page.getByRole('alert')).toContainText('turno abierto');
});
