import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const moduleExport = require('./node_modules/opencascade.js/dist/opencascade.wasm.js');
console.log('EXPORT TYPE', typeof moduleExport);
console.log('EXPORT KEYS', Object.keys(moduleExport));
console.log('EXPORT', moduleExport);
