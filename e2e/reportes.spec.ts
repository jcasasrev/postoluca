import { expect, test } from '@playwright/test';
import { freshLogin } from './helpers';

test('los reportes reflejan una venta nueva y excluyen cancelados', async ({ page }) => {
  await freshLogin(page, 'admin');
  await page.click('[data-view=reportes]');
  await expect(page.locator('#reportDaySales')).toHaveText('$17,693.00'); // 10 tickets activos del seed, T-001277 cancelado fuera
  await expect(page.locator('#reportTickets')).toHaveText('10');
  await page.click('[data-view=venta]');
  await page.getByRole('button', { name: 'Agregar Cámara 29" Presta' }).click();
  await page.click('#payBtn');
  await page.fill('#cashReceived', '149');
  await page.click('#confirmPay');
  await page.click('#successNewSaleBtn');
  await page.click('[data-view=reportes]');
  await expect(page.locator('#reportDaySales')).toHaveText('$17,842.00');
  await expect(page.locator('#reportTickets')).toHaveText('11');
  await expect(page.locator('#salesChart rect')).toHaveCount(14);
});

test('el admin ve el consolidado por RFC y el cajero solo el aviso de acceso', async ({ page }) => {
  await freshLogin(page, 'admin');
  await page.click('[data-view=reportes]');
  await page.click('#consolidatedBtn');
  await expect(page.locator('#consolidatedRows')).toContainText('BDC850214KJ3');
  await expect(page.locator('#consolidatedRows')).toContainText('RLR120918AB4');
});

test('un cajero no tiene consolidado', async ({ page }) => {
  await freshLogin(page, 'cajero01');
  await page.click('[data-view=reportes]');
  await expect(page.getByText('requiere rol de administrador')).toBeVisible();
  await expect(page.locator('#consolidatedBtn')).toHaveCount(0);
});
