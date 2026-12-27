const path = require('node:path');
const { test, expect } = require('@playwright/test');

const browserErrors = new WeakMap();

test.beforeEach(async ({ page }) => {
  const errors = [];
  browserErrors.set(page, errors);
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(`console: ${message.text()}`);
  });
  page.on('pageerror', (error) => errors.push(`pageerror: ${error.message}`));
  await page.goto('/index.html');
  await expect(page.locator('#contentInput')).not.toHaveValue('');
});

test.afterEach(async ({ page }) => {
  expect(browserErrors.get(page) || []).toEqual([]);
});

test('function catalog stays lazy and supports its complete keyboard flow', async ({ page }) => {
  const categories = page.locator('.function-category');
  await expect(categories.first()).toBeVisible();
  expect(await categories.count()).toBeGreaterThan(5);
  await expect(page.locator('.function-result')).toHaveCount(0);

  const expandableIndex = await categories.evaluateAll((nodes) =>
    nodes.findIndex((node) => Number(node.textContent.match(/\((\d+)\)/)?.[1] || 0) > 30),
  );
  expect(expandableIndex).toBeGreaterThanOrEqual(0);
  const expandable = categories.nth(expandableIndex);
  await expandable.locator('summary').click();
  await expect(expandable.locator('.function-result')).toHaveCount(30);
  await expandable.locator('summary').click();
  await expandable.locator('summary').click();
  await expect(expandable.locator('.function-result')).toHaveCount(30);
  await expandable.locator('.show-more-functions').click();
  expect(await expandable.locator('.function-result').count()).toBeGreaterThan(30);

  const search = page.locator('#functionSearch');
  await search.fill('fps');
  await expect(search).toHaveAttribute('aria-expanded', 'true');
  await expect(page.locator('#functionResults')).toHaveAttribute('role', 'listbox');
  await expect(page.locator('#functionResults [role="option"]')).not.toHaveCount(0);
  await search.press('ArrowDown');
  const activeId = await search.getAttribute('aria-activedescendant');
  expect(activeId).toBeTruthy();
  await expect(page.locator(`#${activeId}`)).toHaveAttribute('aria-selected', 'true');

  const previousContent = await page.locator('#contentInput').inputValue();
  await search.press('Enter');
  await expect(page.locator('#contentInput')).not.toHaveValue(previousContent);
  await search.press('Escape');
  await expect(search).toBeFocused();
  await expect(search).toHaveAttribute('aria-expanded', 'false');
  await expect(page.locator('#functionResults')).toBeHidden();
  expect(
    await page.locator('#functionResults').evaluate((node) => getComputedStyle(node).display),
  ).toBe('none');
});

test('page header introduces the workflow and template hints follow the selection', async ({
  page,
}) => {
  const header = page.locator('.page-header');
  await expect(header).toBeVisible();
  await expect(page.locator('#pageTitle')).toHaveText('Wynntils Overlay Editor');
  await expect(page.locator('.page-eyebrow')).toHaveText('Wynntils Info Box 编辑器');
  await expect(page.locator('#quickSteps summary')).toHaveText('快速上手');
  await page.locator('#quickSteps summary').click();
  await expect(header).toContainText('选择示例');
  await expect(page.locator('#templateDescription')).toContainText('帧率');
  await expect(page.locator('#templateSelect')).toHaveAccessibleDescription(
    /帧率.*先载入一个接近需求的示例/,
  );
  await page.locator('#templateSelect').selectOption('general-info');
  await expect(page.locator('#templateDescription')).toContainText('Lootrun');

  await page.locator('#languageButton').click();
  await expect(page.locator('#wynntils-overlay-editor')).toHaveAttribute('lang', 'en');
  await expect(page.locator('#quickSteps summary')).toHaveText('Quick start');
  await expect(page.locator('.page-eyebrow')).toHaveText('Wynntils Info Box editor');
  await expect(page.locator('#templateDescription')).toContainText('World, money');
});

