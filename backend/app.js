// Compatibility entry for tooling; active API implementation is TypeScript.
require('tsx/cjs');
module.exports = require('./src/app.ts').default;
