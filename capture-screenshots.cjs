const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');

async function capture() {
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage({
    viewport: { width: 1600, height: 1200 },
    deviceScaleFactor: 1.5
  });

  const docsDir = path.join(__dirname, 'docs');
  if (!fs.existsSync(docsDir)) fs.mkdirSync(docsDir, { recursive: true });

  console.log('Loading overview...');
  await page.goto('http://127.0.0.1:3000', { waitUntil: 'networkidle', timeout: 30000 });
  await page.waitForTimeout(2000); // let data hydrate

  // Screenshot 1: Overview (default view shows stream + bloat)
  await page.screenshot({ path: path.join(docsDir, 'screenshot-overview.png'), fullPage: true });
  console.log('✅ screenshot-overview.png captured');

  // Trigger a search for inspector view (search section is visible in grid)
  console.log('Loading inspector view...');
  await page.fill('#searchInput', 'inspect');
  await page.waitForTimeout(800);
  
  // Click first search result to open detail panel
  const firstResult = await page.$('#searchTable tbody tr:first-child');
  if (firstResult) {
    await firstResult.click();
    await page.waitForTimeout(800); // detail panel animation
  }

  // Screenshot 2: Inspector (search + detail panel open)
  await page.screenshot({ path: path.join(docsDir, 'screenshot-inspector.png'), fullPage: true });
  console.log('✅ screenshot-inspector.png captured');

  await browser.close();
  console.log('Done!');
}

capture().catch(err => {
  console.error(err);
  process.exit(1);
});