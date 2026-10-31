import { expect, test } from '@playwright/test';
import { freshLogin } from './helpers';

test.beforeEach(async ({ page }) => freshLogin(page));

test('con el carrito vacío Cobrar está deshabilitado', async ({ page }) => {
  await expect(page.locator('.ticket-empty')).toBeVisible();
  await expect(page.locator('#payBtn')).toBeDisabled();
});

test('buscar sin acentos encuentra el producto y sin coincidencias muestra aviso', async ({ page }) => {
  await page.fill('#productSearch', 'camara');
  await expect(page.locator('.product-card')).toHaveCount(1);
  await expect(page.locator('.product-card')).toContainText('Cámara 29" Presta');
  await page.fill('#productSearch', 'zzzxxx');
  await expect(page.getByText('Sin resultados')).toBeVisible();
});

test('agregar productos actualiza ticket, IVA y habilita Cobrar', async ({ page }) => {
  await page.getByRole('button', { name: 'Agregar Cámara 29" Presta' }).click();
  await page.getByRole('button', { name: 'Agregar Cámara 29" Presta' }).click();
  await expect(page.locator('.ticket-line')).toHaveCount(1);
  await expect(page.locator('.total-amount')).toHaveText('$298.00');
  await expect(page.locator('.summary-row').nth(1)).toContainText('$41.10');
  await expect(page.locator('#payBtn')).toBeEnabled();
});

test('el cajero no excede el stock disponible', async ({ page }) => {
  const frenos = page.getByRole('button', { name: 'Agregar Frenos hidráulicos MT200' });
  await frenos.click(); // alterno tiene 1
  await frenos.click();
  await expect(page.locator('.toast')).toContainText('Stock insuficiente');
  await expect(page.locator('.qty-value')).toHaveText('1');
});

test('guardar como pendiente y recuperar restaura el ticket', async ({ page }) => {
  await page.getByRole('button', { name: 'Agregar Cámara 29" Presta' }).click();
  await page.getByRole('button', { name: /Pendiente/ }).click();
  await expect(page.locator('.ticket-empty')).toBeVisible();
  await expect(page.locator('.pending-link b')).toHaveText('1');
  await page.locator('.pending-link').click();
  await page.getByRole('button', { name: 'Recuperar' }).click();
  await expect(page.locator('.ticket-line')).toHaveCount(1);
  await expect(page.locator('.pending-link b')).toHaveText('0');
});

test('cambiar de cliente se refleja en el ticket', async ({ page }) => {
  await page.locator('.ticket-customer').click();
  await page.getByRole('button', { name: /Taller La Cadena/ }).click();
  await expect(page.locator('.ticket-customer-name')).toHaveText('Taller La Cadena');
});

test('la promoción vigente descuenta en el ticket y el cobro usa el total con descuento', async ({ page }) => {
  await expect(page.locator('#promoText')).toContainText('Multiherramienta Topeak al 20%');
  await page.getByRole('button', { name: 'Agregar Multiherramienta Topeak' }).click();
  await expect(page.locator('#promoRow')).toContainText('−$164.00');
  await expect(page.locator('.total-amount')).toHaveText('$656.00');
  await page.click('#payBtn');
  await page.fill('#cashReceived', '656');
  await expect(page.locator('#confirmPay')).toBeEnabled();
  await page.click('#confirmPay');
  await expect(page.locator('.ticket-preview')).toContainText('$656.00');
});
