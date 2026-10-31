import { expect, test } from '@playwright/test';
import { freshLogin } from './helpers';

test.beforeEach(async ({ page }) => {
  await freshLogin(page);
  await page.getByRole('button', { name: 'Agregar Cámara 29" Presta' }).click(); // $149.00
});

test('efectivo menor al total deshabilita Cobrar y muestra cuánto falta', async ({ page }) => {
  await page.click('#payBtn');
  await page.fill('#cashReceived', '100');
  await expect(page.locator('#confirmPay')).toBeDisabled();
  await expect(page.locator('#changeDue')).toContainText('$49.00');
});

test('efectivo suficiente cobra, calcula cambio, imprime y vacía el ticket', async ({ page }) => {
  await page.click('#payBtn');
  await page.fill('#cashReceived', '200');
  await expect(page.locator('#changeDue')).toHaveText('$51.00');
  await page.click('#confirmPay');
  await expect(page.getByText('Venta cobrada').first()).toBeVisible();
  await expect(page.locator('#successChange')).toHaveText('$51.00');
  await expect(page.locator('#printStatus')).toContainText('enviado');
  await expect(page.locator('.ticket-preview')).toContainText('Este ticket no es un CFDI');
  await page.click('#successNewSaleBtn');
  await expect(page.locator('.ticket-empty')).toBeVisible();
  await expect(page.locator('.ticket-folio')).toHaveText('T2-000802');
});

test('pago mixto que no suma el total no se puede confirmar', async ({ page }) => {
  await page.click('#payBtn');
  await page.getByRole('tab', { name: 'Mixto' }).click();
  await page.fill('#mixedCash', '50');
  await page.fill('#mixedCard', '50');
  await expect(page.locator('#confirmPay')).toBeDisabled();
  await page.fill('#mixedCard', '99');
  await expect(page.locator('#confirmPay')).toBeEnabled();
});

test('cancelar el cobro conserva el ticket', async ({ page }) => {
  await page.click('#payBtn');
  await page.getByRole('button', { name: 'Cancelar' }).click();
  await expect(page.locator('.ticket-line')).toHaveCount(1);
});
