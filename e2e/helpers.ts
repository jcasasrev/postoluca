import type { Page } from '@playwright/test';

/** Reinicia IndexedDB y sesión para que cada prueba parta de los seeds. */
export async function freshLogin(page: Page, user: 'admin' | 'cajero01' = 'cajero01') {
  await page.goto('/');
  await page.evaluate(async () => {
    sessionStorage.clear();
    await new Promise<void>((resolve) => {
      const req = indexedDB.deleteDatabase('rodada-pos');
      req.onsuccess = req.onerror = req.onblocked = () => resolve();
    });
  });
  await page.reload();
  await page.fill('#loginUser', user);
  await page.fill('#loginPassword', user === 'admin' ? 'admin123' : '1234');
  await page.click('button[type=submit]');
  await page.locator('.product-card').first().waitFor();
}
