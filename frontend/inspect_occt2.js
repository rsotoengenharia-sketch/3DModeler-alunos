import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const initOpenCascade = require('./node_modules/opencascade.js/dist/opencascade.wasm.js').default;
const wasmPath = new URL('./node_modules/opencascade.js/dist/opencascade.wasm.wasm', import.meta.url).href;
const p = initOpenCascade({ locateFile: () => wasmPath });
p.then(oc => {
  console.log('READY');
  const keys = Object.keys(oc);
  const filtered = keys.filter(k => k.startsWith('BRepPrimAPI_') || k.startsWith('BRepAlgoAPI_') || k.startsWith('BOPAlgo_') || k.startsWith('BRepTools_') || k.startsWith('TopExp_') || k.startsWith('TopoDS_'));
  console.log(filtered.sort().join('\n'));
  process.exit(0);
}).catch(e => {
  console.error('ERROR', e);
  process.exit(1);
});
