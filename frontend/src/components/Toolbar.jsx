/**
 * src/components/Toolbar.jsx
 *
 * Barra lateral esquerda de ferramentas do modelador 3D.
 * Organizada em grupos colapsáveis (accordion) com ícones e labels.
 *
 * Grupos:
 *   ✏  Desenhar 2D  — Selecionar, Linha, Polilinha, Arco, Spline
 *   ⬛  Sólidos      — Abrir diálogo de primitivos (cubo/cilindro/esfera)
 *   ⬡  NURBS        — Gerar Superfície, Subdivisão de curva, Malha FEM
 *   ◈  Editor 3D    — Toggle do painel de volume OCCT
 *
 * Props:
 *   activeTool          {string}   — ID da ferramenta ativa
 *   onToolChange        {function} — callback ao selecionar ferramenta
 *   selectedCurveCount  {number}   — curvas selecionadas no canvas
 *   onGenerateSurface   {function} — gera superfície NURBS
 *   onOpenSubdiv        {function} — abre diálogo de subdivisão FEM
 *   onOpenSolid         {function} — abre diálogo de sólido primitivo
 *   volumeOpen          {boolean}  — painel de volume visível
 *   onVolumeToggle      {function} — toggle do painel de volume
 *   surfaceSelected     {boolean}  — superfície selecionada no canvas
 *   onOpenMesh          {function} — abre painel de malha FEM
 *   onExport            {function} — exportar JSON (usado no TopBar)
 *   onImport            {function} — importar JSON (usado no TopBar)
 */

import { useState } from "react";
import "./Toolbar.css";

// ── Ferramentas de Desenho 2D ──────────────────────────────────────────────────

const DRAW_TOOLS = [
  {
    id: "select",
    icon: "↖",
    label: "Selecionar",
    title: "Modo de seleção — habilita TransformControls (Esc)",
  },
  {
    id: "line",
    icon: "╱",
    label: "Linha",
    title: "Linha reta — 2 cliques para definir os extremos",
  },
  {
    id: "polyline",
    icon: "⌒",
    label: "Polilinha",
    title: "Polilinha — N cliques; Enter ou 2×clique para finalizar",
  },
  {
    id: "arc",
    icon: "⌢",
    label: "Arco",
    title: "Arco — 3 pontos: início, ponto no arco, fim",
  },
  {
    id: "spline",
    icon: "∿",
    label: "Spline",
    title: "Spline interpolante — N cliques; Enter ou 2×clique para finalizar",
  },
  {
    id: "circle",
    icon: "⊙",
    label: "Círculo",
    title: "Círculo — define o diâmetro e clique para posicionar o centro",
  },
  {
    id: "rect",
    icon: "▭",
    label: "Retângulo",
    title: "Retângulo — define as dimensões (a × b) e clique para posicionar o centro",
  },
];

// ── Componente principal ───────────────────────────────────────────────────────

