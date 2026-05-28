/**
 * src/occt/VolumeEditorAdvanced.js
 *
 * Extensão do VolumeEditor com operações avançadas:
 *   - Loft (BRepOffsetAPI_ThruSections)
 *   - Operações booleanas (BRepAlgoAPI_Fuse / Cut / Common)
 *   - Shell → Solid (BRepBuilderAPI_MakeSolid)
 *   - Exportação STEP (STEPControl_Writer)
 *   - API fluente encadeável (VolumeBuilder)
 *
 * Construtores e métodos OCCT usados (OCCT 7.7+):
 *   BRepOffsetAPI_ThruSections_1(isSolid, ruled, pres3d)
 *     .AddWire(wire)  .Build()  .IsDone()  .Shape()
 *
 *   BRepAlgoAPI_Fuse_1()   → default constructor (SetShape1/2 + Build)
 *   BRepAlgoAPI_Cut_1()    → idem
 *   BRepAlgoAPI_Common_1() → idem
 *     .SetShape1(shape)  .SetShape2(shape)  .Build()  .IsDone()  .Shape()
 *
 *   BRepBuilderAPI_MakeSolid_3(shell)  → construtor nº 3 (Shell → Solid)
 *     .IsDone()  .Solid()
 *
 *   STEPControl_Writer_1()
 *     .Transfer(shape, stepModelType, compgraph)
 *     .Write(filename)
 *
 *   TopExp_Explorer_2(shape, TopAbs_WIRE) — extrai outer wire de uma face
 *   oc.TopoDS.Wire_1(shape)              — downcast para TopoDS_Wire
 */

import * as THREE from "three";
import {
  initOCCT,
  cleanupOCCT,
  buildGpPln,
  planeConfigFromPivot, // re-exportado adiante
  pointsToOCCTWire,
  wireToFace,
  shapeToThreeMesh,
  buildFaceFromPoints, // re-exportado adiante
  extrudeFace,
  revolveFace,
  getWireFromFace,
  VolumeEditor,
} from "./VolumeEditor.js";

// Re-exporta tudo da Parte 1+2 para que o caller importe apenas daqui
export {
  initOCCT,
  cleanupOCCT,
  buildGpPln,
  planeConfigFromPivot,
  pointsToOCCTWire,
  wireToFace,
  shapeToThreeMesh,
  buildFaceFromPoints,
  extrudeFace,
  revolveFace,
  getWireFromFace,
  VolumeEditor,
};

// ═══════════════════════════════════════════════════════════════════════════════
// AUXILIAR: extrai o outer wire de uma face
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * Retorna o primeiro (outer) `TopoDS_Wire` de uma face.
 * Necessário para `BRepOffsetAPI_ThruSections`, que aceita wires, não faces.
 *
 * @param {object} oc
 * @param {object} face  TopoDS_Face
 * @returns {object | null}  TopoDS_Wire (não precisa ser deletado — referência interna)
 */
function faceOuterWire(oc, face) {
  // Terceiro parâmetro (ToAvoid) obrigatório no binding Emscripten
  const exp = new oc.TopExp_Explorer_2(
    face,
    oc.TopAbs_ShapeEnum.TopAbs_WIRE,
    oc.TopAbs_ShapeEnum.TopAbs_SHAPE,
  );
  if (!exp.More()) {
    exp.delete();
    return null;
  }
  const wire = oc.TopoDS.Wire_1(exp.Current()); // downcast TopoDS_Shape → TopoDS_Wire
  exp.delete();
  return wire;
}

// ═══════════════════════════════════════════════════════════════════════════════
// BLOCO A — LOFT: [TopoDS_Face] → TopoDS_Shape
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * Cria um sólido de loft passando por um array de faces planares.
 *
 * Cada face é reduzida ao seu outer wire antes de ser entregue ao
 * `BRepOffsetAPI_ThruSections`. Os wires devem ser compatíveis em topologia
 * (mesmo número de vértices ou seções simplesmente conexas).
 *
 * @param {object}   oc
 * @param {object[]} faces      Array de TopoDS_Face (mínimo 2).
 * @param {boolean}  [isSolid=true]  true = gera sólido fechado; false = shell.
 * @param {boolean}  [ruled=false]   true = superfícies regradas; false = smooth.
 * @param {number}   [quality=0.1]   Deflexão para triangulação do preview.
 * @returns {{ solid: object, geometry: THREE.BufferGeometry, dispose: ()=>void } | null}
 */
