import { expect, test } from '@playwright/test';

test('the inspector names where an element’s styles are written', async ({
  page,
  colorScheme,
}) => {
  test.skip(colorScheme === 'dark', 'The lookup is theme-independent.');
  await page.goto('/processes/brunch-orders');
  const inputs = page.getByRole('button', { name: /^Inputs/ }).first();
  await expect(inputs).toBeVisible();

  await page.keyboard.press('Control+Shift+Backquote');
  const panel = page.getByRole('region', { name: 'Style inspector' });
  await expect(panel).toContainText('Point at an element');

  const box = (await inputs.boundingBox())!;
  const padding = { x: 5, y: box.height / 2 };
  await page.mouse.move(box.x + padding.x, box.y + padding.y);
  await expect(panel).toContainText('<button>');
  const source = panel.locator('.spi-source');
  await expect(source.getByRole('link').first()).toHaveText(
    /^process-header\.tsx:\d+$/,
  );
  await expect(source).toContainText(/Rendered in\s*ProcessHeader\b/);
  const utility = panel
    .locator('.spi-row')
    .filter({ hasText: /^control-header-button(?!-)/ })
    .first();
  await expect(utility.getByRole('link').first()).toHaveText(
    /^process-header\.css:\d+$/,
  );
  await expect(utility).toContainText(
    /written in\s*process-header\.tsx:\d+\s*\(FACE\)/,
  );
  await expect(utility).toContainText('--sp-header-button-face-top');
  await expect(utility).toContainText(/= #[0-9a-f]{6}/);
  await expect(panel).toContainText('--text-dense ← @theme');
  const face = panel.locator('.spi-row').filter({
    has: page.locator('summary code', { hasText: /^control-face$/ }),
  });
  await expect(face).toContainText('background-image');
  await expect(face).toContainText(
    /--control-face-top = #[0-9a-f]{6} ← (interact:)?control-header-button-[a-z]+/,
  );
  await expect(face).toContainText(
    /--(radix-[a-z]+-11|sp-neutral-\d+) = #[0-9a-f]{6} ← :root/,
  );
  await expect(utility).toContainText(
    /read by [^→]*\bcontrol-face · background-image/,
  );

  await inputs.click({ position: padding });
  await expect(inputs).not.toHaveAttribute('aria-current', 'true');
  await page.mouse.move(5, 5);
  await expect(panel).toContainText('<button>');

  await page.keyboard.press('Escape');
  await page.keyboard.press('Escape');
  await expect(panel).toHaveCount(0);
});

test('holding Option peeks, and Option-click pins past the key', async ({
  page,
  colorScheme,
}) => {
  test.skip(colorScheme === 'dark', 'The gesture is theme-independent.');
  await page.goto('/processes/brunch-orders');
  const inputs = page.getByRole('button', { name: /^Inputs/ }).first();
  await expect(inputs).toBeVisible();
  const panel = page.getByRole('region', { name: 'Style inspector' });
  const box = (await inputs.boundingBox())!;
  const padding = { x: 5, y: box.height / 2 };
  await inputs.hover({ position: padding });

  await page.keyboard.down('Alt');
  await expect(panel).toContainText('<button>');
  await page.keyboard.up('Alt');
  await expect(panel).toHaveCount(0);

  await page.keyboard.down('Alt');
  await expect(panel).toBeVisible();
  await page.keyboard.down('Shift');
  await expect(panel).toHaveCount(0);
  await page.keyboard.up('Shift');
  await page.keyboard.up('Alt');

  await page.keyboard.down('Alt');
  await inputs.click({ position: padding, modifiers: ['Alt'] });
  await page.keyboard.up('Alt');
  await expect(panel).toContainText('<button>');
  await expect(inputs).not.toHaveAttribute('aria-current', 'true');
  await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
  await panel.getByRole('button', { name: 'Copy reference' }).press('Enter');
  await expect(panel.getByRole('status')).toHaveText('Copied');
  const reference = await page.evaluate(() => navigator.clipboard.readText());
  expect(reference).toContain('Page: /processes/brunch-orders');
  expect(reference).toMatch(/Source: .*process-header\.tsx:\d+/);
  expect(reference).toMatch(/Component: \S+/);
  const selector = reference.split('Selector: ')[1]!;
  expect(
    await inputs.evaluate((element, css) => {
      const matches = document.querySelectorAll(css);
      return matches.length === 1 && matches[0] === element;
    }, selector),
  ).toBe(true);

  await page.keyboard.press('Escape');
  await page.keyboard.press('Escape');
  await expect(panel).toHaveCount(0);

  await page
    .getByRole('button', { name: 'Search processes', exact: true })
    .click();
  await page.getByRole('searchbox', { name: 'Search processes' }).focus();
  await page.keyboard.down('Alt');
  await expect(panel).toHaveCount(0);
  await page.keyboard.up('Alt');
});

test('Option-click on the sidebar handle still resets it', async ({
  page,
  colorScheme,
}) => {
  test.skip(colorScheme === 'dark', 'The gesture is theme-independent.');
  await page.goto('/processes/brunch-orders');
  const handle = page.locator('.sidebar-handle[data-side="left"]');
  await expect(handle).toHaveAttribute('aria-valuenow', '250');
  await handle.focus();
  await page.keyboard.press('ArrowRight');
  await expect(handle).not.toHaveAttribute('aria-valuenow', '250');

  await handle.click({ modifiers: ['Alt'] });
  await expect(handle).toHaveAttribute('aria-valuenow', '250');
  await expect(
    page.getByRole('region', { name: 'Style inspector' }),
  ).toHaveCount(0);
});

test('a shadow brought in by @apply traces to the rule that sets its colour, and the filter finds it', async ({
  page,
  colorScheme,
}) => {
  test.skip(colorScheme === 'dark', 'The lookup is theme-independent.');
  await page.goto('/processes/brunch-orders');
  const row = page.locator('li.process-menu-row[data-current]');
  await expect(row).toBeVisible();
  const box = (await row.boundingBox())!;
  const centre = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
  const panel = page.getByRole('region', { name: 'Style inspector' });
  const head = panel.locator('.spi-head strong');

  await page.mouse.move(centre.x, centre.y);
  await page.keyboard.down('Alt');
  await expect(head).toHaveText(/^</);
  await page.mouse.click(centre.x, centre.y);
  await page.keyboard.up('Alt');
  for (let step = 0; step < 6; step += 1) {
    if ((await head.innerText()).startsWith('<li>')) break;
    await panel.getByRole('button', { name: 'Parent' }).click();
  }
  await expect(head).toHaveText(/^<li>/);

  await panel.getByRole('searchbox').fill('shadow');
  const current = panel
    .locator('.spi-row:not([data-idle])')
    .filter({
      has: page.locator('summary code', {
        hasText: /^\.process-menu-row$/,
      }),
    })
    .first();
  await expect(current).toContainText('box-shadow');
  await expect(current).toContainText(
    /--control-highlight = (#[0-9a-f]{6}|transparent) ← \.process-menu-row\[data-current\]/,
  );
  await expect(current).not.toContainText('border-width');
  await expect(panel).toContainText(/\d+ of \d+/);

  await panel.getByRole('searchbox').press('Escape');
  await expect(panel.getByRole('searchbox')).toHaveValue('');
  await expect(current).toContainText('border-width');
});

test('the panel stays usable over an open modal', async ({
  page,
  colorScheme,
}) => {
  test.skip(colorScheme === 'dark', 'The gesture is theme-independent.');
  await page.goto('/processes/brunch-orders');
  await page.getByRole('button', { name: 'Start run with a note' }).click();
  const close = page.getByRole('button', { name: 'Cancel' });
  await expect(close).toBeVisible();

  await page.keyboard.press('Control+Shift+Backquote');
  const panel = page.getByRole('region', { name: 'Style inspector' });
  await expect(panel).toBeVisible();
  await expect(
    page.locator('[data-style-inspector]').first(),
  ).not.toHaveAttribute('inert');

  const heading = page.getByRole('heading', {
    name: 'Start with a note',
  });
  const box = (await heading.boundingBox())!;
  await page.mouse.move(box.x + 10, box.y + box.height / 2);
  const head = panel.locator('.spi-head strong');
  await expect(head).toHaveText(/^<h2>/);
  await page.mouse.click(box.x + 10, box.y + box.height / 2);
  await panel.getByRole('button', { name: 'Parent' }).click();
  await expect(head).not.toHaveText(/^<h2>/);

  const child = panel.getByRole('button', { name: 'Child' });
  await panel.getByRole('button', { name: 'Parent' }).click();
  await child.click();
  await expect(head).not.toHaveText(/^<h2>/);
  await child.click();
  await expect(head).toHaveText(/^<h2>/);
  await expect(child).toHaveCount(0);
  await panel.getByRole('button', { name: 'Parent' }).click();
  await expect(child).toBeVisible();
  await page.mouse.click(box.x + 10, box.y + box.height / 2);
  await expect(head).toHaveText(/^<h2>/);
  await expect(child).toHaveCount(0);

  const filter = panel.getByRole('searchbox');
  await filter.click();
  await filter.pressSequentially('color');
  await expect(filter).toHaveValue('color');
  await expect(filter).toBeFocused();
  await expect(close).toBeVisible();
});
