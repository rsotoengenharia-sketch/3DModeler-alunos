"""Geometria 3D: criação paramétrica e edição de placement/dimensões.

Coordenadas no corpo das requisições são IFC (Z-up, metros).
"""
from fastapi import APIRouter, Depends, HTTPException

from app.api.deps import get_entry
from app.models.schemas import (
    CreateBeamRequest,
    CreateColumnRequest,
    CreateDoorRequest,
    CreateFloorRequest,
    CreateOpeningRequest,
    CreatePartitionRequest,
    CreateWindowRequest,
    CreateSlabRequest,
    CreateWallGeomRequest,
    EditDimensionsRequest,
    EditPlacementRequest,
)
from app.services import geometry_service as geo
from app.services.ifc_service import ModelEntry

router = APIRouter(prefix="/ifc/models/{model_id}/geometry", tags=["geometry"])


@router.post("/wall")
def create_wall(req: CreateWallGeomRequest, entry: ModelEntry = Depends(get_entry)):
    try:
        wall = geo.create_wall(
            entry,
            name=req.name,
            length=req.length,
            height=req.height,
            thickness=req.thickness,
            position=tuple(req.position),
            rotation_z=req.rotation_z,
            storey_guid=req.storey_guid,
        )
    except RuntimeError as e:
        raise HTTPException(400, f"falha ao criar parede: {e}")
    return {"ok": True, "guid": wall.GlobalId, "id": wall.id()}


@router.post("/partition")
def create_partition(
    req: CreatePartitionRequest, entry: ModelEntry = Depends(get_entry)
):
    try:
        wall = geo.create_partition(
            entry,
            name=req.name,
            length=req.length,
            height=req.height,
            thickness=req.thickness,
            position=tuple(req.position),
            rotation_z=req.rotation_z,
            storey_guid=req.storey_guid,
        )
    except RuntimeError as e:
        raise HTTPException(400, f"falha ao criar vedação: {e}")
    return {"ok": True, "guid": wall.GlobalId, "id": wall.id()}


@router.post("/opening")
def create_opening(req: CreateOpeningRequest, entry: ModelEntry = Depends(get_entry)):
    try:
        opening = geo.create_opening(
            entry,
            host_guid=req.host_guid,
            width=req.width,
            height=req.height,
            sill=req.sill,
            offset=req.offset,
            folga=req.folga,
            name=req.name,
            point=req.point,
        )
    except RuntimeError as e:
        raise HTTPException(404, f"parede hospedeira não encontrada: {e}")
    except ValueError as e:
        raise HTTPException(400, f"falha ao criar abertura: {e}")
    # affected_guids: só a parede furada precisa retessellar (a abertura não é
    # renderizada).
    return {
        "ok": True,
        "opening_guid": opening.GlobalId,
        "host_guid": req.host_guid,
        "affected_guids": [req.host_guid],
    }


@router.post("/door")
def create_door(req: CreateDoorRequest, entry: ModelEntry = Depends(get_entry)):
    try:
        door, opening = geo.create_door(
            entry,
            host_guid=req.host_guid,
            width=req.width,
            height=req.height,
            sill=req.sill,
            offset=req.offset,
            folga=req.folga,
            panel_thickness=req.panel_thickness,
            name=req.name,
            storey_guid=req.storey_guid,
            point=req.point,
        )
    except RuntimeError as e:
        raise HTTPException(404, f"parede hospedeira não encontrada: {e}")
    except ValueError as e:
        raise HTTPException(400, f"falha ao criar porta: {e}")
    return {
        "ok": True,
        "guid": door.GlobalId,
        "id": door.id(),
        "opening_guid": opening.GlobalId,
        "host_guid": req.host_guid,
        "affected_guids": [req.host_guid, door.GlobalId],
    }


@router.post("/window")
def create_window(req: CreateWindowRequest, entry: ModelEntry = Depends(get_entry)):
    try:
        window, opening = geo.create_window(
            entry,
            host_guid=req.host_guid,
            width=req.width,
            height=req.height,
            sill=req.sill,
            offset=req.offset,
            folga=req.folga,
            panel_thickness=req.panel_thickness,
            name=req.name,
            storey_guid=req.storey_guid,
            point=req.point,
        )
    except RuntimeError as e:
        raise HTTPException(404, f"parede hospedeira não encontrada: {e}")
    except ValueError as e:
        raise HTTPException(400, f"falha ao criar janela: {e}")
    return {
        "ok": True,
        "guid": window.GlobalId,
        "id": window.id(),
        "opening_guid": opening.GlobalId,
        "host_guid": req.host_guid,
        "affected_guids": [req.host_guid, window.GlobalId],
    }


