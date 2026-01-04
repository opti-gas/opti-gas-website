import { writeFile, mkdir } from 'fs/promises';
import { join } from 'path';
import { readFile } from 'fs/promises';

const IMAGES_FILE = '../captured/all_images.json';
const OUTPUT_DIR = './public/images';

async function downloadImages() {
  // Read the image URLs
  const imagesData = await readFile(IMAGES_FILE, 'utf-8');
  const imageUrls = JSON.parse(imagesData);

  // Create output directory
  await mkdir(OUTPUT_DIR, { recursive: true });

  console.log(`📥 Downloading ${imageUrls.length} images...\n`);

  for (const url of imageUrls) {
    try {
      // Skip data URIs
      if (url.startsWith('data:')) {
        console.log(`⏭️  Skipping data URI`);
        continue;
      }

      // Get filename from URL
      const urlObj = new URL(url);
      let filename = urlObj.pathname.split('/').pop() || 'image.png';

      // Ensure filename has an extension
      if (!filename.includes('.')) {
        filename += '.png';
      }

      const filepath = join(OUTPUT_DIR, filename);

      console.log(`  Downloading: ${filename}`);

      // Download the image
      const response = await fetch(url);
      if (!response.ok) {
        console.log(`  ✗ Failed (${response.status}): ${filename}`);
        continue;
      }

      const buffer = await response.arrayBuffer();
      await writeFile(filepath, Buffer.from(buffer));

      console.log(`  ✓ Saved: ${filename}`);

    } catch (error) {
      console.error(`  ✗ Error downloading ${url}:`, error.message);
    }
  }

  console.log('\n✅ Image download complete!');
}

downloadImages().catch(console.error);
