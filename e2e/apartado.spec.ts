import { expect, test } from '@playwright/test';
import { freshLogin } from './helpers';

const addCamera = (page: import('@playwright/test').Page) =>
  page.getByRole('button', { name: 'Agregar Cámara 29" Presta' }).click();

async function pickCustomer(page: import('@playwright/test').Page, name: RegExp) {
  await page.locator('.ticket-customer').click();
  await page.getByRole('button', { name }).click();
}

test('apartado exige cliente identificado', async ({ page }) => {
  await freshLogin(page, 'cajero01');
  await addCamera(page);
  await page.getByRole('button', { name: 'Apartado' }).click();
  await expect(page.getByRole('alert')).toContainText('cliente identificado');
});

test('anticipo menor al 20% se rechaza y con el mínimo crea el apartado', async ({ page }) => {
  await freshLogin(page, 'cajero01');
  await addCamera(page);
  await pickCustomer(page, /María Fernanda/);
  await page.getByRole('button', { name: 'Apartado' }).click();
  await expect(page.locator('#layawayDeposit')).toHaveValue('29.80');
  await page.fill('#layawayDeposit', '1');
  await page.click('#confirmLayaway');
  await expect(page.getByRole('alert')).toContainText('anticipo mínimo es el 20%');
  await page.fill('#layawayDeposit', '29.80');
  await page.click('#confirmLayaway');
  await expect(page.getByText('Apartado creado').first()).toBeVisible();
  await expect(page.getByText('AP-0003')).toBeVisible();
  await expect(page.getByText('1 piezas reservadas')).toBeVisible();
});

test('venta a crédito de un cajero requiere PIN de supervisor', async ({ page }) => {
  await freshLogin(page, 'cajero01');
  await addCamera(page);
  await pickCustomer(page, /Taller La Cadena/);
  await page.getByRole('button', { name: 'Crédito', exact: true }).click();
  await expect(page.locator('#creditPin')).toBeVisible();
  await page.click('#confirmCredit');
  await expect(page.locator('.toast')).toContainText('PIN de un supervisor');
  await page.fill('#creditPin', '1234');
  await page.click('#confirmCredit');
  await expect(page.locator('.toast').last()).toContainText('a crédito guardada');
  await expect(page.locator('.ticket-empty')).toBeVisible();
});

test('registrar un abono reduce el saldo del apartado y el pago excedido se bloquea', async ({ page }) => {
  await freshLogin(page, 'admin');
  await page.click('[data-view=pagos]');
  const card = page.locator('[data-account=AP-0001]');
  await expect(card).toContainText('$1,590.00');
  await card.getByRole('button', { name: 'Registrar abono' }).click();
  await page.fill('#paymentAmount', '99999');
  await expect(page.locator('#confirmAccountPayment')).toBeDisabled();
  await page.fill('#paymentAmount', '500');
  await expect(page.locator('#paymentApplied')).toHaveText('$500.00');
  await page.click('#confirmAccountPayment');
  await expect(page.locator('.toast')).toContainText('PG-0003');
  await expect(page.locator('[data-account=AP-0001]')).toContainText('$1,090.00');
});