test('content counter tracks length and validation issues focus their fields', async ({ page }) => {
  const content = page.locator('#contentInput');
  const count = page.locator('#contentCount');
  await content.fill('&a{fps} FPS');
  await expect(count).toContainText('11');
  await expect(count).toContainText('4096');
  await content.fill('x'.repeat(4100));
  await expect(count).toHaveClass(/is-over-limit/);

  await content.fill('{not_a_function}');
  const validation = page.locator('#validationMessage');
  await expect(validation).toContainText('1');
  const issue = validation.locator('.lint-issue-button').first();
  await expect(issue).toContainText('not_a_function');
  await page.locator('#enabledTemplateInput').focus();
  await issue.click();
  await expect(content).toBeFocused();

  await page.locator('#enabledTemplateInput').fill('fps');
  await expect(validation).toContainText('2');
  await validation.locator('.lint-issue-button', { hasText: 'Boolean' }).click();
  await expect(page.locator('#enabledTemplateInput')).toBeFocused();
});

test('inserted function examples select their first argument for quick replacement', async ({
  page,
}) => {
  const content = page.locator('#contentInput');
  await content.fill('prefix ');
  await page.locator('#functionSearch').fill('gt');
  await page.locator('#functionSearch').press('ArrowDown');
  await page.locator('#functionSearch').press('Enter');
  await expect(content).toHaveValue('prefix {greater_than(1.5;1.5)}');
  expect(
    await content.evaluate((node) => node.value.slice(node.selectionStart, node.selectionEnd)),
  ).toBe('1.5');
});

test('AI dialog keeps connection settings collapsed once credentials are entered', async ({
  page,
}) => {
  await expect(page.locator('#aiSettings')).not.toHaveAttribute('open', '');
  await page.locator('#openAiAssistantButton').click();
  await expect(page.locator('#aiSettings')).toHaveAttribute('open', '');
  await page.locator('#aiEndpointInput').fill('https://example.com/v1');
  await page.locator('#aiModelInput').fill('example-model');
  await page.locator('#closeAiAssistantButton').click();
  await page.locator('#openAiAssistantButton').click();
  await expect(page.locator('#aiSettings')).not.toHaveAttribute('open', '');
  await expect(page.locator('#aiPromptInput')).toBeFocused();
});

test('editor exposes a coherent heading and form description tree', async ({ page }) => {
  await expect(page.locator('h1#pageTitle')).toHaveText('Wynntils Overlay Editor');
  await expect(page.locator('#previewTitle, #formTitle, #searchTitle')).toHaveCount(3);
  await expect(page.locator('#configForm')).toHaveAttribute('aria-labelledby', 'formTitle');
  await expect(page.locator('#contentInput')).toHaveAttribute(
    'aria-describedby',
    'contentHelp contentError',
  );
  await expect(page.locator('#functionSearch')).toHaveAccessibleName('用中文描述或函数名搜索');
  await expect(page.locator('#functionSearch')).toHaveAttribute('aria-controls', 'functionResults');
  await expect(page.locator('#fontScaleInput')).toHaveAttribute(
    'aria-describedby',
    'fontScaleHelp fontScaleError',
  );
});

test('preview identifies unsupported simulation values without hiding the result', async ({
  page,
}) => {
  const content = page.locator('#contentInput');
  const status = page.locator('#previewStatus');
  await content.fill('{ability_cooldown("Meteor";true)}');
  await expect(status).toBeVisible();
  await expect(status).toContainText('ability_cooldown');
  await expect(status).toHaveClass(/is-warning/);
  const firstText = await status.textContent();
  await content.fill('{ability_cooldown("Meteor";true)}');
  await expect(status).toBeVisible();
  await expect(status).toHaveText(firstText);

  await page.locator('#languageButton').click();
  await expect(page.locator('#wynntils-overlay-editor')).toHaveAttribute('lang', 'en');
  await expect(status).toHaveText('Preview contains placeholders for: ability_cooldown');
});

test('preview grows for long content and scales long lines into the frame', async ({ page }) => {
  const content = page.locator('#contentInput');
  const frame = page.locator('.preview-frame');
  const canvas = page.locator('#overlayPreview');
  const baseHeight = (await frame.boundingBox()).height;

  await content.fill(Array.from({ length: 30 }, (_, index) => `Line ${index} {fps}`).join('\n'));
  await expect.poll(async () => (await frame.boundingBox()).height).toBeGreaterThan(baseHeight);
  const expanded = await frame.boundingBox();
  const expandedCanvas = await canvas.boundingBox();
  expect(expandedCanvas.height).toBe(expanded.height);

  await content.fill('A'.repeat(500));
  await expect(frame).not.toHaveClass(/is-fit-scaled/);

  await page.locator('#advancedSettings').evaluate((node) => {
    node.open = true;
  });
  await page.locator('#fitTextInput').evaluate((node) => node.click());
  await expect(page.locator('#fitTextInput')).toBeChecked();
  await expect(frame).toHaveClass(/is-fit-scaled/);
  await page.setViewportSize({ width: 700, height: 900 });
  await page.waitForTimeout(50);
  const mobile = await frame.boundingBox();
  expect(mobile.width).toBeLessThanOrEqual(700);
  expect(
    await page.locator('#wynntils-overlay-editor').evaluate((node) => node.scrollWidth),
  ).toBeLessThanOrEqual(700);
});

