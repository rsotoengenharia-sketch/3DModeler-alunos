/**
 * src/ifc/tools/floorTool.js — ferramenta de inserção de PISO.
 *
 * Piso é um IfcSlab com PredefinedType=FLOOR. Geometricamente idêntico à laje,
 * então reusa `slabPrism` no preview; distingue-se pela cor e pelo backend
 * `createFloor`.
 *
 * Máquina de estados: polygon (clica interseções de grid formando o contorno).
 * Fecha de três formas: clicar no 1º ponto, duplo-clique ou Enter.
 */
import {
  slabPrism,
  polygonAreaXY,
  localSlabPolyline,
} from "../geometry/slabPrism.js";
import { BEAM_MIN_LENGTH, SLAB_MIN_AREA } from "../insertion/constants.js";

function drawFloor(ctx, candidate = null) {
  if (!ctx.points?.length) return;
  const thickness = Number(ctx.form.thickness) || 0.25;
  const pts = candidate ? [...ctx.points, candidate.clone()] : [...ctx.points];
  const pv = ctx.preview.begin("ifc-floor-construction-preview");
  if (pts.length >= 2) {
    pv.line([...pts, pts[0]], { color: 0xffffff, opacity: 1, depthTest: false });
  }
  if (pts.length >= 3) {
    const geo = slabPrism(pts, thickness);
    if (geo) pv.solid(geo, { fill: 0x2dd4bf, edge: 0xccfbf1, opacity: 0.38 });
  }
  ctx.candidate = candidate?.clone() ?? null;
}

function finishFloor(ctx) {
  if (!ctx.points || ctx.points.length < 3) {
    ctx.setStatus("Piso: informe ao menos 3 pontos.");
    return;
  }
  if (Math.abs(polygonAreaXY(ctx.points)) < SLAB_MIN_AREA) {
    ctx.setStatus("Piso: o polígono está muito pequeno ou inválido.");
    return;
  }
  const thickness = Number(ctx.form.thickness) || 0.25;
  const origin = ctx.points[0].clone();
  origin.z -= thickness;
  ctx.commit(
    ctx.api.createFloor,
    {
      name: ctx.nextName(),
      thickness,
      polyline: localSlabPolyline(ctx.points),
      position: [origin.x, origin.y, origin.z],
      rotation_z: 0,
      storey_guid: ctx.level.guid,
    },
    "Piso"
  );
}

export const floorTool = {
  id: "floor",
  label: "Piso",
  prefix: "P",
  fields: ["thickness"],
  defaults: { thickness: 0.25 },
  minIntersections: 3,

  start(ctx) {
    ctx.phase = "polygon";
    ctx.points = [];
    return `Piso: clique as interseções no nível ${ctx.level.name ?? ""}. Para fechar: clique no 1º ponto, duplo-clique ou Enter.`;
  },

  onPointerDown(ctx, ev) {
    const snap = ctx.snapToGrid(ev);
    if (!snap) {
      ctx.setStatus("Piso: aproxime o mouse de uma interseção grid/nível.");
      return;
    }
    const point = snap.point.clone();
    const first = ctx.points[0];
    const last = ctx.points[ctx.points.length - 1];
    if (first && ctx.points.length >= 3 && point.distanceTo(first) < BEAM_MIN_LENGTH) {
      finishFloor(ctx);
      return;
    }
    if (last && point.distanceTo(last) < BEAM_MIN_LENGTH) {
      ctx.setStatus("Piso: escolha uma próxima interseção diferente.");
      return;
    }
    if (ctx.points.some((p) => p.distanceTo(point) < BEAM_MIN_LENGTH)) {
      ctx.setStatus("Piso: esse ponto já foi usado. Clique o primeiro ponto para fechar.");
      return;
    }
    ctx.points.push(point);
    drawFloor(ctx);
    ctx.setStatus(
      ctx.points.length < 3
        ? "Piso: continue clicando interseções do contorno."
        : "Piso: clique mais pontos ou feche (1º ponto, duplo-clique ou Enter)."
    );
  },

  onPointerMove(ctx, ev) {
    if (!ctx.points?.length) return;
    const snap = ctx.snapToGrid(ev);
    drawFloor(ctx, snap?.point ?? null);
  },

  onKey(ctx, key) {
    if (key === "Enter") finishFloor(ctx);
  },

  onDoubleClick(ctx, ev) {
    if ((ctx.points?.length ?? 0) >= 3) {
      ev.preventDefault?.();
      ev.stopPropagation?.();
      finishFloor(ctx);
    }
  },
};