export function loftFaces(
  oc,
  faces,
  isSolid = true,
  ruled = false,
  quality = 0.1,
) {
  if (faces.length < 2) {
    console.error("[VolumeEditor] loftFaces: mínimo 2 faces necessárias.");
    return null;
  }

  // BRepOffsetAPI_ThruSections(isSolid, ruled, pres3d) → construtor #1
  const loft = new oc.BRepOffsetAPI_ThruSections_1(isSolid, ruled, 1e-6);

  for (const face of faces) {
    const wire = faceOuterWire(oc, face);
    if (!wire) {
      console.warn("[VolumeEditor] loftFaces: face sem wire ignorada.");
      continue;
    }
    loft.AddWire(wire);
    // wire é referência ao subshape da face — não precisa de cleanup
  }

  loft.Build();

  if (!loft.IsDone()) {
    console.error("[VolumeEditor] loftFaces: ThruSections falhou.");
    loft.delete();
    return null;
  }

  const solid = loft.Shape(); // cópia por valor — independente do builder
  loft.delete();

  const geometry = shapeToThreeMesh(oc, solid, quality);

  return {
    solid,
    geometry,
    dispose() {
      cleanupOCCT(solid);
      geometry?.dispose();
    },
  };
}

// ═══════════════════════════════════════════════════════════════════════════════
// BLOCO B — OPERAÇÕES BOOLEANAS
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * Executa uma operação booleana entre dois shapes.
 *
 * Usa a API moderna do OCCT 7.x (construtor padrão + SetShape1/2 + Build),
 * mais robusta que a API legada de construtor direto.
 *
 * Construtores usados (todos `_1` = default):
 *   BRepAlgoAPI_Fuse_1()    → SetShape1/2 → Build
 *   BRepAlgoAPI_Cut_1()     → idem
 *   BRepAlgoAPI_Common_1()  → idem
 *
 * @param {object}  oc
 * @param {object}  shapeA     TopoDS_Shape base (target em 'cut').
 * @param {object}  shapeB     TopoDS_Shape ferramenta (tool em 'cut').
 * @param {'fuse'|'cut'|'common'} type
 * @param {number}  [quality=0.1]
 * @returns {{ solid: object, geometry: THREE.BufferGeometry, dispose: ()=>void } | null}
 */
export function boolOp(oc, shapeA, shapeB, type, quality = 0.1) {
  let op;
  let listArgs = null;
  let listTools = null;

  try {
    // 1. Instancia o construtor correto tratando variações de build do WebAssembly
    if (type === "fuse") {
      op = oc.BRepAlgoAPI_Fuse_1 ? new oc.BRepAlgoAPI_Fuse_1() : new oc.BRepAlgoAPI_Fuse();
    } else if (type === "cut") {
      op = oc.BRepAlgoAPI_Cut_1 ? new oc.BRepAlgoAPI_Cut_1() : new oc.BRepAlgoAPI_Cut();
    } else if (type === "common") {
      op = oc.BRepAlgoAPI_Common_1 ? new oc.BRepAlgoAPI_Common_1() : new oc.BRepAlgoAPI_Common();
    } else {
      console.error(`[VolumeEditor] boolOp: tipo desconhecido '${type}'.`);
      return null;
    }

    // 2. Prepara as coleções de listas exigidas pelo OpenCascade
    listArgs = oc.TopTools_ListOfShape_1 ? new oc.TopTools_ListOfShape_1() : new oc.TopTools_ListOfShape();
    listTools = oc.TopTools_ListOfShape_1 ? new oc.TopTools_ListOfShape_1() : new oc.TopTools_ListOfShape();
    
    if (listArgs.Append_1) listArgs.Append_1(shapeA); else listArgs.Append(shapeA);
    if (listTools.Append_1) listTools.Append_1(shapeB); else listTools.Append(shapeB);

    // 3. Descobre dinamicamente os métodos compatíveis (Maiúsculo/Minúsculo)
    const setArguments = op.SetArguments ? op.SetArguments.bind(op) : op.setArguments ? op.setArguments.bind(op) : null;
    const setTools = op.SetTools ? op.SetTools.bind(op) : op.setTools ? op.setTools.bind(op) : null;

    if (!setArguments || !setTools) {
      throw new Error("Métodos de atribuição não mapeados no build do OCCT.");
    }

    // 4. Injeta as listas e executa a operação geométrica
    setArguments(listArgs);
    setTools(listTools);

    if (typeof op.Build === "function") op.Build();
    else if (typeof op.build === "function") op.build();

    // 5. Valida se a operação foi concluída
    const isDone = op.IsDone ? op.IsDone() : op.isDone ? op.isDone() : true;
    if (!isDone) {
      throw new Error(`Build geométrico do tipo '${type}' falhou.`);
    }

    const shapeMethod = op.Shape ? op.Shape.bind(op) : op.shape ? op.shape.bind(op) : null;
    if (!shapeMethod) {
      throw new Error("Método Shape não disponível no operador.");
    }

    const solid = shapeMethod();

    // Limpa a memória alocada nas listas auxiliares do WASM
    listArgs.delete();
    listTools.delete();
    op.delete();

    // 6. Triangula o sólido gerado para visualização no Three.js
    const geometry = shapeToThreeMesh(oc, solid, quality);
    if (!geometry) {
      console.error(`[VolumeEditor] boolOp '${type}': triangulação falhou ou shape vazio.`);
      if (typeof cleanupOCCT === "function") cleanupOCCT(solid);
      return null;
    }

    return {
      solid,
      geometry,
      dispose() {
        if (typeof cleanupOCCT === "function") cleanupOCCT(solid);
        geometry?.dispose();
      },
    };

  } catch (error) {
    console.error(`[VolumeEditor] Erro crítico em boolOp (${type}):`, error);
    if (listArgs && typeof listArgs.delete === "function") listArgs.delete();
    if (listTools && typeof listTools.delete === "function") listTools.delete();
    if (op && typeof op.delete === "function") op.delete();
    return null;
  }
}

