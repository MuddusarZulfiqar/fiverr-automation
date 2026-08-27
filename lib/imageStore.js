const fs = require('fs');
const path = require('path');

const DATA_DIR = path.join(__dirname, '..', 'data');

// Detects the real image format from its actual bytes rather than trusting
// the filename extension — extensions are unreliable (e.g. browsers can save
// a WebP image with a ".png" name), and Claude's API rejects a mismatch
// between the declared media_type and the actual image content.
function detectMediaType(buffer) {
  if (buffer.length >= 8 && buffer[0] === 0x89 && buffer[1] === 0x50 && buffer[2] === 0x4e && buffer[3] === 0x47) {
    return 'image/png';
  }
  if (buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return 'image/jpeg';
  }
  if (buffer.length >= 12 && buffer.toString('ascii', 0, 4) === 'RIFF' && buffer.toString('ascii', 8, 12) === 'WEBP') {
    return 'image/webp';
  }
  if (buffer.length >= 6 && ['GIF87a', 'GIF89a'].includes(buffer.toString('ascii', 0, 6))) {
    return 'image/gif';
  }
  return null;
}

// webPath is a path like "/uploads/gig-3-172xxxxx.jpg". Returns
// { buffer, mediaType } or null if missing/unreadable.
function readImageFile(webPath) {
  if (!webPath) return null;

  const absPath = path.join(DATA_DIR, webPath.replace(/^\//, ''));
  if (!fs.existsSync(absPath)) return null;

  const buffer = fs.readFileSync(absPath);
  const mediaType = detectMediaType(buffer);
  if (!mediaType) return null;

  return { buffer, mediaType };
}

// gig.image_path is a web path like "/uploads/gig-3-172xxxxx.jpg"
function buildImageBlock(gig) {
  const file = readImageFile(gig.image_path);
  if (!file) return null;

  return {
    type: 'image',
    source: { type: 'base64', media_type: file.mediaType, data: file.buffer.toString('base64') },
  };
}

module.exports = { buildImageBlock, readImageFile, detectMediaType };
