import { chromium, type FullConfig } from '@playwright/test';

const ROUTES = [
  '/workspace',
  '/processes/brunch-orders',
  '/processes/brunch-orders-direct',
  '/workbench',
];

export default async function warmRoutes(config: FullConfig) {
  const baseURL = config.projects[0]?.use.baseURL;
  if (!baseURL) return;
  const browser = await chromium.launch();
  const page = await browser.newPage();
  for (const route of ROUTES) {
    await page.goto(new URL(route, baseURL).href, {
      waitUntil: 'networkidle',
      timeout: 180_000,
    });
  }
  await browser.close();
}
