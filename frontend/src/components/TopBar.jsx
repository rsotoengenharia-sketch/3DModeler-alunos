/**
 * src/components/TopBar.jsx
 *
 * Barra superior horizontal do modelador 3D.
 * Contém ações globais e controles de visualização.
 *
 * Layout:
 *   [Logo] | [Importar] [Exportar] | Visualização: [Sombreado] [Estilizado] | Grid: [Grid] [Plano]
 *
 * Props:
 *   onExport                   {function} — exporta modelo JSON
 *   onImport                   {function} — importa modelo JSON
 *   gridVisible                {boolean}  — visibilidade do GridHelper
 *   onGridToggle               {function} — alterna grid
 *   workPlaneControls          {boolean}  — controles do plano de trabalho ativos
 *   onWorkPlaneControlsToggle  {function} — alterna controles do plano
 */

import "./Toolbar.css";

export default function TopBar({
  onExport,
  onImport,
  onSnapshot,
  gridVisible,
  onGridToggle,
  workPlaneControls,
  onWorkPlaneControlsToggle,
}) {
  return (
    <header className="topbar" aria-label="Barra de ações globais">

      {/* Logo / nome da aplicação */}
      <div className="topbar-logo">
        <span className="topbar-logo-icon">◈</span>
        <span className="topbar-logo-title">3D Modeler</span>
        <span className="topbar-logo-badge">Grupo 2</span>
      </div>

      <div className="topbar-sep" />

      {/* Ações de arquivo */}
      <div className="topbar-group">
        <button
          className="topbar-btn"
          title="Importar modelo (curvas, superfícies, malhas) de arquivo JSON"
          onClick={onImport}
        >
          <span className="topbar-btn-icon">⬆</span>
          <span className="topbar-btn-text">Importar</span>
        </button>

        <button
          className="topbar-btn"
          title="Exportar modelo (curvas, superfícies, malhas) para arquivo JSON"
          onClick={onExport}
        >
          <span className="topbar-btn-icon">⬇</span>
          <span className="topbar-btn-text">Exportar</span>
        </button>
      </div>

      <div className="topbar-sep" />

      {/* Modos de visualização — SM (Sombreado) / STG (Estilizado)
          TODO: conectar ao ThreeCanvas quando o modo de renderização for implementado.
          Por enquanto "Sombreado" é o modo padrão e "Estilizado" está desabilitado. */}
      <span className="topbar-section-label">Visualização</span>
      <div className="topbar-group">
        <button
          className="topbar-btn active"
          title="Modo Sombreado (SM) — renderização padrão com materiais"
        >
          <span className="topbar-btn-icon">●</span>
          <span className="topbar-btn-text">Sombreado</span>
        </button>

        <button
          className="topbar-btn"
          title="Modo Estilizado (STG) — renderização com contornos (em breve)"
          disabled
        >
          <span className="topbar-btn-icon">◌</span>
          <span className="topbar-btn-text">Estilizado</span>
        </button>
      </div>

      <div className="topbar-sep" />

      {/* Configurações de Grid — TNP */}
      <span className="topbar-section-label">Grid</span>
      <div className="topbar-group">
        <button
          className={`topbar-btn${gridVisible ? " active-green" : ""}`}
          title={gridVisible ? "Ocultar grid de referência" : "Mostrar grid de referência"}
          onClick={onGridToggle}
        >
          {/* ⊞ = grid visível, ⊟ = grid oculto */}
          <span className="topbar-btn-icon">{gridVisible ? "⊞" : "⊟"}</span>
          <span className="topbar-btn-text">Grid</span>
        </button>

        <button
          className={`topbar-btn${workPlaneControls ? " active" : ""}`}
          title={
            workPlaneControls
              ? "Desativar controles visuais do plano de trabalho"
              : "Ativar controles visuais do plano de trabalho"
          }
          onClick={onWorkPlaneControlsToggle}
        >
          <span className="topbar-btn-icon">⊡</span>
          <span className="topbar-btn-text">Plano</span>
        </button>
      </div>

      <div className="topbar-sep" />

      {/* Captura de tela */}
      <div className="topbar-group">
        <button
          className="topbar-btn"
          title="Capturar frame atual da viewport como PNG (snapshot_YYYYMMDD_HHMMSS.png)"
          onClick={onSnapshot}
        >
          <span className="topbar-btn-icon">⊙</span>
          <span className="topbar-btn-text">Snapshot</span>
        </button>
      </div>

      {/* Espaçador — empurra itens futuros para a direita */}
      <div className="topbar-spacer" />

    </header>
  );
}