@router.post("/slab")
def create_slab(req: CreateSlabRequest, entry: ModelEntry = Depends(get_entry)):
    try:
        slab = geo.create_slab(
            entry,
            name=req.name,
            length=req.length,
            width=req.width,
            thickness=req.thickness,
            polyline=req.polyline,
            position=tuple(req.position),
            rotation_z=req.rotation_z,
            storey_guid=req.storey_guid,
        )
    except (RuntimeError, ValueError) as e:
        raise HTTPException(400, f"falha ao criar laje: {e}")
    return {"ok": True, "guid": slab.GlobalId, "id": slab.id()}


@router.post("/floor")
def create_floor(req: CreateFloorRequest, entry: ModelEntry = Depends(get_entry)):
    try:
        slab = geo.create_floor(
            entry,
            name=req.name,
            length=req.length,
            width=req.width,
            thickness=req.thickness,
            polyline=req.polyline,
            position=tuple(req.position),
            rotation_z=req.rotation_z,
            storey_guid=req.storey_guid,
        )
    except (RuntimeError, ValueError) as e:
        raise HTTPException(400, f"falha ao criar piso: {e}")
    return {"ok": True, "guid": slab.GlobalId, "id": slab.id()}


@router.post("/column")
def create_column(req: CreateColumnRequest, entry: ModelEntry = Depends(get_entry)):
    try:
        column = geo.create_column(
            entry,
            name=req.name,
            width=req.width,
            depth=req.depth,
            height=req.height,
            position=tuple(req.position),
            rotation_z=req.rotation_z,
            storey_guid=req.storey_guid,
        )
    except RuntimeError as e:
        raise HTTPException(400, f"falha ao criar coluna: {e}")
    return {"ok": True, "guid": column.GlobalId, "id": column.id()}


@router.post("/beam")
def create_beam(req: CreateBeamRequest, entry: ModelEntry = Depends(get_entry)):
    try:
        beam = geo.create_beam(
            entry,
            name=req.name,
            width=req.width,
            depth=req.depth,
            length=req.length,
            position=tuple(req.position),
            rotation_z=req.rotation_z,
            storey_guid=req.storey_guid,
        )
    except RuntimeError as e:
        raise HTTPException(400, f"falha ao criar viga: {e}")
    return {"ok": True, "guid": beam.GlobalId, "id": beam.id()}


@router.post("/placement")
def edit_placement(req: EditPlacementRequest, entry: ModelEntry = Depends(get_entry)):
    try:
        if (
            req.translate is not None
            or req.rotate_z is not None
            or req.rotation_matrix is not None
        ):
            geo.transform_product(
                entry,
                req.guid,
                translate=req.translate,
                rotate_z=req.rotate_z,
                rotation_matrix=req.rotation_matrix,
                rotation_center=req.rotation_center,
            )
        elif req.matrix is not None:
            geo.edit_placement(entry, req.guid, req.matrix)
        elif req.position is not None:
            matrix = geo.matrix_from(
                tuple(req.position), req.rotation_z or 0.0
            ).flatten().tolist()
            geo.edit_placement(entry, req.guid, matrix)
        else:
            raise HTTPException(
                400, "informe 'matrix', 'position', 'translate' ou 'rotate_z'"
            )
    except RuntimeError as e:
        raise HTTPException(404, f"guid não encontrado: {e}")
    return {"ok": True, "guid": req.guid}


@router.post("/dimensions")
def edit_dimensions(req: EditDimensionsRequest, entry: ModelEntry = Depends(get_entry)):
    try:
        geo.edit_wall_dimensions(
            entry, req.guid, req.length, req.height, req.thickness
        )
    except RuntimeError as e:
        raise HTTPException(404, f"guid não encontrado: {e}")
    return {"ok": True, "guid": req.guid}
