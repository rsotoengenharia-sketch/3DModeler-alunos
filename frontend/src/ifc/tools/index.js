/**
 * src/ifc/tools/index.js
 *
 * Registro das ferramentas de inserção. Para adicionar uma geometria nova:
 *   1. crie src/ifc/geometry/<forma>.js (função pura → BufferGeometry);
 *   2. crie src/ifc/tools/<forma>Tool.js (copie columnTool.js);
 *   3. adicione UMA linha aqui.
 *
 * O IfcPanel monta o seletor, os campos do formulário e o botão a partir deste
 * objeto — não há `if` por tipo na UI.
 */
import { wallTool } from "./wallTool.js";
import { partitionTool } from "./partitionTool.js";
import { slabTool } from "./slabTool.js";
import { floorTool } from "./floorTool.js";
import { beamTool } from "./beamTool.js";
import { columnTool } from "./columnTool.js";
import { doorTool, windowTool } from "./fillingTool.js";

export const INSERTION_TOOLS = {
  [wallTool.id]: wallTool,
  [partitionTool.id]: partitionTool,
  [slabTool.id]: slabTool,
  [floorTool.id]: floorTool,
  [beamTool.id]: beamTool,
  [columnTool.id]: columnTool,
  [doorTool.id]: doorTool,
  [windowTool.id]: windowTool,
};
