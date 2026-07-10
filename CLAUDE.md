# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Overview

edIFC-UnB / 3DModeler.js is a web app for 3D geometric modeling, IFC editing, and mesh generation, built as a university course project. It has three parts:

- `frontend/` — React 19 + Vite 6 + Three.js viewport, with OpenCascade.js (B-Rep CAD) and a WebAssembly mesh kernel.
- `backend/` — FastAPI + IfcOpenShell REST API that creates, edits, tessellates, and exports IFC models.
- `mesh_server/` — optional external HTTP mesh server (compiled binary, **not** in this repo; obtain from the instructor). Default port 7070.

Docs are detailed and worth reading: [README.md](README.md), [backend/README.md](backend/README.md) (full REST API table), [frontend/README.md](frontend/README.md) (toolbar, canvas imperative API, WASM mesh algorithms).

## Commands

Everything runs on Windows/PowerShell. Fastest start from the repo root: `.\start.ps1` (or `start.bat`) creates/validates `backend/.venv`, installs deps, and launches both servers.

Manual:

```powershell
# Backend (http://localhost:8000, Swagger at /docs)
cd backend
.\.venv\Scripts\Activate.ps1        # first time: python -m venv .venv; pip install -r requirements.txt
uvicorn app.main:app --reload --host 127.0.0.1 --port 8000

# Frontend (http://localhost:5173)
cd frontend
npm install
npm run dev                          # set $env:VITE_IFC_API to point at a non-default backend
```

Tests / lint:

```powershell
cd backend; .\.venv\Scripts\python.exe -m pytest              # all
.\.venv\Scripts\python.exe -m pytest tests\test_smoke.py::<name>   # single test
cd frontend; npm run lint; npm run build
```

There is no frontend test suite — `npm run lint` + `npm run build` is the check.

## Backend architecture

Thin `api/` routers over stateful `services/`, with Pydantic contracts in `models/schemas.py`.

- **In-memory registry** ([services/ifc_service.py](backend/app/services/ifc_service.py)): the module-level singleton `registry` holds every open model as a `ModelEntry` (the live `ifcopenshell.file`, a per-model `RLock`, `dirty` flag, and `undo_stack`/`redo_stack`). Models live only for the process lifetime; persistence is `storage/{model_id}.ifc` (git-ignored). `model_id` is the key threaded through every route.
- **Route → model resolution**: routers depend on `get_entry` ([api/deps.py](backend/app/api/deps.py)), which turns a path `model_id` into a `ModelEntry` or raises 404. Register new routers in [main.py](backend/app/main.py).
- **Every mutation goes through the `mutate` context manager** ([services/_mutation.py](backend/app/services/_mutation.py)): `with mutate(entry) as f:` acquires the lock, snapshots for undo **before** mutating, and sets `dirty=True` on exit. Undo/redo ([services/history_service.py](backend/app/services/history_service.py)) works by serializing/restoring IFC snapshots. When adding an edit endpoint, mutate inside this block — do not touch `entry.file` directly.
- Geometry, spatial structure (Site/Building/Storey/levels), grids, tessellation, validation, and GLB export are each their own service.

## Frontend architecture

- `ThreeGrid.jsx` owns UI state; `ThreeCanvas.jsx` exposes an **imperative API via `forwardRef`/`useImperativeHandle`** (`setActiveTool`, `generateSurfaceFromSelection`, `meshSurface`, `getScene`, …) that the toolbar, volume editor, and IFC panel call into. This ref API is the main integration seam — check it before adding cross-component behavior.
- Three subsystems render into the **same Three.js scene**:
  - Sketching/surfaces/FEM mesh — `components/canvas/*`, `curves/NURBSBuilders.js`, and the WASM mesh kernel (`mesh/MeshModule.js` loads `public/mesh.js` + `mesh.wasm`; `mesh/useMesh.js` is the React hook).
  - Volumetric B-Rep editing (`3D` button) — `occt/*` on OpenCascade.js, exports STEP.
  - IFC editing (`IFC` button) — `components/IfcPanel.jsx` talks to the backend via `services/ifcApi.js`; `ifc/*` manages IFC meshes, datums, insertion snapping, selection, and transform gizmos in the scene.
- **WASM requires cross-origin isolation.** [vite.config.js](frontend/vite.config.js) injects `Cross-Origin-Opener-Policy: same-origin` and `Cross-Origin-Embedder-Policy: require-corp` on dev+preview; production hosting must send the same headers or `SharedArrayBuffer`/mesh/OCCT break.

## Conventions

- **Z-up, meters everywhere** — both the Three.js viewport (`camera.up = (0,0,1)`, initial plane `XY`) and the IFC backend. No axis conversion between them. `rotation_z` sent to the backend is in **radians**.
- Backend base URL is configurable via `VITE_IFC_API` (default `http://localhost:8000`); CORS allows any `localhost`/`127.0.0.1` port in dev.
- Comments and docs in this codebase are in Portuguese; match that when editing existing files.
- Do not commit generated artifacts: `node_modules`, `frontend/dist`, `backend/.venv`, `backend/storage`.
