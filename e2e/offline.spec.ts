import { expect, test, type Page } from '@playwright/test';
import { freshLogin } from './helpers';

async function setOffline(page: Page, offline: boolean) {
  await page.locator('.topbar .status-pill').first().click();
  await page.getByLabel('Simular sin conexión').setChecked(offline, { force: true });
  await page.locator('.topbar .status-pill').first().click();
}

async function sellCash(page: Page, product: string, units: number, cash: string) {
  for (let i = 0; i < units; i++) await page.getByRole('button', { name: `Agregar ${product}` }).click();
  await page.click('#payBtn');
  await page.fill('#cashReceived', cash);
  await page.click('#confirmPay');
}

test('vender sin conexión encola la operación y al reconectar se sincroniza sola', async ({ page }) => {
  await freshLogin(page, 'cajero01');
  await setOffline(page, true);
  await expect(page.locator('.topbar .status-pill').first()).toContainText('Sin conexión');
  await sellCash(page, 'Cámara 29" Presta', 1, '149');
  await expect(page.getByText('En cola (sin conexión)')).toBeVisible(); // la venta no se pierde ni se bloquea
  await page.click('#successNewSaleBtn');
  await page.locator('.topbar .status-pill').first().click();
  await expect(page.locator('#outboxDetailsBtn')).toContainText('1 en cola');
  await page.locator('.topbar .status-pill').first().click();

  await setOffline(page, false);
  await expect(page.locator('.toast').last()).toContainText('Sincronizadas 1 operación');
  await page.locator('.topbar .status-pill').first().click();
  await expect(page.locator('#outboxDetailsBtn')).toContainText('0 en cola');
});

test('el rechazo por stock del sistema actual se muestra con su acción y nunca se descarta', async ({ page }) => {
  await freshLogin(page, 'admin'); // el admin puede vender sin existencia
  await sellCash(page, 'Frenos hidráulicos MT200', 4, '11120'); // stock 3: el sistema actual rechazará
  await page.click('#successNewSaleBtn');
  await page.locator('.topbar .status-pill').first().click();
  await page.click('#syncNowBtn');

  const panel = page.getByRole('dialog', { name: 'Sincronización' });
  await expect(panel).toBeVisible();
  await expect(panel.locator('#outboxRejected')).toHaveText('1');
  await expect(panel.getByRole('alert')).toContainText('Existencias insuficientes');
  await expect(panel.getByRole('alert')).toContainText('Refresca el inventario');

  await panel.getByRole('button', { name: 'Refrescar y reintentar' }).click();
  await expect(panel.locator('#outboxPending')).toHaveText('1');
  await page.click('#syncPanelBtn');
  await expect(panel.locator('#outboxRejected')).toHaveText('1'); // sigue en la cola: nada se pierde en silencio

  // La única salida es resolverla de forma explícita: cancelar el ticket con PIN revierte inventario y turno.
  await panel.getByRole('button', { name: 'Cancelar ticket' }).click();
  await page.fill('#cancelTicketPin', '0000');
  await page.click('#confirmCancelTicket');
  await expect(page.getByText('PIN de gerente incorrecto')).toBeVisible();
  await page.fill('#cancelTicketPin', '1234');
  await page.click('#confirmCancelTicket');
  await expect(page.locator('.toast').last()).toContainText('Ticket cancelado');
  await expect(panel.locator('#outboxRejected')).toHaveText('0');
});

test('el panel de sincronización muestra la cola de la empresa activa', async ({ page }) => {
  await freshLogin(page, 'admin');
  await sellCash(page, 'Cámara 29" Presta', 1, '149');
  await page.click('#successNewSaleBtn');
  await page.locator('.topbar .status-pill').first().click();
  await page.click('#outboxDetailsBtn');
  const panel = page.getByRole('dialog', { name: 'Sincronización' });
  await expect(panel.locator('#outboxPending')).toHaveText('1');
});
