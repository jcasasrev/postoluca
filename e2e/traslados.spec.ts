import { expect, test } from '@playwright/test';
import { freshLogin } from './helpers';

test.beforeEach(async ({ page }) => {
  await freshLogin(page, 'admin');
  await page.click('[data-view=inventario]');
});

test('existencias muestran bajo mínimo y el filtro lo aísla', async ({ page }) => {
  await expect(page.locator('#inventoryBody tr').first()).toBeVisible();
  const all = await page.locator('#inventoryBody tr').count();
  await page.getByLabel('Solo bajo mínimo').check();
  const low = await page.locator('#inventoryBody tr').count();
  expect(low).toBeGreaterThan(0);
  expect(low).toBeLessThan(all);
});

test('el ajuste exige motivo y bloquea el stock negativo', async ({ page }) => {
  await page.getByRole('button', { name: 'Ajustar Frenos hidráulicos MT200' }).click();
  await page.fill('#adjustDelta', '-99');
  await page.fill('#adjustReason', 'Merma');
  await page.click('#saveAdjust');
  await expect(page.getByRole('alert')).toContainText('bloqueado');
  await page.fill('#adjustDelta', '-1');
  await page.fill('#adjustReason', '');
  await page.click('#saveAdjust');
  await expect(page.getByText('Escribe el motivo')).toBeVisible();
  await page.fill('#adjustReason', 'Merma');
  await page.click('#saveAdjust');
  await expect(page.locator('.toast')).toContainText('Ajuste aplicado');
});

test('traslado completo: surtir, recepción parcial y recepción final', async ({ page }) => {
  await page.getByRole('tab', { name: /Pedidos y traslados/ }).click();
  const row = page.locator('[data-transfer=PED-0043]');
  await expect(row).toContainText('Por surtir');
  await row.getByRole('button', { name: 'Ver' }).click();
  await page.click('#fulfillTransferBtn');
  await page.click('#confirmTransferAction');
  await expect(page.locator('.toast')).toContainText('Guía GT-0043');
  await expect(row).toContainText('En tránsito');

  await page.click('#receiveTransferBtn'); // el panel sigue abierto en modo detalle tras surtir
  await page.getByLabel('Cantidad de Casco Giro Register MIPS').fill('2');
  await page.getByLabel('Cantidad de Guantes Giro Bravo').fill('0');
  await page.click('#confirmTransferAction');
  await expect(page.locator('.toast').last()).toContainText('GR-0043-01');
  await expect(row).toContainText('Recepción parcial');

  await page.click('#receiveTransferBtn');
  await page.click('#confirmTransferAction');
  await expect(page.locator('.toast').last()).toContainText('GR-0043-02');
  await page.getByRole('button', { name: 'Cerrar', exact: true }).first().click();
  await expect(row).toContainText('Recibida');
});

test('crear un pedido nuevo lo deja por surtir y exige partidas', async ({ page }) => {
  await page.getByRole('tab', { name: /Pedidos y traslados/ }).click();
  await page.click('#requestTransferBtn');
  await page.click('#confirmTransfer');
  await expect(page.getByText('Agrega al menos una partida')).toBeVisible();
  await page.selectOption('#requestProduct', { label: 'Cadena Shimano HG54 10v (CAD-SH10)' });
  await page.fill('#requestQty', '3');
  await page.click('#addRequestLine');
  await page.click('#confirmTransfer');
  await expect(page.locator('.toast')).toContainText('PED-0044');
  await expect(page.locator('[data-transfer=PED-0044]')).toContainText('Por surtir');
});