export default function Toolbar({
  activeTool,
  onToolChange,
  selectedCurveCount,
  onGenerateSurface,
  onOpenSubdiv,
  onOpenSolid,
  volumeOpen,
  onVolumeToggle,
  surfaceSelected,
  onOpenMesh,
  // onExport e onImport ficam no TopBar — mantidos como props por compatibilidade
  onExport,   // eslint-disable-line no-unused-vars
  onImport,   // eslint-disable-line no-unused-vars
}) {
  // Estado dos grupos colapsáveis; "draw2d" e "editor3d" abertos por padrão
  const [open, setOpen] = useState({
    draw2d:   true,
    solids:   true,
    surface:  false,
    editor3d: true,
  });

  const toggle = (id) => setOpen((prev) => ({ ...prev, [id]: !prev[id] }));

  const surfaceEnabled = selectedCurveCount >= 2;
  const subdivEnabled  = selectedCurveCount >= 1;
  const meshEnabled    = !!surfaceSelected;

  return (
    <aside className="tb-sidebar" aria-label="Ferramentas de modelagem">

      {/* ── Grupo: Desenhar 2D ───────────────────────────────── */}
      <div className="tb-group">
        <div
          className={`tb-group-header${open.draw2d ? " open" : ""}`}
          onClick={() => toggle("draw2d")}
          title="Ferramentas de desenho 2D no plano de trabalho"
        >
          <span className="tb-group-icon">✏</span>
          <span className="tb-group-label">Desenhar 2D</span>
          <span className="tb-group-chevron">▼</span>
        </div>

        {open.draw2d && (
          <div className="tb-items">
            {DRAW_TOOLS.map(({ id, icon, label, title }) => (
              <button
                key={id}
                className={`tb-btn${activeTool === id ? " active" : ""}`}
                title={title}
                onClick={() => onToolChange(id)}
              >
                <span className="tb-btn-icon">{icon}</span>
                <span className="tb-btn-text">{label}</span>
              </button>
            ))}
          </div>
        )}
      </div>

      {/* ── Grupo: Sólidos Primitivos ────────────────────────── */}
      <div className="tb-group">
        <div
          className={`tb-group-header${open.solids ? " open" : ""}`}
          onClick={() => toggle("solids")}
          title="Inserir sólidos geométricos primitivos na cena"
        >
          <span className="tb-group-icon">⬛</span>
          <span className="tb-group-label">Sólidos</span>
          <span className="tb-group-chevron">▼</span>
        </div>

        {open.solids && (
          <div className="tb-items">
            {/* Abre o SolidDialog para escolher cubo / cilindro / esfera */}
            <button
              className={`tb-btn${activeTool === "solid" ? " active-purple" : ""}`}
              title="Adicionar sólido primitivo (cubo, cilindro ou esfera) — clique para posicionar na cena"
              onClick={onOpenSolid}
            >
              <span className="tb-btn-icon">▣</span>
              <span className="tb-btn-text">Add Sólido</span>
            </button>
          </div>
        )}
      </div>

      {/* ── Grupo: Superfície NURBS ──────────────────────────── */}
      <div className="tb-group">
        <div
          className={`tb-group-header${open.surface ? " open" : ""}`}
          onClick={() => toggle("surface")}
          title="Gerar superfície NURBS e malha FEM a partir de curvas"
        >
          <span className="tb-group-icon">⬡</span>
          <span className="tb-group-label">Superfície NURBS</span>
          <span className="tb-group-chevron">▼</span>
        </div>

        {open.surface && (
          <div className="tb-items">
            {/* SF — Gerar Superfície (≥ 2 curvas selecionadas) */}
            <button
              className="tb-btn"
              title={
                surfaceEnabled
                  ? `Gerar superfície NURBS com ${selectedCurveCount} curvas selecionadas`
                  : "Selecione ao menos 2 curvas para gerar a superfície"
              }
              onClick={onGenerateSurface}
              disabled={!surfaceEnabled}
            >
              <span className="tb-btn-icon">⬡</span>
              <span className="tb-btn-text">Gerar Superfície</span>
            </button>

            {/* SBD — Subdivisão de curva (FEM) */}
            <button
              className="tb-btn"
              title={
                subdivEnabled
                  ? "Configurar subdivisão de curva para análise FEM"
                  : "Selecione ao menos 1 curva para configurar subdivisão"
              }
              onClick={onOpenSubdiv}
              disabled={!subdivEnabled}
            >
              <span className="tb-btn-icon">⊞</span>
              <span className="tb-btn-text">Subdivisão</span>
            </button>

            {/* MSH — Malha FEM de superfície */}
            <button
              className="tb-btn"
              title={
                meshEnabled
                  ? "Gerar malha de elementos finitos na superfície selecionada"
                  : "Selecione uma superfície para gerar malha FEM"
              }
              onClick={onOpenMesh}
              disabled={!meshEnabled}
            >
              <span className="tb-btn-icon">⊟</span>
              <span className="tb-btn-text">Malha FEM</span>
            </button>
          </div>
        )}
      </div>

      {/* ── Grupo: Editor 3D (OCCT) ──────────────────────────── */}
      <div className="tb-group">
        <div
          className={`tb-group-header${open.editor3d ? " open" : ""}`}
          onClick={() => toggle("editor3d")}
          title="Painel de edição volumétrica com kernel OpenCascade"
        >
          <span className="tb-group-icon">◈</span>
          <span className="tb-group-label">Editor 3D</span>
          <span className="tb-group-chevron">▼</span>
        </div>

        {open.editor3d && (
          <div className="tb-items">
            {/* 3D — Toggle do VolumeEditorUI */}
            <button
              className={`tb-btn${volumeOpen ? " active-green" : ""}`}
              title="Abrir / fechar painel de edição volumétrica (extrusão, revolução, booleanas)"
              onClick={onVolumeToggle}
            >
              <span className="tb-btn-icon">◈</span>
              <span className="tb-btn-text">
                {volumeOpen ? "Fechar Editor" : "Abrir Editor"}
              </span>
            </button>
          </div>
        )}
      </div>

    </aside>
  );
}
