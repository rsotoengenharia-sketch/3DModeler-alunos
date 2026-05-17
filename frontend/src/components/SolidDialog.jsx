/**
 * src/components/SolidDialog.jsx
 *
 * Diálogo modal para escolher o tipo de sólido primitivo e definir suas dimensões.
 * Após a confirmação, o usuário posiciona o sólido com um clique no plano de trabalho.
 */
import { useState, useEffect, useRef } from "react";

const TYPES = [
  { id: "cube", label: "Cubo" },
  { id: "cylinder", label: "Cilindro" },
  { id: "sphere", label: "Esfera" },
];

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
    width: 320,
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
    marginBottom: 12,
    fontSize: "1rem",
    color: "#8af",
  },
  row: {
    display: "flex",
    gap: 8,
    flexWrap: "wrap",
    marginBottom: 12,
  },
  radio: {
    flex: 1,
    minWidth: 84,
    padding: 8,
    borderRadius: 4,
    border: "1px solid #444",
    background: "#1e1e1e",
    color: "#ddd",
    cursor: "pointer",
    textAlign: "center",
  },
  radioActive: {
    borderColor: "#4a7abf",
    background: "#12203a",
    color: "#8af",
  },
  label: {
    display: "block",
    marginBottom: 4,
    color: "#aaa",
    fontSize: "0.8rem",
  },
  input: {
    width: "100%",
    padding: 8,
    borderRadius: 4,
    border: "1px solid #444",
    background: "#121212",
    color: "#eee",
    fontFamily: "monospace",
    fontSize: "0.9rem",
  },
  actions: {
    display: "flex",
    gap: 8,
    marginTop: 16,
  },
  btn: {
    flex: 1,
    padding: "10px 12px",
    borderRadius: 4,
    border: "1px solid #444",
    background: "#1f1f2a",
    color: "#ddd",
    cursor: "pointer",
    fontFamily: "monospace",
    fontSize: "0.9rem",
  },
  btnPrimary: {
    borderColor: "#22c55e",
    background: "#16321d",
    color: "#a7f3d0",
  },
};

const DEFAULT_PARAMS = {
  cube: { size: 2 },
  cylinder: { radius: 1, height: 2 },
  sphere: { radius: 1 },
};

export default function SolidDialog({ open, onClose, onCreate }) {
  const dialogRef = useRef(null);
  const [type, setType] = useState("cube");
  const [params, setParams] = useState(DEFAULT_PARAMS.cube);

  useEffect(() => {
    if (!open) return;
    setType("cube");
    setParams(DEFAULT_PARAMS.cube);
    requestAnimationFrame(() => {
      dialogRef.current?.querySelector('input')?.focus();
    });
  }, [open]);

  if (!open) return null;

  const handleParamChange = (key, value) => {
    if (value === "" || value === null) {
      setParams((prev) => ({ ...prev, [key]: "" }));
      return;
    }
    const numeric = Number(value);
    setParams((prev) => ({ ...prev, [key]: Number.isFinite(numeric) ? numeric : prev[key] }));
  };

  const handleKeyDown = (e) => {
    if (e.key === "Escape") {
      e.preventDefault();
      onClose();
      return;
    }

    if (e.key === "Enter") {
      e.preventDefault();
      handleCreate();
      return;
    }

    if (dialogRef.current && e.target === dialogRef.current) {
      if (e.key === "1") {
        handleTypeSelect("cube");
      }
      if (e.key === "2") {
        handleTypeSelect("cylinder");
      }
      if (e.key === "3") {
        handleTypeSelect("sphere");
      }
    }
  };

  const handleTypeSelect = (nextType) => {
    setType(nextType);
    setParams(DEFAULT_PARAMS[nextType]);
  };

  const handleCreate = () => {
    const validSize = params.size > 0 || params.radius > 0;
    if (!validSize) return;
    onCreate({ type, params });
  };

  return (
    <div style={S.overlay} onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div
        ref={dialogRef}
        tabIndex={-1}
        style={S.dialog}
        onMouseDown={(e) => e.stopPropagation()}
        onKeyDown={handleKeyDown}
      >
        <h2 style={S.title}>Novo sólido</h2>

        <div style={S.row}>
          {TYPES.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => handleTypeSelect(item.id)}
              style={{
                ...S.radio,
                ...(type === item.id ? S.radioActive : {}),
              }}
            >
              {item.label}
            </button>
          ))}
        </div>
        <div style={{ marginBottom: 12, color: "#777", fontSize: "0.8rem" }}>
          Use teclado numérico para editar valores.
          Enter = confirmar; Esc = cancelar; 1/2/3 = Cubo/Cilindro/Esfera.
        </div>

        {type === "cube" && (
          <div style={{ marginBottom: 12 }}>
            <label style={S.label}>Lado</label>
            <input
              type="number"
              inputMode="decimal"
              pattern="[0-9]*"
              min="0.01"
              step="0.1"
              value={params.size}
              onChange={(e) => handleParamChange("size", e.target.value)}
              style={S.input}
              autoFocus
            />
          </div>
        )}

        {type === "cylinder" && (
          <>
            <div style={{ marginBottom: 12 }}>
              <label style={S.label}>Raio</label>
              <input
                type="number"
                inputMode="decimal"
                pattern="[0-9]*"
                min="0.01"
                step="0.1"
                value={params.radius}
                onChange={(e) => handleParamChange("radius", e.target.value)}
                style={S.input}
              />
            </div>
            <div style={{ marginBottom: 12 }}>
              <label style={S.label}>Altura</label>
              <input
                type="number"
                inputMode="decimal"
                pattern="[0-9]*"
                min="0.01"
                step="0.1"
                value={params.height}
                onChange={(e) => handleParamChange("height", e.target.value)}
                style={S.input}
              />
            </div>
          </>
        )}

        {type === "sphere" && (
          <div style={{ marginBottom: 12 }}>
            <label style={S.label}>Raio</label>
            <input
              type="number"
              inputMode="decimal"
              pattern="[0-9]*"
              min="0.01"
              step="0.1"
              value={params.radius}
              onChange={(e) => handleParamChange("radius", e.target.value)}
              style={S.input}
            />
          </div>
        )}

        <div style={S.actions}>
          <button type="button" onClick={onClose} style={S.btn}>
            Cancelar
          </button>
          <button
            type="button"
            onClick={handleCreate}
            style={{ ...S.btn, ...S.btnPrimary }}
          >
            Posicionar
          </button>
        </div>
      </div>
    </div>
  );
}
