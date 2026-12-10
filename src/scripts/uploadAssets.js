/**
 * Uploads everything in client/public/assets to Cloudinary and writes client/src/assets-manifest.json.
 * Run `npm run upload:assets`, then rebuild the client. The build rewrites /assets/<file> to the Cloudinary URLs.
 */
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { env } from '../config/env.js';
import { cloudinary, cloudinaryReady } from '../utils/cloudinary.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const dir = path.resolve(__dirname, '../../../client/public/assets');
const out = path.resolve(__dirname, '../../../client/src/assets-manifest.json');

if (!cloudinaryReady()) {
  console.error('Add CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY and CLOUDINARY_API_SECRET to server/.env first.');
  process.exit(1);
}
const manifest = {};
for (const file of fs.readdirSync(dir)) {
  const res = await cloudinary.uploader.upload(path.join(dir, file), {
    folder: `${env.cloudinary.folder}/site`, public_id: path.parse(file).name, overwrite: true, resource_type: 'image',
  });
  // f_auto,q_auto lets Cloudinary pick the best format and quality for each visitor
  manifest[file] = res.secure_url.replace('/upload/', '/upload/f_auto,q_auto/');
  console.log(file, '->', manifest[file]);
}
fs.writeFileSync(out, JSON.stringify(manifest, null, 2));
console.log(`Wrote ${out}`);