test('host integration exposes the language API and accepts an external control', async ({
  page,
}) => {
  await expect(page.locator('#wynntils-overlay-editor')).toBeVisible();
  await expect(page.locator('#wynntils-overlay-editor')).toHaveAttribute('lang', 'zh-CN');
  await expect(page.locator('[data-editor-language-control]')).toHaveCount(1);
  const apiKeys = await page.evaluate(() => Object.keys(window.WynntilsOverlayEditor).sort());
  expect(apiKeys).toEqual(['getLanguage', 'refresh', 'setLanguage', 'toggleLanguage']);

  await page.evaluate(() => {
    document.documentElement.lang = 'fr';
    const mount = document.createElement('div');
    mount.dataset.editorLanguageControl = '';
    const button = document.createElement('button');
    button.type = 'button';
    button.id = 'hostLanguageButton';
    button.textContent = 'host';
    button.addEventListener('click', () => window.WynntilsOverlayEditor.toggleLanguage());
    mount.append(button);
    document.body.prepend(mount);
  });
  await page.locator('#hostLanguageButton').click();
  await expect(page.locator('#wynntils-overlay-editor')).toHaveAttribute('lang', 'en');
  await expect(page.locator('html')).toHaveAttribute('lang', 'fr');
  expect(await page.evaluate(() => window.WynntilsOverlayEditor.getLanguage())).toBe('en');
  expect(await page.evaluate(() => window.WynntilsOverlayEditor.setLanguage('invalid'))).toBe('en');
  await page.evaluate(() => window.WynntilsOverlayEditor.setLanguage('zh'));
  await expect(page.locator('#wynntils-overlay-editor')).toHaveAttribute('lang', 'zh-CN');
  await expect(page.locator('html')).toHaveAttribute('lang', 'fr');
});

test('standalone editor background covers the viewport', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 1600 });
  const appearance = await page.locator('#wynntils-overlay-editor').evaluate((node) => {
    const style = getComputedStyle(node);
    return {
      minHeight: Number.parseFloat(style.minHeight),
      backgroundImage: style.backgroundImage,
    };
  });
  expect(appearance.minHeight).toBeGreaterThanOrEqual(1600);
  expect(appearance.backgroundImage).not.toBe('none');
});

test('host theme variables propagate through editor surfaces and text', async ({ page }) => {
  const values = await page.evaluate(() => {
    const root = document.querySelector('#wynntils-overlay-editor');
    root.style.setProperty('--woe-surface', 'rgb(1, 2, 3)');
    root.style.setProperty('--woe-input', 'rgb(4, 5, 6)');
    root.style.setProperty('--woe-text', 'rgb(7, 8, 9)');
    root.style.setProperty('--woe-accent', 'rgb(10, 11, 12)');
    root.style.setProperty('--woe-dialog', 'rgb(13, 14, 15)');
    return {
      panel: getComputedStyle(document.querySelector('.form-panel')).backgroundColor,
      input: getComputedStyle(document.querySelector('#templateSelect')).backgroundColor,
      dialog: getComputedStyle(document.querySelector('.ai-dialog')).backgroundColor,
      text: getComputedStyle(document.querySelector('.field-label')).color,
      accent: getComputedStyle(document.querySelector('.language-button')).color,
    };
  });
  expect(values).toEqual({
    panel: 'rgb(1, 2, 3)',
    input: 'rgb(4, 5, 6)',
    dialog: 'rgb(13, 14, 15)',
    text: 'rgb(7, 8, 9)',
    accent: 'rgb(10, 11, 12)',
  });
});