/** União de dois shapes (A ∪ B). */
export const union = (oc, a, b, q) => boolOp(oc, a, b, "fuse", q);
/** Subtração de B de A (A − B). */
export const subtract = (oc, a, b, q) => boolOp(oc, a, b, "cut", q);
/** Interseção (A ∩ B). */
export const intersect = (oc, a, b, q) => boolOp(oc, a, b, "common", q);

// ═══════════════════════════════════════════════════════════════════════════════
// BLOCO C — SHELL → SOLID
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * Converte um `TopoDS_Shell` em `TopoDS_Solid` usando `BRepBuilderAPI_MakeSolid`.
 *
 * Útil quando `BRepPrimAPI_MakePrism` retorna um Shell (para geometria aberta)
 * ao invés de um Solid. O Shell deve ser fechado e manifold para obter um
 * Solid válido; de outro modo `IsDone()` retorna false.
 *
 * BRepBuilderAPI_MakeSolid(TopoDS_Shell) → construtor #3
 *
 * @param {object} oc
 * @param {object} shell  TopoDS_Shell — não é consumido.
 * @returns {{ solid: object, dispose: ()=>void } | null}
 */
export function makeSolidFromShell(oc, shell) {
  const builder = new oc.BRepBuilderAPI_MakeSolid_3(shell);

  if (!builder.IsDone()) {
    console.error(
      "[VolumeEditor] makeSolidFromShell: Shell não é fechado/manifold.",
    );
    builder.delete();
    return null;
  }

  const solid = builder.Solid();
  builder.delete();

  return {
    solid,
    dispose() {
      cleanupOCCT(solid);
    },
  };
}

// ═══════════════════════════════════════════════════════════════════════════════
// BLOCO D — EXPORT STEP
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * Exporta um `TopoDS_Shape` para STEP e dispara o download no browser.
 *
 * Compatível com importação direta no GiD (AP214 / AP203).
 * Usa o sistema de arquivos virtual do Emscripten (`oc.FS`).
 *
 * Pipeline:
 *   STEPControl_Writer_1()
 *   → .Transfer(solid, STEPControl_AsIs, true)
 *   → .Write("/tmp_ve.step")
 *   → oc.FS.readFile("/tmp_ve.step")
 *   → Blob → URL → <a download>
 *
 * @param {object}  solid     TopoDS_Shape a exportar.
 * @param {string}  [filename="modelo.step"]
 * @returns {Promise<Blob | null>}  O Blob do arquivo (útil para testes/servidor).
 */
export async function exportSTEP(solid, filename = "modelo.step") {
  const oc = await initOCCT();
  const tmpPath = "/tmp_ve_export.step";

  // STEPControl_Writer() → construtor padrão #1
  const writer = new oc.STEPControl_Writer_1();

  // Transfer(shape, mode, computeGraph)
  // STEPControl_AsIs = 0: exporta o shape como está (sem conversão de tipo)
  const status = writer.Transfer(
    solid,
    oc.STEPControl_StepModelType.STEPControl_AsIs,
    true, // computeGraph = true para sólidos complexos
  );

  // IFSelect_RetDone = 1 → sucesso
  const ok = status === oc.IFSelect_ReturnStatus.IFSelect_RetDone;
  if (!ok) {
    console.error(
      "[VolumeEditor] exportSTEP: Transfer falhou (status:",
      status,
      ")",
    );
    writer.delete();
    return null;
  }

  // Grava no sistema de arquivos virtual do Emscripten
  writer.Write(tmpPath);
  writer.delete();

  // Lê o arquivo gerado como Uint8Array
  let data;
  try {
    data = oc.FS.readFile(tmpPath, { encoding: "binary" });
  } catch (e) {
    console.error("[VolumeEditor] exportSTEP: leitura do FS falhou:", e);
    return null;
  } finally {
    try {
      oc.FS.unlink(tmpPath);
    } catch (_) {
      /* ignora */
    }
  }

  // Cria Blob e dispara download
  const blob = new Blob([data], { type: "application/step" });
  const url = URL.createObjectURL(blob);
  const a = Object.assign(document.createElement("a"), {
    href: url,
    download: filename,
  });
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);

  return blob;
}

