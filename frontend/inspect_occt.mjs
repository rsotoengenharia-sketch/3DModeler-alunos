import initOpenCascade from 'opencascade.js';
import { writeFileSync } from 'fs';

(async () => {
  try {
    const oc = await initOpenCascade();
    const keys = Object.keys(oc).sort();
    const filter = keys.filter(k => /BRepAlgoAPI|BRepPrimAPI|TopTools|TopoDS|STEPControl|gp_|TopExp|BRepMesh|TopAbs|BRepBuilderAPI|BRepPrim|BRepAlgo|BRepBuilderAPI/.test(k));
    writeFileSync('occt_keys.txt', filter.join('\n'));
  } catch (e) {
    writeFileSync('occt_keys_error.txt', e.stack || String(e));
  }
})();
