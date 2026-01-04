import { chromium } from 'playwright';
import { writeFile, mkdir } from 'fs/promises';
import { join } from 'path';

const BASE_URL = 'https://opti-gas.co.uk';
const OUTPUT_DIR = './captured';

// List the pages you want to capture
const PAGES_TO_CAPTURE = [
  '/',
  '/about',
  '/services',
  '/contact',
  // Add more pages as needed
];

async function capturePages() {
  // Create output directories
  await mkdir(join(OUTPUT_DIR, 'screenshots'), { recursive: true });
  await mkdir(join(OUTPUT_DIR, 'html'), { recursive: true });
  await mkdir(join(OUTPUT_DIR, 'data'), { recursive: true });

  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({
    viewport: { width: 1920, height: 1080 },
    userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36'
  });
  const page = await context.newPage();

  const allImageUrls = new Set();
  const results = [];

  for (const pagePath of PAGES_TO_CAPTURE) {
    const url = `${BASE_URL}${pagePath}`;
    const pageName = pagePath === '/' ? 'home' : pagePath.replace(/\//g, '_').replace(/^_/, '');

    console.log(`\n📄 Capturing: ${url}`);

    try {
      // Navigate to the page
      await page.goto(url, {
        waitUntil: 'networkidle',
        timeout: 30000
      });

      // Wait a bit for any lazy-loaded images
      await page.waitForTimeout(2000);

      // Extract all image URLs
      const imageUrls = await page.evaluate(() => {
        const images = [];

        // Get img tags
        document.querySelectorAll('img').forEach(img => {
          if (img.src) images.push(img.src);
          if (img.dataset.src) images.push(img.dataset.src);
          if (img.srcset) {
            img.srcset.split(',').forEach(src => {
              const url = src.trim().split(' ')[0];
              if (url) images.push(url);
            });
          }
        });

        // Get background images from CSS
        document.querySelectorAll('*').forEach(el => {
          const style = window.getComputedStyle(el);
          const bgImage = style.backgroundImage;
          if (bgImage && bgImage !== 'none') {
            const matches = bgImage.match(/url\(['"]?([^'")\s]+)['"]?\)/g);
            if (matches) {
              matches.forEach(match => {
                const url = match.replace(/url\(['"]?/, '').replace(/['"]?\)/, '');
                images.push(url);
              });
            }
          }
        });

        // Get picture source tags
        document.querySelectorAll('picture source').forEach(source => {
          if (source.srcset) {
            source.srcset.split(',').forEach(src => {
              const url = src.trim().split(' ')[0];
              if (url) images.push(url);
            });
          }
        });

        return [...new Set(images)];
      });

      imageUrls.forEach(url => allImageUrls.add(url));

      // Get rendered HTML
      const html = await page.content();

      // Save full-page screenshot
      const screenshotPath = join(OUTPUT_DIR, 'screenshots', `${pageName}.png`);
      await page.screenshot({
        path: screenshotPath,
        fullPage: true
      });
      console.log(`  ✓ Screenshot saved: ${screenshotPath}`);

      // Save rendered HTML
      const htmlPath = join(OUTPUT_DIR, 'html', `${pageName}.html`);
      await writeFile(htmlPath, html, 'utf-8');
      console.log(`  ✓ HTML saved: ${htmlPath}`);

      // Save page-specific image URLs
      const imagesJsonPath = join(OUTPUT_DIR, 'data', `${pageName}_images.json`);
      await writeFile(imagesJsonPath, JSON.stringify(imageUrls, null, 2), 'utf-8');
      console.log(`  ✓ Found ${imageUrls.length} images`);

      results.push({
        page: pagePath,
        url: url,
        imageCount: imageUrls.length,
        screenshotPath,
        htmlPath,
        success: true
      });

    } catch (error) {
      console.error(`  ✗ Error capturing ${url}:`, error.message);
      results.push({
        page: pagePath,
        url: url,
        success: false,
        error: error.message
      });
    }
  }

  // Save all image URLs (deduplicated)
  const allImagesPath = join(OUTPUT_DIR, 'all_images.json');
  await writeFile(
    allImagesPath,
    JSON.stringify([...allImageUrls].sort(), null, 2),
    'utf-8'
  );

  // Save summary report
  const summaryPath = join(OUTPUT_DIR, 'capture_summary.json');
  await writeFile(summaryPath, JSON.stringify({
    timestamp: new Date().toISOString(),
    baseUrl: BASE_URL,
    totalPages: PAGES_TO_CAPTURE.length,
    successfulPages: results.filter(r => r.success).length,
    failedPages: results.filter(r => !r.success).length,
    totalUniqueImages: allImageUrls.size,
    results
  }, null, 2), 'utf-8');

  await browser.close();

  console.log('\n📊 Summary:');
  console.log(`  Total pages captured: ${results.filter(r => r.success).length}/${PAGES_TO_CAPTURE.length}`);
  console.log(`  Total unique images found: ${allImageUrls.size}`);
  console.log(`  All images saved to: ${allImagesPath}`);
  console.log(`  Summary report: ${summaryPath}`);
  console.log('\n✅ Capture complete!');
}

capturePages().catch(console.error);
