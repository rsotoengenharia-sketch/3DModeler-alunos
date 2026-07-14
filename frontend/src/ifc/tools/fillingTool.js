/**
 * src/ifc/tools/fillingTool.js — ferramentas de PORTA e JANELA (esquadrias).
 *
 * Diferente das demais ferramentas (que inserem geometria livre com snap em
 * grid/nível), porta e janela precisam de uma PAREDE HOSPEDEIRA: o backend cria
 * um IfcOpeningElement que fura a parede (add_feature) e a esquadria que
 * preenche o vão (add_filling), devolvendo `affected_guids` = [parede, esquadria]
 * para retessellar as duas.
 *
 * Interação (uma fase, "pick"): o usuário mira uma parede; o raycast (ctx.pick)
 * devolve o guid + o ponto do mundo atingido. O ponto vai ao backend, que o
 * projeta no eixo local da parede (acompanha paredes rotacionadas). Largura,
 * altura e peitoril (sill) vêm do formulário.
 */
import * as THREE from "three";

const isWall = (hit) =>
  hit && (hit.type === "IfcWall" || hit.type === "IfcWallStandardCase");

function drawMarker(ctx, point, color) {
  // pequeno cubo no ponto de inserção — só um indicador (a orientação real do
  // vão é resolvida no backend, no frame da parede).
  const geo = new THREE.BoxGeometry(0.16, 0.16, 0.16).translate(
    point[0],
    point[1],
    point[2]
  );
  ctx.preview.begin("ifc-filling-marker").solid(geo, {
    fill: color,
    edge: 0x475569, // aresta escura p/ o marcador branco não sumir
    opacity: 0.7,
  });
}

/**
 * Fábrica das ferramentas de esquadria. Porta e janela só diferem em
 * id/label/prefixo, na função de API (`apiKey` em `ctx.api`) e nos padrões.
 */
function makeFillingTool({ id, label, prefix, apiKey, defaults, color }) {
  return {
    id,
    label,
    prefix,
    fields: ["width", "height", "sill"],
    defaults,
    minIntersections: 0,

    start(ctx) {
      ctx.phase = "pick";
      return `${label}: clique sobre uma parede para inserir.`;
    },

    onPointerMove(ctx, ev) {
      const hit = ctx.pick(ev);
      if (isWall(hit)) {
        drawMarker(ctx, hit.point, color);
        ctx.setStatus(`${label}: clique para inserir na parede.`);
      } else {
        ctx.preview.clear();
        ctx.setStatus(`${label}: aponte para uma parede.`);
      }
    },

    onPointerDown(ctx, ev) {
      const hit = ctx.pick(ev);
      if (!isWall(hit)) {
        ctx.setStatus(`${label}: o clique precisa ser sobre uma parede.`);
        return;
      }
      const width = Number(ctx.form.width) || defaults.width;
      const height = Number(ctx.form.height) || defaults.height;
      const sill = Number(ctx.form.sill) || 0;
      ctx.commit(
        ctx.api[apiKey],
        {
          name: ctx.nextName(),
          host_guid: hit.guid,
          point: hit.point,
          width,
          height,
          sill,
        },
        label
      );
    },
  };
}

export const doorTool = makeFillingTool({
  id: "door",
  label: "Porta",
  prefix: "P",
  apiKey: "createDoor",
  defaults: { width: 0.9, height: 2.1, sill: 0 },
  color: 0xffffff, // branco (IfcDoor)
});

export const windowTool = makeFillingTool({
  id: "window",
  label: "Janela",
  prefix: "J",
  apiKey: "createWindow",
  defaults: { width: 1.2, height: 1.2, sill: 1.0 },
  color: 0xffffff, // branco (IfcWindow)
});