test('assetBase reroutes bundled font requests for host deployments', async ({ page }) => {
  const assetRequests = [];
  const fontAssetDirectory = path.join(__dirname, '../../assets/fonts');
  await page.route('**/overlay/assets/fonts/*.png*', (route) => {
    const filename = path.basename(new URL(route.request().url()).pathname);
    return route.fulfill({ path: path.join(fontAssetDirectory, filename) });
  });
  page.on('request', (request) => {
    if (request.url().includes('/overlay/assets/fonts/')) assetRequests.push(request.url());
  });
  await page.evaluate(() => {
    window.WynntilsOverlayEditorConfig.assetBase = '/overlay';
    return window.WynntilsOverlayEditor.refresh();
  });
  await expect
    .poll(() => assetRequests.some((url) => url.includes('/overlay/assets/fonts/five.png?v=')))
    .toBe(true);
  expect(
    await page.evaluate(() =>
      window.WynntilsCanvasRenderer.resolveAssetPath('assets/fonts/five.png'),
    ),
  ).toContain('/overlay/assets/fonts/five.png');
});

test('preview height remains bounded for large valid input', async ({ page }) => {
  const frame = page.locator('.preview-frame');
  await page.locator('#contentInput').fill(`A${'\n'.repeat(4095)}`);
  await expect.poll(async () => (await frame.boundingBox()).height).toBeLessThanOrEqual(2048);
});

test('preview explains when simulated output is truncated without invalidating content', async ({
  page,
}) => {
  await page.locator('#contentInput').fill('x'.repeat(5000));
  await expect(page.locator('#previewStatus')).toContainText('4096');
  await expect(page.locator('#previewStatus')).toContainText('实际');
  await expect(page.locator('#validationMessage')).toContainText('可以复制');
});

test('editor grid follows its host container width', async ({ page }) => {
  await page.evaluate(() => {
    const host = document.createElement('div');
    host.id = 'narrow-host';
    host.style.width = '400px';
    host.style.position = 'absolute';
    host.style.left = '-10000px';
    const editor = document.querySelector('#wynntils-overlay-editor');
    host.append(editor);
    document.body.append(host);
  });
  await expect(page.locator('.editor-grid')).toHaveCSS('grid-template-columns', '368px');
  await expect(page.locator('.editor-grid')).toHaveCSS(
    'grid-template-areas',
    '"preview" "form" "search"',
  );
});

test('lint diagnostics move keyboard focus and selection to the reported range', async ({
  page,
}) => {
  const content = page.locator('#contentInput');
  await content.fill('prefix {not_a_function} suffix');
  await page.locator('#lintContentButton').click();

  const issue = page.locator('#validationMessage .lint-issue-button').first();
  await expect(issue).toBeVisible();
  await issue.focus();
  await issue.press('Enter');
  await expect(content).toBeFocused();
  await expect
    .poll(() =>
      content.evaluate((node) => ({ start: node.selectionStart, end: node.selectionEnd })),
    )
    .toEqual({ start: 8, end: 22 });
});

test('template replacement can be undone and drafts survive reloads', async ({ page }) => {
  const content = page.locator('#contentInput');
  const initialContent = await content.inputValue();

  await page.locator('#templateSelect').selectOption('location');
  await expect(content).not.toHaveValue(initialContent);
  await expect(page.locator('#undoConfigButton')).toBeEnabled();
  await page.locator('#undoConfigButton').click();
  await expect(content).toHaveValue(initialContent);
  await expect(page.locator('#undoConfigButton')).toBeDisabled();

  const draftContent = '&aBrowser draft {fps}';
  await content.fill(draftContent);
  await page.waitForTimeout(400);
  await page.reload();
  await expect(content).toHaveValue(draftContent);
  await expect(page.locator('#toast')).toContainText('草稿');

  await page.setViewportSize({ width: 767, height: 900 });
  const previewBody = page.locator('#previewBody');
  const previewToggle = page.locator('#togglePreviewButton');
  await expect(previewToggle).toBeVisible();
  await previewToggle.click();
  await expect(previewBody).toBeHidden();
  await expect(previewToggle).toHaveAttribute('aria-expanded', 'false');
});

