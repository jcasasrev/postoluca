import { expect, test } from '@playwright/test';
import { freshLogin } from './helpers';

test.beforeEach(async ({ page }) => {
  await freshLogin(page, 'admin');
  await page.click('[data-view=facturacion]');
});

test('lista los tickets de hoy con su estado y los elegibles para la global', async ({ page }) => {
  await expect(page.locator('[data-ticket=T-001283]')).toContainText('Facturado');
  await expect(page.locator('[data-ticket=T-001277]')).toContainText('Cancelado');
  await expect(page.locator('#invoiceEligibleTag')).toHaveText('3 elegibles para global');
});

test('facturar un ticket exige correo y RFC válidos y luego lo marca como facturado', async ({ page }) => {
  await page.locator('[data-ticket=T-001281]').getByRole('button', { name: 'Facturar' }).click();
  await page.click('#confirmInvoice');
  await expect(page.getByRole('alert')).toContainText('correo válido');
  await page.fill('#invoiceRfc', 'XX');
  await page.fill('#invoiceEmail', 'maria@correo.mx');
  await page.click('#confirmInvoice');
  await expect(page.getByRole('alert')).toContainText('RFC');
  await page.fill('#invoiceRfc', 'RUFM900512Q3');
  await page.click('#confirmInvoice');
  await expect(page.locator('.toast')).toContainText('A-000482');
  await expect(page.locator('[data-ticket=T-001281]')).toContainText('Timbrado');
  await expect(page.locator('[data-invoice=A-000482]')).toContainText('Individual');
});

test('la factura global se emite una sola vez al día y excluye lo ya facturado', async ({ page }) => {
  await page.click('#globalInvoiceBtn');
  await expect(page.getByRole('dialog')).toContainText('$1,368.00');
  await page.click('#confirmGlobal');
  await expect(page.locator('.toast')).toContainText('con 3 tickets');
  await expect(page.locator('#invoiceEligibleTag')).toHaveText('Factura global emitida');
  await expect(page.locator('#globalInvoiceBtn')).toBeDisabled();
});

test('cancelar una factura genera nota de crédito', async ({ page }) => {
  await page.locator('[data-ticket=T-001281]').getByRole('button', { name: 'Facturar' }).click();
  await page.fill('#invoiceEmail', 'maria@correo.mx');
  await page.click('#confirmInvoice');
  await page.locator('[data-invoice=A-000482]').getByRole('button', { name: 'Cancelar' }).click();
  await page.click('#confirmCancelInvoice');
  await expect(page.locator('.toast').last()).toContainText('nota de crédito A-000483');
  await expect(page.locator('[data-invoice=A-000482]')).toContainText('Cancelada');
  await expect(page.locator('[data-ticket=T-001281]')).toContainText('Pendiente');
});

test('sin conexión no se puede facturar', async ({ page }) => {
  await page.getByRole('button', { name: 'En línea' }).click();
  await page.getByLabel('Simular sin conexión').check({ force: true });
  await expect(page.getByRole('alert').first()).toContainText('no funcionan offline');
  await expect(page.locator('#globalInvoiceBtn')).toBeDisabled();
  await expect(page.locator('[data-ticket=T-001281]').getByRole('button', { name: 'Facturar' })).toBeDisabled();
});
