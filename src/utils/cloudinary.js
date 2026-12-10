import { v2 as cloudinary } from 'cloudinary';
import { env } from '../config/env.js';

export const cloudinaryReady = () => !!(env.cloudinary.cloudName && env.cloudinary.apiKey && env.cloudinary.apiSecret);

if (cloudinaryReady()) {
  cloudinary.config({ cloud_name: env.cloudinary.cloudName, api_key: env.cloudinary.apiKey, api_secret: env.cloudinary.apiSecret, secure: true });
}

/** Upload a buffer (image or video) to Cloudinary. */
export function uploadBuffer(buffer, { folder = env.cloudinary.folder, resourceType = 'auto' } = {}) {
  return new Promise((resolve, reject) => {
    const stream = cloudinary.uploader.upload_stream({ folder, resource_type: resourceType }, (err, res) => (err ? reject(err) : resolve(res)));
    stream.end(buffer);
  });
}

export const destroyAsset = (publicId, resourceType = 'image') => cloudinary.uploader.destroy(publicId, { resource_type: resourceType });
export { cloudinary };
