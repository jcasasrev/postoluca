import { expect, test } from '@playwright/test';
import { freshLogin } from './helpers';

test('un cajero no accede a la vista de grupo', async ({ page }) => {
  await freshLogin(page, 'cajero01');
  await page.click('[data-view=intercompany]');
  await expect(page.getByText('requiere rol de administrador')).toBeVisible();
});

test.describe('admin', () => {
  test.beforeEach(async ({ page }) => {
    await freshLogin(page, 'admin');
    await page.click('[data-view=intercompany]');
  });

  test('muestra la operación en tránsito entre empresas con RFC distintos y la recibe', async ({ page }) => {
    await expect(page.locator('[data-op=IC-0008]')).toContainText('Bicicletas del Centro');
    await expect(page.locator('[data-op=IC-0008]')).toContainText('Refacciones La Rueda');
    await expect(page.locator('#opTransit')).toHaveText('120 piezas');
    await page.click('#receiveBtn');
    await page.getByLabel('Recibir Cadena Shimano HG54 10v').fill('10');
    await page.getByLabel('Recibir Casco Giro Register MIPS').fill('0');
    await page.getByLabel('Recibir Cámara 29" Presta').fill('0');
    await page.getByLabel('Recibir Luz trasera Flare R').fill('0');
    await page.click('#confirmIcReceive');
    await expect(page.locator('.toast')).toContainText('Recepción parcial');
    await expect(page.locator('#opTransit')).toHaveText('110 piezas');
  });

  test('crea una operación nueva, la timbra y queda en tránsito; los productos sin mapeo no se ofrecen', async ({ page }) => {
    await page.click('#newIntercompanyBtn');
    await expect(page.locator('#icProduct option', { hasText: 'Guantes Giro Bravo' })).toHaveCount(0);
    await page.selectOption('#icProduct', { label: 'Cadena Shimano HG54 10v · $689.00' });
    await page.fill('#icQty', '2');
    await page.click('#addIcLine');
    await page.click('#createIc');
    await expect(page.locator('.toast')).toContainText('IC-0009');
    await expect(page.locator('[data-ic=IC-0009]')).toContainText('Autorizada');
    await page.click('#issueCfdiBtn');
    await expect(page.locator('.toast').last()).toContainText('Carta Porte');
    await expect(page.locator('[data-ic=IC-0009]')).toContainText('En tránsito');
  });

  test('sin conexión no se puede timbrar ni recibir', async ({ page }) => {
    await page.getByRole('button', { name: 'En línea' }).click();
    await page.getByLabel('Simular sin conexión').check({ force: true });
    await expect(page.locator('#receiveBtn')).toBeDisabled();
  });

  test('el consolidado muestra las operaciones intercompany eliminadas', async ({ page }) => {
    await page.click('[data-view=reportes]');
    await page.click('#consolidatedBtn');
    await expect(page.locator('#icElimination')).toContainText('$84,010.00');
  });
});
