import { dirname } from 'path';
import { fileURLToPath } from 'url';
global.__dirname = dirname(fileURLToPath(import.meta.url));
import initOpenCascade from 'opencascade.js/dist/opencascade.wasm.js';
(async()=>{
  try {
    const oc = await initOpenCascade({ locateFile:path=>path });
    console.log('OK', Object.keys(oc).length);
    console.log(Object.keys(oc).filter(k=>/BRepPrimAPI|BRepAlgoAPI|TopTools|TopoDS|STEPControl|gp_|TopExp|BRepMesh|TopAbs|BRepBuilderAPI|BRepPrim|BRepAlgo|BRepBuilderAPI/.test(k)).sort().join('\n'));
    process.exit(0);
  } catch(e) {
    console.error('ERR', e);
    process.exit(1);
  }
})();
