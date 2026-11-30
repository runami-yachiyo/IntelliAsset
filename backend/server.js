// Compatibility launcher. Business logic lives in backend/src/*.ts.
const fs = require('node:fs');
const path = require('node:path');
if (!fs.existsSync(path.join(__dirname, '../dist/web/index.html'))) {
  throw Error('Run npm run build before starting IntelliAsset.');
}
require('tsx/cjs');
require('./src/server.ts');
