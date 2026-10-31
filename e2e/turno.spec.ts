import { expect, test } from '@playwright/test';
import { freshLogin } from './helpers';

test('el cajero no ve el esperado ni la vista de gerente', async ({ page }) => {
  await freshLogin(page, 'cajero01');
  await page.click('[data-view=turno]');
  await expect(page.locator('#expectedTotal')).toHaveText('•••••');
  await expect(page.getByLabel('Vista de gerente')).toHaveCount(0);
});

test('el admin activa la vista de gerente y ve esperado y diferencia', async ({ page }) => {
  await freshLogin(page, 'admin');
  await page.click('[data-view=turno]');
  await page.getByLabel('Vista de gerente').check({ force: true });
  await expect(page.locator('#expectedTotal')).toHaveText('$6,430.00');
  await expect(page.locator('#differenceTotal')).toHaveText('$0.00');
});

test('el corte X es informativo y deja el turno abierto', async ({ page }) => {
  await freshLogin(page, 'admin');
  await page.click('[data-view=turno]');
  await page.getByRole('button', { name: 'Corte X' }).click();
  await expect(page.locator('.receipt-preview')).toContainText('Corte informativo');
  await page.getByRole('button', { name: 'Cerrar', exact: true }).first().click();
  await expect(page.getByText('Turno abierto')).toBeVisible();
});

test('cierre Z con conteo exacto, aun con venta pendiente, y reapertura de turno', async ({ page }) => {
  await freshLogin(page, 'admin');
  await page.getByRole('button', { name: 'Agregar Cámara 29" Presta' }).click();
  await page.getByRole('button', { name: /Pendiente/ }).click();
  await page.click('[data-view=turno]');
  await expect(page.getByText('1 ticket en borrador')).toBeVisible();
  await page.click('#closeShiftBtn');
  await page.click('#confirmCloseShift');
  await expect(page.getByRole('heading', { name: 'Turno 12 cerrado' })).toBeVisible();
  await page.fill('#openFund', '1000');
  await page.click('#openShiftBtn');
  await expect(page.locator('h1').first()).toHaveText('Venta');
  await page.click('[data-view=turno]');
  await expect(page.getByRole('heading', { name: 'Turno 13' })).toBeVisible();
});

test('cierre con diferencia exige PIN de gerente', async ({ page }) => {
  await freshLogin(page, 'admin');
  await page.click('[data-view=turno]');
  await page.getByLabel('Piezas de $0.50').fill('1');
  await page.click('#closeShiftBtn');
  await expect(page.getByRole('alert').first()).toContainText('Sobran $0.50');
  await page.fill('#managerPin', '9999');
  await page.click('#confirmCloseShift');
  await expect(page.getByText('PIN de gerente incorrecto')).toBeVisible();
  await page.fill('#managerPin', '1234');
  await page.click('#confirmCloseShift');
  await expect(page.getByRole('heading', { name: 'Turno 12 cerrado' })).toBeVisible();
});

test('un retiro mayor al efectivo esperado se rechaza', async ({ page }) => {
  await freshLogin(page, 'admin');
  await page.click('[data-view=turno]');
  await page.click('#newMovementBtn');
  await page.fill('#movementAmount', '99999');
  await page.fill('#movementReason', 'Bóveda');
  await page.click('#saveMovement');
  await expect(page.getByText('excede el efectivo esperado')).toBeVisible();
});