// ═══════════════════════════════════════════════════════════════════════════════
// BLOCO E — VolumeEditorAdvanced (subclasse com operações avançadas)
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * Estende `VolumeEditor` (Partes 1+2) com loft, booleanas, exportação STEP
 * e o getter `getCurrentSolid`.
 *
 * Use diretamente para acesso explícito por ID, ou crie um `VolumeBuilder`
 * para a API fluente.
 */
export class VolumeEditorAdvanced extends VolumeEditor {
  /** Factory: cria e inicializa o OCCT. @returns {Promise<VolumeEditorAdvanced>} */
  static async create() {
    const oc = await initOCCT();
    return new VolumeEditorAdvanced(oc);
  }

  // ── Loft ──────────────────────────────────────────────────────────────────

  /**
   * Loft por uma lista de sketch IDs.
   *
   * @param {string[]} sketchIds  IDs de sketches registrados via `addSketch`.
   * @param {boolean}  [isSolid=true]
   * @param {boolean}  [ruled=false]
   * @param {number}   [quality=0.1]
   * @returns {{ id, solid, geometry, dispose } | null}
   */
  loft(sketchIds, isSolid = true, ruled = false, quality = 0.1) {
    if (sketchIds.length < 2) {
      console.error("[VolumeEditor] loft: mínimo 2 sketchIds necessários.");
      return null;
    }

    const faces = sketchIds.map((id) => this.getShape(id)).filter(Boolean);
    if (faces.length < 2) {
      console.error(
        "[VolumeEditor] loft: shapes não encontradas para os IDs fornecidos.",
      );
      return null;
    }

    const result = loftFaces(this._oc, faces, isSolid, ruled, quality);
    if (!result) return null;

    const id = this._genId();
    this._commit({
      id,
      type: "loft",
      parentId: sketchIds[0],
      params: { sketchIds, isSolid, ruled },
      shape: result.solid,
      geometry: result.geometry,
    });

    return {
      id,
      solid: result.solid,
      geometry: result.geometry,
      dispose: result.dispose,
    };
  }

  // ── Primitivos ────────────────────────────────────────────────────────────

