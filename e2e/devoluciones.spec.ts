import { expect, test } from '@playwright/test';
import { freshLogin } from './helpers';

test.beforeEach(async ({ page }) => {
  await freshLogin(page, 'admin');
  await page.click('[data-view=devoluciones]');
});

test('folio inexistente muestra aviso', async ({ page }) => {
  await page.fill('#returnSearch', 'T-999999');
  await page.click('#returnSearchBtn');
  await expect(page.getByText('No se encontró un ticket')).toBeVisible();
});

test('devolución parcial con PIN registra DV-0001 y bloquea repetirla completa', async ({ page }) => {
  await page.fill('#returnSearch', 'T-001281');
  await page.click('#returnSearchBtn');
  await expect(page.locator('.return-sale')).toContainText('T-001281');
  const plus = page.getByRole('button', { name: 'Agregar una pieza' });
  await plus.first().click();
  await plus.first().click();
  await expect(plus.first()).toBeDisabled(); // no se puede exceder lo vendido (2)
  await expect(page.locator('#returnPieces')).toHaveText('2');
  await expect(page.locator('#returnTotal')).toHaveText('$298.00');
  await page.click('#registerReturn');
  await page.fill('#returnManagerPin', '0000');
  await page.click('#confirmReturnAuth');
  await expect(page.getByText('PIN de gerente incorrecto')).toBeVisible();
  await page.fill('#returnManagerPin', '1234');
  await page.click('#confirmReturnAuth');
  await expect(page.locator('#returnSuccessTitle')).toHaveText('Devolución DV-0001 registrada');
  await page.fill('#returnSearch', 'T-001281');
  await page.click('#returnSearchBtn');
  await expect(page.getByText('Devuelto por completo')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Agregar una pieza' }).first()).toBeDisabled();
});

test('un ticket facturado avisa que genera nota de crédito', async ({ page }) => {
  await page.fill('#returnSearch', 'T-001283');
  await page.click('#returnSearchBtn');
  await expect(page.getByText('Ticket facturado: se generará una nota de crédito')).toBeVisible();
});

test('cambio de mercancía calcula la diferencia a devolver', async ({ page }) => {
  await page.fill('#returnSearch', 'T-001279');
  await page.click('#returnSearchBtn');
  await page.getByRole('button', { name: 'Agregar una pieza' }).nth(1).click(); // guantes $690
  await page.getByRole('button', { name: 'Cambio de mercancía' }).click();
  await page.getByRole('button', { name: /Cámara 29" Presta/ }).click(); // $149
  await expect(page.getByText('Diferencia a devolver')).toBeVisible();
  await expect(page.locator('#returnTotal')).toHaveText('$541.00');
});
