import { chromium } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';

const BASE = process.env.NOVA_URL || 'http://127.0.0.1:4173/dsh-launcher/';
const outDir = path.resolve('e2e/screenshots');
fs.mkdirSync(outDir, { recursive: true });
const results = [];
let failed = 0;
function check(name, condition, detail = '') {
  const ok = Boolean(condition);
  if (!ok) failed += 1;
  results.push(`${ok ? 'PASS' : 'FAIL'} ${name}${detail ? ` :: ${detail}` : ''}`);
  console.log(results[results.length - 1]);
}
const browser = await chromium.launch({
  executablePath: process.env.EDGE_PATH || 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
  headless: true,
  args: ['--no-sandbox', '--disable-gpu-sandbox'],
});
const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1, locale: 'zh-CN' });
const page = await context.newPage();
page.setDefaultTimeout(18000);
const consoleErrors = [];
page.on('console', (msg) => {
  if (msg.type() === 'error') consoleErrors.push(msg.text());
});
page.on('pageerror', (err) => consoleErrors.push(`PAGEERROR: ${err.message}`));
const shot = async (name) => page.screenshot({ path: path.join(outDir, name) });

try {
  // 1. Boot + welcome
  await page.goto(BASE, { waitUntil: 'networkidle' });
  await page.locator('.welcome-app').waitFor();
  await page.waitForTimeout(700);
  check('boot welcome', await page.locator('.window-frame[data-app="welcome"]').isVisible());
  await shot('01-welcome.png');

  // 2. Start menu search -> Terminal
  await page.locator('.brand-button').click();
  await page.locator('.start-menu').waitFor();
  await page.locator('.start-search input').fill('终端');
  const firstResult = page.locator('.start-result').first();
  await firstResult.waitFor();
  const firstText = await firstResult.innerText();
  await page.locator('.start-search input').press('Enter');
  await page.locator('.terminal-app').waitFor();
  await page.waitForTimeout(700);
  check('start menu launches terminal', (await page.locator('.terminal-app').isVisible()) && /终端/.test(firstText), firstText.replace(/\s+/g, ' '));
  await shot('02-terminal.png');

  // 3. Terminal commands
  await page.locator('.terminal-host').click();
  await page.keyboard.type('ls');
  await page.keyboard.press('Enter');
  await page.waitForTimeout(250);
  await page.keyboard.type('cd Projects');
  await page.keyboard.press('Enter');
  await page.waitForTimeout(250);
  await page.keyboard.type('cat hello.js');
  await page.keyboard.press('Enter');
  await page.waitForTimeout(350);
  await page.keyboard.type('echo smoke-test > terminal-note.txt');
  await page.keyboard.press('Enter');
  await page.waitForTimeout(350);
  await page.keyboard.type('neofetch');
  await page.keyboard.press('Enter');
  await page.waitForTimeout(700);
  const terminalText = await page.locator('.terminal-host').innerText().catch(() => '');
  check('terminal commands ran', /hello\.js|NOVA Desk|smoke-test|welcome/i.test(terminalText) || terminalText.length > 20, terminalText.replace(/\s+/g, ' ').slice(0, 140));
  await shot('03-terminal.png');

  // 4. Files -> local markdown -> editor
  await page.locator('.dock-item[aria-label^="文件"]').click();
  await page.locator('.files-app').waitFor();
  await page.locator('.files-row', { hasText: 'Documents' }).waitFor();
  await shot('04-files.png');
  await page.locator('.files-row', { hasText: 'Documents' }).dblclick();
  await page.locator('.files-row', { hasText: 'NOVA 使用手册.md' }).waitFor();
  await page.locator('.files-row', { hasText: 'NOVA 使用手册.md' }).dblclick();
  await page.locator('.editor-app').waitFor();
  await page.locator('.editor-tab.is-active', { hasText: 'NOVA 使用手册.md' }).waitFor();
  await page.locator('.cm-content').waitFor();
  await page.waitForTimeout(700);
  await shot('05-editor-markdown.png');
  await page.locator('.cm-content').click();
  await page.keyboard.press('Control+End');
  await page.keyboard.type('\n\n<!-- nova smoke edit -->');
  await page.waitForTimeout(300);
  const dirtyBefore = await page.locator('.editor-tab.is-active .editor-tab__dirty').count();
  await page.keyboard.press('Control+s');
  await page.locator('.toast', { hasText: '已保存' }).waitFor();
  await page.waitForTimeout(250);
  const dirtyAfter = await page.locator('.editor-tab.is-active .editor-tab__dirty').count();
  check('editor saves local file with Ctrl+S', dirtyBefore === 1 && dirtyAfter === 0, `dirty ${dirtyBefore} -> ${dirtyAfter}`);

  // 5. Mount public GitHub repo
  await page.locator('.dock-item[aria-label^="文件"]').click();
  await page.locator('.files-toolbar__actions .files-mount-btn').click();
  await page.locator('.modal-card').waitFor();
  await page.locator('.modal-card input[placeholder^="例如：daomengkillerg"]').fill('daomengkillerg/dsh-launcher');
  await page.locator('.modal-card .modal-foot .btn--primary').click();
  await page.locator('.repo-bar').waitFor({ timeout: 45000 });
  await page.locator('.files-row', { hasText: 'README.md' }).waitFor({ timeout: 15000 });
  const repoBar = await page.locator('.repo-bar').innerText();
  check('GitHub repository mounted over REST API', /公开仓库|私有仓库/.test(repoBar) && /README|个文件/.test(repoBar), repoBar.replace(/\s+/g, ' ').slice(0, 160));
  await page.waitForTimeout(500);
  await shot('06-repo-mounted.png');
  await page.locator('.files-row', { hasText: 'README.md' }).dblclick();
  await page.locator('.editor-app').waitFor();
  await page.locator('.editor-tab.is-active', { hasText: 'README.md' }).waitFor();
  await page.locator('.cm-content').waitFor();
  await page.waitForTimeout(1200);
  const readmeText = await page.locator('.cm-content').innerText();
  check('GitHub file content loaded', /DSH Launcher|dsh-launcher|GitHub Pages/i.test(readmeText), readmeText.replace(/\s+/g, ' ').slice(0, 110));
  await shot('07-repo-editor.png');
  await page.locator('.cm-content').click();
  await page.keyboard.press('Control+End');
  await page.keyboard.type('\n\n<!-- NOVA smoke test: staged only -->');
  await page.waitForTimeout(250);
  await page.keyboard.press('Control+s');
  await page.locator('.toast', { hasText: '已保存到暂存区' }).waitFor();
  await page.waitForTimeout(500);
  const commitBtnText = await page.locator('.editor-toolbar__actions .btn--primary').innerText();
  const stagedBadge = await page.locator('.editor-toolbar .stage-badge').count();
  check('GitHub edit staged without touching remote', /提交 \(1\)/.test(commitBtnText) && stagedBadge > 0, `${commitBtnText} badges=${stagedBadge}`);
  await shot('08-repo-staged.png');

  // 6. Browser
  await page.locator('.dock-item[aria-label^="NOVA 浏览器"]').click();
  await page.locator('.browser-app').waitFor();
  await page.locator('.browser-start').waitFor();
  await page.waitForTimeout(700);
  await shot('09-browser-start.png');
  await page.locator('.browser-quicklink', { hasText: 'NOVA 欢迎页' }).click();
  await page.locator('.browser-internal-article').waitFor();
  const counterBtn = page.locator('.browser-article__callout button');
  await counterBtn.click();
  await counterBtn.click();
  check('in-app interactive internal page', /2/.test(await counterBtn.innerText()), (await counterBtn.innerText()).replace(/\s+/g, ' '));
  await shot('10-browser-internal.png');
  await page.locator('.browser-tab-add').click();
  await page.locator('.browser-webview:visible .browser-start').waitFor();
  await page.locator('.browser-webview:visible .browser-quicklink', { hasText: 'Example' }).click();
  await page.locator('.browser-webview:visible iframe.browser-frame').waitFor({ timeout: 18000 });
  await page.waitForTimeout(4000);
  let frameText = '';
  try {
    frameText = await page.frameLocator('.browser-webview:visible iframe.browser-frame').locator('body').innerText({ timeout: 10000 });
  } catch (error) {
    frameText = `FRAME_ERROR: ${String(error).slice(0, 100)}`;
  }
  check('built-in browser displays external webpage', frameText.length > 40 && /example|domain|documentation/i.test(frameText), frameText.replace(/\s+/g, ' ').slice(0, 140));
  await shot('11-browser-example.png');

  // 7. Window drag
  const browserFrame = page.locator('.window-frame[data-app="browser"]');
  const titlebar = browserFrame.locator('.window-titlebar');
  const boxBefore = await browserFrame.boundingBox();
  const titleBox = await titlebar.boundingBox();
  if (boxBefore && titleBox) {
    await page.mouse.move(titleBox.x + 140, titleBox.y + 18);
    await page.mouse.down();
    await page.mouse.move(titleBox.x + 85, titleBox.y - 20, { steps: 8 });
    await page.mouse.up();
    await page.waitForTimeout(250);
  }
  const boxAfter = await browserFrame.boundingBox();
  check('window drag moves frame', !!boxBefore && !!boxAfter && Math.abs(boxAfter.x - boxBefore.x) > 20 && Math.abs(boxAfter.y - boxBefore.y) > 10, boxBefore && boxAfter ? `${Math.round(boxBefore.x)},${Math.round(boxBefore.y)} -> ${Math.round(boxAfter.x)},${Math.round(boxAfter.y)}` : 'no box');

  // 8. Theme switch via Quick Settings
  await page.locator('.topbar-icon-button').click();
  await page.locator('.quick-panel').waitFor();
  await page.locator('.quick-toggle', { hasText: '深色外观' }).click();
  await page.waitForFunction(() => document.documentElement.dataset.theme === 'light');
  await page.waitForTimeout(450);
  check('quick settings switches theme', (await page.locator('html').getAttribute('data-theme')) === 'light');
  await shot('12-light-theme.png');
  await page.locator('.quick-toggle', { hasText: '浅色外观' }).click();
  await page.waitForFunction(() => document.documentElement.dataset.theme === 'dark');
  await page.keyboard.press('Escape');

  // 9. Calculator via command palette
  await page.keyboard.press('Control+Space');
  await page.locator('.palette').waitFor();
  await page.locator('.palette-input-row input').fill('计算器');
  await page.waitForTimeout(150);
  await page.keyboard.press('Enter');
  await page.locator('.window-frame[data-app="calculator"]').waitFor();
  await page.locator('.calc-app').waitFor();
  await page.waitForTimeout(250);
  await page.keyboard.press('7');
  await page.keyboard.press('+');
  await page.keyboard.press('8');
  await page.keyboard.press('Enter');
  await page.waitForTimeout(250);
  const calcValue = await page.locator('.calc-display__expression').innerText();
  check('command palette + calculator keyboard', calcValue.trim() === '15', calcValue);
  await shot('13-calculator.png');

  // 10. Settings page
  await page.locator('.dock-item[aria-label^="系统设置"]').click();
  await page.locator('.settings-app').waitFor();
  await page.locator('.settings-nav__item', { hasText: 'GitHub 与仓库' }).click();
  await page.locator('.repo-settings-item', { hasText: 'dsh-launcher' }).waitFor();
  await page.waitForTimeout(400);
  check('settings lists mounted repo', (await page.locator('.repo-settings-item').count()) >= 1);
  await shot('14-settings-github.png');
} catch (error) {
  failed += 1;
  results.push(`FAIL fatal :: ${String(error).slice(0, 600)}`);
  console.error('FATAL', error);
  try { await shot('99-failure.png'); } catch {}
}

const filteredConsoleErrors = consoleErrors.filter((item) => !/favicon|Failed to load resource.*(401|403|404)/.test(item));
console.log('\n--- console errors ---');
console.log(filteredConsoleErrors.length ? filteredConsoleErrors.join('\n') : '(none)');
console.log('\n--- summary ---');
console.log(results.join('\n'));
console.log(`RESULT failed=${failed} consoleErrors=${filteredConsoleErrors.length}`);
fs.writeFileSync(path.join(outDir, 'smoke-results.txt'), `${results.join('\n')}\nconsoleErrors=${JSON.stringify(filteredConsoleErrors)}\n`);
await browser.close();
process.exit(failed ? 1 : 0);