for (const width of [1280, 767, 719, 360]) {
  test(`layout keeps the editor visible without sticky overlap at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.reload();

    const form = await page.locator('.form-panel').boundingBox();
    const preview = await page.locator('.preview-panel').boundingBox();
    expect(form).toBeTruthy();
    expect(preview).toBeTruthy();
    if (width > 880) expect(form.x).toBeLessThan(preview.x);
    else expect(preview.y).toBeLessThan(form.y);
    await expect(page.locator('.preview-panel')).toHaveCSS(
      'position',
      width > 880 ? 'sticky' : 'relative',
    );

    const content = page.locator('#contentInput');
    await content.evaluate((node) => node.scrollIntoView({ block: 'center' }));
    const contentBox = await content.boundingBox();
    const stickyBox = await page.locator('.preview-panel').boundingBox();
    expect(contentBox).toBeTruthy();
    expect(stickyBox).toBeTruthy();
    const overlaps =
      contentBox.x < stickyBox.x + stickyBox.width &&
      contentBox.x + contentBox.width > stickyBox.x &&
      contentBox.y < stickyBox.y + stickyBox.height &&
      contentBox.y + contentBox.height > stickyBox.y;
    expect(overlaps).toBe(false);
  });
}

for (const width of [1440, 768, 700]) {
  test(`host layout remains responsive and body remains scrollable at ${width}px`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 720 });
    await page.reload();
    const boxes = await page.evaluate(() => {
      const form = document.querySelector('.form-panel').getBoundingClientRect();
      const preview = document.querySelector('.preview-panel').getBoundingClientRect();
      return {
        form,
        preview,
        bodyOverflow: getComputedStyle(document.body).overflow,
        rootWidth: document.querySelector('#wynntils-overlay-editor').getBoundingClientRect().width,
      };
    });
    expect(boxes.rootWidth).toBeLessThanOrEqual(width);
    expect(boxes.bodyOverflow).not.toBe('hidden');
    if (width >= 880) expect(boxes.form.x).toBeLessThan(boxes.preview.x);
    else expect(boxes.preview.y).toBeLessThan(boxes.form.y);
  });
}

test('bar builder previews and inserts dynamic bar Content', async ({ page }) => {
  const builder = page.locator('#barBuilder');
  expect(await builder.evaluate((node) => node.open)).toBe(false);
  await builder.locator(':scope > summary').click();
  expect(await builder.evaluate((node) => node.open)).toBe(true);

  const output = page.locator('#barOutput');
  await expect(output).toContainText('with_color(styled_text(repeat("█"');
  await expect(output).toContainText(
    'safe_divide(multiply(current(capped_health);10);cap(capped_health);0)',
  );

  await page.locator('#barWidthInput').fill('6');
  await expect(output).toContainText(';6);cap(capped_health)');

  const customField = page.locator('#barCustomSourceField');
  await expect(customField).toBeHidden();
  await page.locator('#barSourceInput').selectOption('custom');
  await expect(customField).toBeVisible();
  await page.locator('#barCustomSourceInput').fill('capped(30;120)');
  await expect(output).toContainText('current(capped(30;120))');

  await page.locator('#barCustomSourceInput').fill('  ');
  await expect(page.locator('#barInsertButton')).toBeDisabled();
  await expect(page.locator('#barError')).not.toHaveText('');

  await page.locator('#barSourceInput').selectOption('capped_health');
  await expect(page.locator('#barError')).toHaveText('');
  await expect(page.locator('#barInsertButton')).toBeEnabled();

  const before = await page.locator('#contentInput').inputValue();
  await page.locator('#barInsertButton').click();
  const after = await page.locator('#contentInput').inputValue();
  expect(after).not.toBe(before);
  expect(after).toContain('with_color(styled_text(repeat("█"');
  expect(after).toContain('{current(capped_health)}/{cap(capped_health)}');
});

test('bar builder validates before copying or inserting and previews the selected style', async ({
  page,
  context,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.click('#barBuilder > summary');
  const preview = page.locator('#barPreview');
  const content = page.locator('#contentInput');
  const before = await content.inputValue();
  await expect(preview).toHaveText('██████████ 1000/1280');
  const runs = preview.locator('bdi span');
  await expect(runs).toHaveText(['███████', '███']);
  await expect(runs.last()).toHaveCSS('color', 'rgb(58, 58, 58)');
  await expect(page.locator('#barOutput')).toBeHidden();
  await page.selectOption('#barSourceInput', 'custom');
  await page.fill('#barCustomSourceInput', 'fps');
  await expect(page.locator('#barError')).toContainText('CappedValue');
  for (const source of ['health', '{capped_health}', 'capped(', 'capped(1)']) {
    await page.fill('#barCustomSourceInput', source);
    await expect(page.locator('#barError')).not.toHaveText('');
    await expect(page.locator('#barCopyButton')).toBeDisabled();
    await expect(page.locator('#barInsertButton')).toBeDisabled();
    await expect(preview).toBeEmpty();
  }
  await page.fill('#barCustomSourceInput', 'capped(1;3)');
  for (const width of ['', '0', '41', '3.8']) {
    await page.fill('#barWidthInput', width);
    await expect(page.locator('#barWidthInput')).toHaveAttribute('aria-invalid', 'true');
    await expect(page.locator('#barCopyButton')).toBeDisabled();
    await expect(page.locator('#barInsertButton')).toBeDisabled();
    await expect(page.locator('#barError')).toContainText('整数');
  }
  await page.fill('#barWidthInput', '3');
  await page.selectOption('#barGlyphInput', '■');
  await page.click('#barBuilder .toggle-value');
  await expect(preview).toHaveText('■■■');
  await expect(preview.locator('span').first()).toHaveText('■');
  await expect(preview.locator('span').first()).toHaveCSS('color', 'rgb(85, 255, 85)');
  await expect(page.locator('#barError')).toBeEmpty();
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.click('#barCopyButton');
  await expect
    .poll(() => page.evaluate(() => navigator.clipboard.readText()))
    .toBe(await page.textContent('#barOutput'));
  await expect(content).toHaveValue(before);
  await page.fill('#barWidthInput', '40');
  const track = preview.locator('bdi');
  expect(await track.evaluate((node) => node.scrollWidth <= node.parentElement.clientWidth)).toBe(
    true,
  );
  await page.click('#barCode summary');
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
});

test('bar replacement restores selection and saved content with keyboard or undo button', async ({
  page,
}) => {
  const field = page.locator('#contentInput');
  await field.fill('A123B');
  await field.evaluate((node) => node.setSelectionRange(1, 4));
  await page.click('#barBuilder > summary');
  for (const method of ['keyboard', 'button']) {
    await page.click('#barInsertButton');
    await expect(field).toHaveValue('A' + (await page.textContent('#barOutput')) + 'B');
    await expect(page.locator('#undoConfigButton')).toBeEnabled();
    if (method === 'keyboard') await field.press('Control+z');
    else await page.click('#undoConfigButton');
    await expect(field).toHaveValue('A123B');
    expect(await field.evaluate((node) => [node.selectionStart, node.selectionEnd])).toEqual([
      1, 4,
    ]);
    await expect(page.locator('#undoConfigButton')).toBeDisabled();
  }
  await page.reload();
  await expect(field).toHaveValue('A123B');
});

test('bar copy selects the generated expression when clipboard access fails', async ({ page }) => {
  await page.evaluate(() => Object.defineProperty(navigator, 'clipboard', { value: undefined }));
  await page.click('#barBuilder > summary');
  await page.click('#barCopyButton');
  await expect(page.locator('#barOutput')).toBeVisible();
  expect(await page.evaluate(() => window.getSelection().toString())).toBe(
    await page.textContent('#barOutput'),
  );
});

test('function search counts all matches while rendering only the first page', async ({ page }) => {
  const search = page.locator('#functionSearch');
  const status = page.locator('#functionResultsStatus');
  const options = page.locator('#functionResults .function-result');
  const countMatches = (query) =>
    page.evaluate((word) => {
      const core = window.WynntilsEditorCore;
      return core.semanticSearch(word, core.functions.length).length;
    }, query);
  const total = await countMatches('health');
  expect(total).toBeGreaterThan(24);
  await search.fill('health');
  await expect(status).toHaveText(`找到 ${total} 个匹配函数，显示前 24 个。`);
  await expect(options).toHaveCount(24);
  await page.evaluate(() => window.WynntilsOverlayEditor.setLanguage('en'));
  await expect(status).toHaveText(`Showing the first 24 of ${total} matching functions.`);
  await search.fill('fps');
  const shortCount = await countMatches('fps');
  expect(shortCount).toBeLessThan(24);
  await expect(options).toHaveCount(shortCount);
  await expect(status).toHaveText(`${shortCount} matching functions.`);
  await search.fill('☃☃☃');
  await expect(options).toHaveCount(0);
  await expect(status).toHaveText(await page.locator('.empty-results').innerText());
  await search.fill('');
  await expect(page.locator('.function-category').first()).toBeVisible();
});
