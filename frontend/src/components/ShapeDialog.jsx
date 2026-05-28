/**
 * src/components/ShapeDialog.jsx
 *
 * Diálogo modal para configurar formas 2D paramétricas antes de posicioná-las.
 *
 * Formas suportadas:
 *   "circle" — pede diâmetro; gera círculo com N=64 segmentos
 *   "rect"   — pede largura (a) e altura (b); gera retângulo fechado
 *
 * Após a confirmação, o usuário clica no grid para posicionar o centro da forma.
 *
 * Props:
 *   open      {boolean}          — controla visibilidade
 *   shapeType {"circle"|"rect"}  — qual forma está sendo configurada
 *   onClose   {function}         — fecha sem criar
 *   onCreate  {function(params)} — chamado com { type, diameter } ou { type, a, b }
 */
import { useState, useEffect, useRef } from "react";

// ── Estilos (consistent com SolidDialog) ────────────────────────────────────

const S = {
  overlay: {
    position: "fixed",
    inset: 0,
    background: "rgba(0,0,0,0.55)",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    zIndex: 30,
  },
  dialog: {
    width: 300,
    background: "#161616",
    border: "1px solid #333",
    borderRadius: 8,
    padding: 16,
    boxShadow: "0 0 20px rgba(0,0,0,0.5)",
    color: "#ddd",
    fontFamily: "monospace",
  },
  title: {
    margin: 0,
    marginBottom: 14,
    fontSize: "1rem",
    color: "#8af",
  },
  fieldGroup: {
    marginBottom: 12,
  },
  label: {
    display: "block",
    marginBottom: 4,
    color: "#aaa",
    fontSize: "0.8rem",
  },
  inputRow: {
    display: "flex",
    alignItems: "center",
    gap: 6,
  },
  input: {
    flex: 1,
    padding: 8,
    borderRadius: 4,
    border: "1px solid #444",
    background: "#121212",
    color: "#eee",
    fontFamily: "monospace",
    fontSize: "0.9rem",
  },
  unit: {
    color: "#666",
    fontSize: "0.8rem",
    minWidth: 12,
  },
  hint: {
    marginTop: 10,
    marginBottom: 4,
    padding: "6px 8px",
    background: "#0f1f1f",
    borderRadius: 4,
    border: "1px solid #1a3a3a",
    color: "#5a8",
    fontSize: "0.72rem",
    lineHeight: 1.5,
  },
  actions: {
    display: "flex",
    gap: 8,
    marginTop: 14,
  },
  btn: {
    flex: 1,
    padding: "9px 12px",
    borderRadius: 4,
    border: "1px solid #444",
    background: "#1f1f2a",
    color: "#ddd",
    cursor: "pointer",
    fontFamily: "monospace",
    fontSize: "0.88rem",
  },
  btnPrimary: {
    borderColor: "#22c55e",
    background: "#16321d",
    color: "#a7f3d0",
  },
};

// ── Componente ───────────────────────────────────────────────────────────────

export default function ShapeDialog({ open, shapeType, onClose, onCreate }) {
  const [diameter, setDiameter] = useState("10");
  const [sideA,    setSideA]    = useState("10");
  const [sideB,    setSideB]    = useState("6");
  const dialogRef = useRef(null);

  // Reseta para defaults e foca o primeiro input ao abrir
  useEffect(() => {
    if (!open) return;
    if (shapeType === "circle") setDiameter("10");
    else { setSideA("10"); setSideB("6"); }
    requestAnimationFrame(() => {
      dialogRef.current?.querySelector("input")?.focus();
    });
  }, [open, shapeType]);

  if (!open) return null;

  const handleConfirm = () => {
    if (shapeType === "circle") {
      const d = parseFloat(diameter);
      if (!isFinite(d) || d <= 0) return;
      onCreate({ type: "circle", diameter: d });
    } else {
      const a = parseFloat(sideA);
      const b = parseFloat(sideB);
      if (!isFinite(a) || a <= 0 || !isFinite(b) || b <= 0) return;
      onCreate({ type: "rect", a, b });
    }
  };

  const handleKeyDown = (e) => {
    if (e.key === "Escape") { e.preventDefault(); onClose(); }
    if (e.key === "Enter")  { e.preventDefault(); handleConfirm(); }
  };

  return (
    <div
      style={S.overlay}
      onMouseDown={(e) => e.target === e.currentTarget && onClose()}
    >
      <div
        ref={dialogRef}
        tabIndex={-1}
        style={S.dialog}
        onMouseDown={(e) => e.stopPropagation()}
        onKeyDown={handleKeyDown}
      >
        <h2 style={S.title}>
          {shapeType === "circle" ? "⊙  Círculo" : "▭  Retângulo"}
        </h2>

        {shapeType === "circle" ? (
          <div style={S.fieldGroup}>
            <label style={S.label}>Diâmetro</label>
            <div style={S.inputRow}>
              <input
                type="number"
                inputMode="decimal"
                min="0.01"
                step="0.5"
                value={diameter}
                onChange={(e) => setDiameter(e.target.value)}
                style={S.input}
              />
              <span style={S.unit}>u</span>
            </div>
          </div>
        ) : (
          <>
            <div style={S.fieldGroup}>
              <label style={S.label}>Largura (a)</label>
              <div style={S.inputRow}>
                <input
                  type="number"
                  inputMode="decimal"
                  min="0.01"
                  step="0.5"
                  value={sideA}
                  onChange={(e) => setSideA(e.target.value)}
                  style={S.input}
                />
                <span style={S.unit}>u</span>
              </div>
            </div>
            <div style={S.fieldGroup}>
              <label style={S.label}>Altura (b)</label>
              <div style={S.inputRow}>
                <input
                  type="number"
                  inputMode="decimal"
                  min="0.01"
                  step="0.5"
                  value={sideB}
                  onChange={(e) => setSideB(e.target.value)}
                  style={S.input}
                />
                <span style={S.unit}>u</span>
              </div>
            </div>
          </>
        )}

        <div style={S.hint}>
          ↵ Confirme e clique no grid para posicionar o centro.
          <br />
          Esc = cancelar  |  Enter = confirmar
        </div>

        <div style={S.actions}>
          <button type="button" style={S.btn} onClick={onClose}>
            Cancelar
          </button>
          <button
            type="button"
            style={{ ...S.btn, ...S.btnPrimary }}
            onClick={handleConfirm}
          >
            Posicionar →
          </button>
        </div>
      </div>
    </div>
  );
}