  /**
   * Registra um sólido primitivo (cubo, cilindro, esfera, etc.) no histórico
   * do editor, tornando-o disponível para operações booleanas via getShape().
   *
   * @param {string} type       Tipo: "cube" | "cylinder" | "sphere" | "cone"
   * @param {object} params     Parâmetros do primitivo (size, radius, height…)
   * @param {object} occShape   TopoDS_Shape já construído pelo ThreeCanvas
   * @param {THREE.BufferGeometry} geometry  Geometria Three.js do mesh
   * @returns {{ id, solid, geometry } | null}
   */
  addPrimitive(type, params, occShape, geometry, position, quaternion) {
    const oc   = this._oc;
    const pos  = position   ?? new THREE.Vector3(0, 0, 0);
    const quat = quaternion ?? new THREE.Quaternion();

    if (!occShape) {
      // Eixos locais no espaço-mundo a partir da orientação do plano de trabalho
      const normalDir = new THREE.Vector3(0, 1, 0).applyQuaternion(quat); // direção de extrusão / eixo de revolução
      const rightDir  = new THREE.Vector3(1, 0, 0).applyQuaternion(quat); // "direita" no plano
      const fwdDir    = new THREE.Vector3(0, 0, 1).applyQuaternion(quat); // "frente" no plano

      try {
        if (type === "cube") {
          const s = Math.max(0.01, params?.size ?? 1);
          const h = s / 2;
          // Face base centralizada em pos, deslocada −h na normal para centrar o cubo
          const base = pos.clone().addScaledVector(normalDir, -h);
          const pts = [
            base.clone().addScaledVector(rightDir, -h).addScaledVector(fwdDir, -h),
            base.clone().addScaledVector(rightDir,  h).addScaledVector(fwdDir, -h),
            base.clone().addScaledVector(rightDir,  h).addScaledVector(fwdDir,  h),
            base.clone().addScaledVector(rightDir, -h).addScaledVector(fwdDir,  h),
          ];
          const { pln, ax3 } = buildGpPln(oc, base, normalDir);
          const wire = pointsToOCCTWire(oc, pts, pln);
          if (wire) {
            const face = wireToFace(oc, wire, pln);
            cleanupOCCT(wire, pln, ax3);
            if (face) {
              const extVec = normalDir.clone().multiplyScalar(s);
              const res = extrudeFace(oc, face, extVec);
              cleanupOCCT(face);
              if (res) { occShape = res.solid; geometry = res.geometry; }
            }
          } else {
            cleanupOCCT(pln, ax3);
          }

        } else if (type === "cylinder") {
          const r = Math.max(0.01, params?.radius ?? 0.5);
          const h = Math.max(0.01, params?.height ?? 1);
          const N = 32;
          // Círculo base centralizado em pos, deslocado −h/2 na normal para centrar o cilindro
          const base = pos.clone().addScaledVector(normalDir, -h / 2);
          const pts = Array.from({ length: N }, (_, i) => {
            const a = (2 * Math.PI * i) / N;
            return base.clone()
              .addScaledVector(rightDir, r * Math.cos(a))
              .addScaledVector(fwdDir,   r * Math.sin(a));
          });
          const { pln, ax3 } = buildGpPln(oc, base, normalDir);
          const wire = pointsToOCCTWire(oc, pts, pln);
          if (wire) {
            const face = wireToFace(oc, wire, pln);
            cleanupOCCT(wire, pln, ax3);
            if (face) {
              const extVec = normalDir.clone().multiplyScalar(h);
              const res = extrudeFace(oc, face, extVec);
              cleanupOCCT(face);
              if (res) { occShape = res.solid; geometry = res.geometry; }
            }
          } else {
            cleanupOCCT(pln, ax3);
          }

        } else if (type === "sphere") {
          const r = Math.max(0.01, params?.radius ?? 0.5);
          const N = 32;
          // Perfil semicircular centrado em pos: polo norte → equador → polo sul
          // O arco está no plano (normalDir, rightDir); o eixo de revolução é normalDir
          const pts = Array.from({ length: N + 1 }, (_, i) => {
            const theta = (Math.PI * i) / N;
            return pos.clone()
              .addScaledVector(normalDir, r * Math.cos(theta))
              .addScaledVector(rightDir,  r * Math.sin(theta));
          });
          // Plano do perfil: normal = fwdDir (perpendicular ao plano normalDir-rightDir)
          const { pln, ax3 } = buildGpPln(oc, pos, fwdDir);
          const wire = pointsToOCCTWire(oc, pts, pln);
          if (wire) {
            const face = wireToFace(oc, wire, pln);
            cleanupOCCT(wire, pln, ax3);
            if (face) {
              const res = revolveFace(oc, face, {
                origin: pos.clone(),
                direction: normalDir.clone(),
              }, 360);
              cleanupOCCT(face);
              if (res) { occShape = res.solid; geometry = res.geometry; }
            }
          } else {
            cleanupOCCT(pln, ax3);
          }
        }
      } catch (e) {
        console.error("[VolumeEditor] addPrimitive: falha ao construir shape OCCT:", e);
      }
    }

    if (!occShape) {
      console.error("[VolumeEditor] addPrimitive: não foi possível obter shape OCCT para o primitivo.");
      return null;
    }

    const id = this._genId();
    this._commit({
      id,
      type,
      parentId: null,
      params: { solidType: type, ...params },
      shape: occShape,
      geometry,
    });
    return { id, solid: occShape, geometry };
  }

  // ── Booleanas ─────────────────────────────────────────────────────────────

  /**
   * União: A ∪ B.
   * @param {string} solidIdA  ID do shape base.
   * @param {string} solidIdB  ID do shape ferramenta.
   * @param {number} [quality=0.1]
   */
  union(solidIdA, solidIdB, quality = 0.1) {
    return this._boolOp(solidIdA, solidIdB, "fuse", quality);
  }

  /**
   * Subtração: A − B.
   * @param {string} solidIdA  ID do shape base (alvo).
   * @param {string} solidIdB  ID do shape ferramenta (a subtrair).
   * @param {number} [quality=0.1]
   */
  subtract(solidIdA, solidIdB, quality = 0.1) {
    return this._boolOp(solidIdA, solidIdB, "cut", quality);
  }

  /**
   * Interseção: A ∩ B.
   * @param {string} solidIdA
   * @param {string} solidIdB
   * @param {number} [quality=0.1]
   */
  intersect(solidIdA, solidIdB, quality = 0.1) {
    return this._boolOp(solidIdA, solidIdB, "common", quality);
  }

