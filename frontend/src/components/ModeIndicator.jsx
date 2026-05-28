/**
 * src/components/ModeIndicator.jsx
 *
 * Overlay de texto que exibe a ferramenta ativa e seus atalhos de teclado.
 * Posicionado abaixo da TopBar e à direita da barra lateral (Toolbar).
 *
 * Props:
 *   activeTool {string} — ID da ferramenta ativa (ex: "select", "line")
 */

import "./Toolbar.css";

const TOOL_LABELS = {
  select:   "Selecionar",
  line:     "Linha — clique 2 pontos",
  polyline: "Polilinha — clique pontos, Enter ou 2×clique para finalizar",
  arc:      "Arco — clique início, ponto no arco, fim",
  spline:   "Spline — clique pontos, Enter ou 2×clique para finalizar",
  solid:    "Sólido — clique no plano para posicionar",
  circle:   "Círculo — clique para posicionar o centro",
  rect:     "Retângulo — clique para posicionar o centro",
};

export default function ModeIndicator({ activeTool }) {
  const label = TOOL_LABELS[activeTool] ?? "Selecionar";

  return (
    <div className="mode-indicator-modern">
      {label}
      {activeTool !== "select" && (
        <span style={{ color: "#666", marginLeft: 10 }}>
          Esc = cancelar  |  C = limpar
        </span>
      )}
    </div>
  );
}
