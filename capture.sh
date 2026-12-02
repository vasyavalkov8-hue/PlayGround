#!/usr/bin/env bash
set -euo pipefail

PROJECT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
: "${CAPTURE_URL:?Set CAPTURE_URL to the exact preview URL to capture.}"
: "${CAPTURE_DIR:?Set CAPTURE_DIR to an output directory outside the project.}"

/usr/bin/time -p node --input-type=module - "$PROJECT_DIR" <<'NODE'
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const projectDir = path.resolve(process.argv[2]);
const outputDir = path.resolve(process.env.CAPTURE_DIR);
let target;
try {
  target = new URL(process.env.CAPTURE_URL);
} catch {
  console.error('CAPTURE_URL must be an absolute HTTP(S) URL.');
  process.exit(1);
}
if (!['http:', 'https:'].includes(target.protocol)) {
  console.error('CAPTURE_URL must use HTTP or HTTPS.');
  process.exit(1);
}
if (outputDir === projectDir || outputDir.startsWith(projectDir + path.sep)) {
  console.error('CAPTURE_DIR must be outside the project directory.');
  process.exit(1);
}

const runtime = path.join(process.env.HOME || '', '.local/share/omgithub-playwright');
const runtimeRequire = createRequire(path.join(runtime, 'package.json'));
let chromium, captures, config;
try {
  ({ chromium } = runtimeRequire('playwright'));
  captures = runtimeRequire('/home/runner/work/_temp/omgithub-runtime/scripts/wip-screenshots.cjs');
  config = JSON.parse(fs.readFileSync(path.join(runtime, process.platform === 'darwin' ? 'metal.json' : 'linux.json'), 'utf8'));
} catch (error) {
  console.error(`Browser capture setup failed: ${error.message}`);
  process.exit(75);
}
captures.instrument({ chromium });
if (process.platform === 'linux') {
  try { process.env.DISPLAY ||= ':' + fs.readFileSync(path.join(runtime, 'display'), 'utf8').trim(); }
  catch (error) {
    console.error(`Browser display setup failed: ${error.message}`);
    process.exit(75);
  }
}

const transientStatus = status => [408, 429, 500, 502, 503, 504].includes(status) || status >= 500;
const elapsed = (label, start) => console.log(`${label}: ${(performance.now() - start).toFixed(0)}ms`);
async function timed(label, action) {
  const start = performance.now();
  try { return await action(); }
  finally { elapsed(label, start); }
}
function fail(message, code) {
  const error = new Error(message);
  error.exitCode = code;
  throw error;
}

let browser;
let exitCode = 0;
try {
  await fs.promises.mkdir(outputDir, { recursive: true });
  browser = await timed('Browser launch', () => chromium.launch({
    ...config.browser.launchOptions,
    timeout: 30000
  }).catch(error => {
    error.exitCode = 75;
    throw error;
  }));

  const views = [
    { name: 'desktop', width: 1440, height: 900, isMobile: false, hasTouch: false },
    { name: 'mobile', width: 390, height: 844, isMobile: true, hasTouch: true }
  ];
  for (const view of views) {
    let page;
    const pageErrors = [];
    const transientResponses = [];
    const failedRequests = [];
    try {
      page = await timed(`${view.name} page creation`, () => browser.newPage({
        viewport: { width: view.width, height: view.height },
        deviceScaleFactor: 1,
        isMobile: view.isMobile,
        hasTouch: view.hasTouch
      }));
      page.setDefaultTimeout(30000);
      page.on('pageerror', error => pageErrors.push(error.message));
      page.on('requestfailed', request => failedRequests.push(`${request.url()}: ${request.failure()?.errorText || 'request failed'}`));
      page.on('response', response => {
        if (transientStatus(response.status())) transientResponses.push(`${response.status()} ${response.url()}`);
      });

      const response = await timed(`${view.name} navigation`, () => page.goto(process.env.CAPTURE_URL, {
        waitUntil: 'load',
        timeout: 45000
      }).catch(error => {
        error.exitCode = 75;
        throw error;
      }));
      if (!response) fail(`${view.name}: browser did not receive a navigation response.`, 75);
      if (!response.ok()) fail(`${view.name}: preview returned HTTP ${response.status()}.`, transientStatus(response.status()) ? 75 : 1);

      try {
        await timed(`${view.name} render readiness`, () => page.waitForFunction(() => {
          const canvas = document.querySelector('#world');
          const title = document.querySelector('#title-screen');
          const loading = document.querySelector('#loading');
          return document.readyState === 'complete' && window.THREE && canvas && canvas.width > 0 && canvas.height > 0 &&
            title && !title.classList.contains('hidden') && loading && loading.classList.contains('hidden');
        }, undefined, { timeout: 30000 }));
      } catch (error) {
        if (transientResponses.length || failedRequests.some(item => /ERR_(?:NAME_NOT_RESOLVED|CONNECTION|TIMED_OUT|INTERNET_DISCONNECTED)/i.test(item))) {
          fail(`${view.name}: temporary resource failure prevented rendering (${[...transientResponses, ...failedRequests].join('; ')}).`, 75);
        }
        fail(`${view.name}: app did not render its initialized title screen: ${error.message}${pageErrors.length ? `; page errors: ${pageErrors.join('; ')}` : ''}${failedRequests.length ? `; failed requests: ${failedRequests.join('; ')}` : ''}`, 1);
      }
      if (pageErrors.length) fail(`${view.name}: JavaScript error while rendering: ${pageErrors.join('; ')}`, 1);

      const deploy = page.locator('#deploy');
      if (!await deploy.isVisible()) fail(`${view.name}: expected DEPLOY TO SECTOR control is not visible.`, 1);
      await timed(`${view.name} gameplay start`, () => deploy.click({ force: true }));
      try {
        await timed(`${view.name} gameplay readiness`, () => page.waitForFunction(() => {
          const title = document.querySelector('#title-screen');
          const hud = document.querySelector('#hud');
          return title?.classList.contains('hidden') && hud && !hud.classList.contains('hidden');
        }, undefined, { timeout: 10000 }));
      } catch (error) {
        fail(`${view.name}: deploy control did not start gameplay: ${error.message}${pageErrors.length ? `; page errors: ${pageErrors.join('; ')}` : ''}`, 1);
      }
      if (pageErrors.length) fail(`${view.name}: JavaScript error while starting gameplay: ${pageErrors.join('; ')}`, 1);

      await page.waitForTimeout(1000);
      await timed(`${view.name} screenshot`, () => page.screenshot({
        path: path.join(outputDir, `final-${view.name}.png`),
        fullPage: false,
        animations: 'allow',
        timeout: 60000
      }).catch(error => {
        error.exitCode = 75;
        throw error;
      }));
      console.log(`Saved ${path.join(outputDir, `final-${view.name}.png`)}`);
    } catch (error) {
      if (!error.exitCode) error.exitCode = 1;
      throw error;
    } finally {
      if (page) await timed(`${view.name} page close`, () => page.close().catch(error => {
        console.error(`Page close failed: ${error.message}`);
      }));
    }
  }
} catch (error) {
  exitCode = error.exitCode || 1;
  console.error(error);
} finally {
  if (browser) {
    try { await timed('Browser close', () => browser.close()); }
    catch (error) {
      console.error(`Browser close failed: ${error.message}`);
      if (!exitCode) exitCode = 75;
    }
  }
}
process.exitCode = exitCode;
NODE