  _boolOp(idA, idB, type, quality) {
    const shapeA = this.getShape(idA);
    const shapeB = this.getShape(idB);
    if (!shapeA || !shapeB) {
      console.error(
        `[VolumeEditor] ${type}: shapes '${idA}' / '${idB}' não encontradas.`,
      );
      return null;
    }

    const result = boolOp(this._oc, shapeA, shapeB, type, quality);
    if (!result) return null;

    const id = this._genId();
    this._commit({
      id,
      type,
      parentId: idA,
      params: { idA, idB },
      shape: result.solid,
      geometry: result.geometry,
    });

    return {
      id,
      solid: result.solid,
      geometry: result.geometry,
      dispose: result.dispose,
    };
  }

  // ── Shell → Solid ─────────────────────────────────────────────────────────

  /**
   * Converte um shell (por ID no histórico) em solid.
   * @param {string} shellId  ID de uma operação que produziu um TopoDS_Shell.
   * @returns {{ id, solid, geometry, dispose } | null}
   */
  solidifyShell(shellId, quality = 0.1) {
    const shell = this.getShape(shellId);
    if (!shell) {
      console.error(
        `[VolumeEditor] solidifyShell: shape '${shellId}' não encontrado.`,
      );
      return null;
    }

    const result = makeSolidFromShell(this._oc, shell);
    if (!result) return null;

    const geometry = shapeToThreeMesh(this._oc, result.solid, quality);
    const id = this._genId();

    this._commit({
      id,
      type: "solidify",
      parentId: shellId,
      params: { shellId },
      shape: result.solid,
      geometry,
    });

    return {
      id,
      solid: result.solid,
      geometry,
      dispose: () => {
        result.dispose();
        geometry?.dispose();
      },
    };
  }

  // ── getCurrentSolid ───────────────────────────────────────────────────────

  /**
   * Retorna o último shape sólido produzido no histórico ativo.
   * Percorre o cursor de trás para frente procurando por operações
   * que geram volume (extrude, revolve, loft, fuse, cut, common, solidify).
   *
   * @returns {{ solid: object, geometry: THREE.BufferGeometry } | null}
   */
  getCurrentSolid() {
    const SOLID_OPS = new Set([
      "extrude",
      "revolve",
      "loft",
      "fuse",
      "cut",
      "common",
      "solidify",
      "cube",
      "cylinder",
      "sphere",
      "cone",
    ]);
    for (let i = this._cursor; i >= 0; i--) {
      const op = this._ops[i];
      if (SOLID_OPS.has(op.type)) {
        return { solid: op.shape, geometry: op.geometry };
      }
    }
    return null;
  }

  // ── Exportação STEP ───────────────────────────────────────────────────────

  /**
   * Exporta o shape de um ID (ou o `getCurrentSolid` se não informado) para STEP.
   *
   * @param {string} [solidId]         ID da operação; omitir usa o último sólido.
   * @param {string} [filename="modelo.step"]
   * @returns {Promise<Blob | null>}
   */
  async exportSTEP(solidId, filename = "modelo.step") {
    const shape =
      (solidId ? this.getShape(solidId) : null) ??
      this.getCurrentSolid()?.solid;

    if (!shape) {
      console.error("[VolumeEditor] exportSTEP: nenhum solid encontrado.");
      return null;
    }
    return exportSTEP(shape, filename);
  }
}

// ═══════════════════════════════════════════════════════════════════════════════
// BLOCO F — VolumeBuilder (API fluente/encadeável)
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * API fluente encadeável sobre `VolumeEditorAdvanced`.
 *
 * Cada método retorna um **novo** `VolumeBuilder` imutável que aponta para
 * o mesmo editor interno compartilhado. Isso permite dividir a cadeia em
 * variáveis independentes (para booleanas entre dois sólidos, por ex.).
 *
 * @example
 * // ── Retângulo 10×5 no plano XY → extrudado 50 → download STEP ────────────
 *
 * import * as THREE from "three";
 * import { VolumeBuilder } from "./occt/VolumeEditorAdvanced.js";
 *
 * const ed = await VolumeBuilder.create();
 *
 * const planeXY = {
 *   origin: new THREE.Vector3(0, 0, 0),
 *   normal: new THREE.Vector3(0, 0, 1),  // normal Z = plano XY
 * };
 *
 * // Caixa 10×5×50
 * const rect = [
 *   new THREE.Vector3( 0, 0, 0),
 *   new THREE.Vector3(10, 0, 0),
 *   new THREE.Vector3(10, 5, 0),
 *   new THREE.Vector3( 0, 5, 0),
 * ];
 * const box = ed.addSketch(rect, planeXY).extrude(50);
 *
 * // Cilindro de subração (aproximação com polígono de 32 lados)
 * const N = 32, R = 2;
 * const circle = Array.from({ length: N }, (_, i) => {
 *   const a = (2 * Math.PI * i) / N;
 *   return new THREE.Vector3(5 + R * Math.cos(a), 2.5 + R * Math.sin(a), 0);
 * });
 * const hole = ed.addSketch(circle, planeXY).extrude(50);
 *
 * // Booleana: caixa − furo
 * const result = box.subtract(hole);
 *
 * // Preview na cena Three.js
 * const mat = new THREE.MeshStandardMaterial({ color: 0x44aaff, metalness: 0.2 });
 * scene.add(new THREE.Mesh(result.geometry, mat));
 *
 * // Exporta para GiD
 * await result.step("peca.step");
 *
 * // Histórico
 * console.log(ed.history);
 * // [{ type:'sketch' }, { type:'extrude' }, { type:'sketch' }, { type:'extrude' }, { type:'cut' }]
 *
 * // Undo / Redo
 * ed.undo().undo();
 * console.log(ed.history.at(-1).type); // 'extrude'
 * ed.redo();
 *
 * // Limpeza
 * ed.dispose();
 *
 * // ── Loft: seção quadrada → seção circular ─────────────────────────────────
 * const square = [ v(0,0,0), v(4,0,0), v(4,4,0), v(0,4,0) ];
 * const circ32 = Array.from({ length:32 }, (_,i) => {
 *   const a = (2*Math.PI*i)/32;
 *   return new THREE.Vector3(2+2*Math.cos(a), 2+2*Math.sin(a), 10);
 * });
 * const body = (await VolumeBuilder.create())
 *   .addSketch(square, { origin: new THREE.Vector3(0,0,0), normal: new THREE.Vector3(0,0,1) })
 *   .addSketch(circ32, { origin: new THREE.Vector3(0,0,10), normal: new THREE.Vector3(0,0,1) })
 *   .loft();
 * scene.add(new THREE.Mesh(body.geometry, mat));
 */
export class VolumeBuilder {
  /**
   * @param {VolumeEditorAdvanced} editor   Editor compartilhado entre builders.
   * @param {string|null} solidId           ID do último sólido produzido.
   * @param {string[]}    sketchIds         Sketches acumulados para loft.
   * @param {string|null} lastId            ID da última operação qualquer.
   */
  constructor(editor, solidId = null, sketchIds = [], lastId = null) {
    this._ed = editor;
    this._solidId = solidId;
    this._sketchIds = sketchIds;
    this._lastId = lastId;
  }

  // ── Factory ──────────────────────────────────────────────────────────────

  /** Cria um VolumeBuilder com OCCT inicializado. @returns {Promise<VolumeBuilder>} */
  static async create() {
    const ed = await VolumeEditorAdvanced.create();
    return new VolumeBuilder(ed);
  }

  // ── Sketches ─────────────────────────────────────────────────────────────

  /**
   * Adiciona um sketch (face ou wire).
   * O ID é acumulado em `_sketchIds` (usado por `.loft()`).
   *
   * @param {THREE.Vector3[]} points
   * @param {{ origin: THREE.Vector3, normal: THREE.Vector3 }} planeConfig
   * @param {number} [quality=0.1]
   * @param {string} [tool='polyline']
   */
  addSketch(points, planeConfig, quality = 0.1, tool = 'polyline') {
    const r = this._ed.addSketch(points, planeConfig, quality, tool);
    if (!r) return this;
    return this._next({ sketchIds: [...this._sketchIds, r.id], lastId: r.id });
  }

  // ── Operações de criação de volume ────────────────────────────────────────

  /**
   * Extruda o sketch mais recentemente adicionado.
   * @param {THREE.Vector3 | number} distanceOrVec
   * @param {{ quality?: number, normal?: THREE.Vector3 }} [options]
   */
  extrude(distanceOrVec, options) {
    const sketchId = this._lastSketch();
    if (!sketchId) {
      console.error("[VolumeBuilder] extrude: nenhum sketch ativo.");
      return this;
    }
    const r = this._ed.extrude(sketchId, distanceOrVec, options);
    if (!r) return this;
    return this._next({ solidId: r.id, sketchIds: [], lastId: r.id });
  }

  /**
   * Revolve o sketch mais recentemente adicionado.
   * @param {{ origin: THREE.Vector3, direction: THREE.Vector3 } | THREE.Line3} axis
   * @param {number} [angleDegrees=360]
   * @param {{ quality?: number }} [options]
   */
  revolve(axis, angleDegrees = 360, options) {
    const sketchId = this._lastSketch();
    if (!sketchId) {
      console.error("[VolumeBuilder] revolve: nenhum sketch ativo.");
      return this;
    }
    const r = this._ed.revolve(sketchId, axis, angleDegrees, options);
    if (!r) return this;
    return this._next({ solidId: r.id, sketchIds: [], lastId: r.id });
  }

  /**
   * Loft pelos sketches acumulados desde o último `.loft()` / `.extrude()` / `.revolve()`.
   * É necessário ter chamado `.addSketch()` pelo menos 2 vezes antes.
   *
   * @param {boolean} [isSolid=true]
   * @param {boolean} [ruled=false]
   * @param {number}  [quality=0.1]
   */
  loft(isSolid = true, ruled = false, quality = 0.1) {
    if (this._sketchIds.length < 2) {
      console.error(
        "[VolumeBuilder] loft: acumule pelo menos 2 sketches antes de chamar .loft().",
      );
      return this;
    }
    const r = this._ed.loft(this._sketchIds, isSolid, ruled, quality);
    if (!r) return this;
    return this._next({ solidId: r.id, sketchIds: [], lastId: r.id });
  }

  // ── Operações booleanas ───────────────────────────────────────────────────

  /**
   * União: this ∪ other.
   * @param {VolumeBuilder | string} other  Outro builder ou solidId.
   * @param {number} [quality=0.1]
   */
  union(other, quality = 0.1) {
    return this._bool("union", other, quality);
  }

  /**
   * Subtração: this − other.
   * @param {VolumeBuilder | string} other  Shape a subtrair.
   * @param {number} [quality=0.1]
   */
  subtract(other, quality = 0.1) {
    return this._bool("subtract", other, quality);
  }

  /**
   * Interseção: this ∩ other.
   * @param {VolumeBuilder | string} other
   * @param {number} [quality=0.1]
   */
  intersect(other, quality = 0.1) {
    return this._bool("intersect", other, quality);
  }

  _bool(method, other, quality) {
    const toolId = other instanceof VolumeBuilder ? other._solidId : other;
    if (!this._solidId || !toolId) {
      console.error(`[VolumeBuilder] ${method}: solid IDs inválidos.`);
      return this;
    }
    const r = this._ed[method](this._solidId, toolId, quality);
    if (!r) return this;
    return this._next({ solidId: r.id, lastId: r.id });
  }

  // ── Undo / Redo ──────────────────────────────────────────────────────────

  /** Desfaz a última operação. O builder permanece imutável; o editor é atualizado. */
  undo() {
    this._ed.undo();
    return this;
  }

  /** Refaz a última operação desfeita. */
  redo() {
    this._ed.redo();
    return this;
  }

  // ── Exportação ───────────────────────────────────────────────────────────

  /**
   * Exporta o sólido atual para STEP e dispara o download.
   * @param {string} [filename="modelo.step"]
   * @returns {Promise<this>}  Permite continuar a cadeia após await.
   */
  async step(filename = "modelo.step") {
    await this._ed.exportSTEP(this._solidId, filename);
    return this;
  }

  // ── Getters ──────────────────────────────────────────────────────────────

  /** BufferGeometry da última operação (sketch, extrude, loft, etc.). */
  get geometry() {
    return this._ed.getGeometry(this._lastId);
  }

  /** TopoDS_Shape da última operação. */
  get solid() {
    return this._ed.getShape(this._lastId);
  }

  /**
   * Retorna `{ solid, geometry }` do último sólido no histórico ativo.
   * @returns {{ solid: object, geometry: THREE.BufferGeometry } | null}
   */
  getCurrentSolid() {
    return this._ed.getCurrentSolid();
  }

  /** Histórico serializável das operações ativas (sem handles WASM). */
  get history() {
    return this._ed.history;
  }

  /** `true` se houver operações para desfazer. */
  get canUndo() {
    return this._ed.canUndo;
  }

  /** `true` se houver operações desfeitas para refazer. */
  get canRedo() {
    return this._ed.canRedo;
  }

  // ── Limpeza ──────────────────────────────────────────────────────────────

  /** Libera todos os recursos WASM + BufferGeometries. */
  dispose() {
    this._ed.dispose();
    return this;
  }

  // ── Internos ─────────────────────────────────────────────────────────────

  _next(patch) {
    return new VolumeBuilder(
      this._ed,
      patch.solidId !== undefined ? patch.solidId : this._solidId,
      patch.sketchIds !== undefined ? patch.sketchIds : this._sketchIds,
      patch.lastId !== undefined ? patch.lastId : this._lastId,
    );
  }

  _lastSketch() {
    return this._sketchIds.at(-1) ?? null;
  }
}
