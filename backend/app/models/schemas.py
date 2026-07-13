from typing import Any

from pydantic import BaseModel, Field


class CreateModelRequest(BaseModel):
    name: str = Field(default="untitled")


class ModelInfo(BaseModel):
    model_id: str
    name: str
    dirty: bool = False


class EditAttributesRequest(BaseModel):
    guid: str
    attributes: dict[str, Any]


class EditPsetRequest(BaseModel):
    guid: str
    pset_name: str
    properties: dict[str, Any]


class CreateWallRequest(BaseModel):
    name: str | None = None
    length: float = 5.0
    height: float = 3.0
    thickness: float = 0.2
    # ponto inicial (m)
    x: float = 0.0
    y: float = 0.0
    z: float = 0.0


class DeleteEntityRequest(BaseModel):
    guid: str


# ----- geometria 3D (coordenadas IFC: Z-up, metros) -----


class CreateWallGeomRequest(BaseModel):
    name: str | None = None
    length: float = Field(default=5.0, gt=0)
    height: float = Field(default=3.0, gt=0)
    thickness: float = Field(default=0.2, gt=0)
    position: list[float] = Field(default=[0.0, 0.0, 0.0], min_length=3, max_length=3)
    rotation_z: float = 0.0  # radianos, em torno de Z
    storey_guid: str | None = None


class CreatePartitionRequest(BaseModel):
    # Vedação: mesmo IfcWall, mas PredefinedType=PARTITIONING (não estrutural).
    name: str | None = None
    length: float = Field(default=5.0, gt=0)
    height: float = Field(default=3.0, gt=0)
    thickness: float = Field(default=0.15, gt=0)  # vedação mais fina que a parede
    position: list[float] = Field(default=[0.0, 0.0, 0.0], min_length=3, max_length=3)
    rotation_z: float = 0.0  # radianos, em torno de Z
    storey_guid: str | None = None


class CreateOpeningRequest(BaseModel):
    # Vão real: IfcOpeningElement que atravessa a parede hospedeira e a fura.
    name: str | None = None
    host_guid: str  # parede a furar
    width: float = Field(default=0.9, gt=0)
    height: float = Field(default=2.1, gt=0)
    sill: float = Field(default=0.0, ge=0)  # base do vão no frame local (m)
    offset: float | None = None  # centro ao longo do comprimento; None = meio
    # ponto do mundo (m) do raycast; se dado, o backend projeta no eixo da parede
    # e ignora `offset`.
    point: list[float] | None = Field(default=None, min_length=3, max_length=3)
    folga: float = Field(default=0.04, gt=0)  # sobra p/ atravessar as duas faces


class CreateDoorRequest(BaseModel):
    # Porta: IfcDoor que fura a parede hospedeira e preenche o vão (add_filling).
    name: str | None = None
    host_guid: str  # parede a furar
    width: float = Field(default=0.9, gt=0)
    height: float = Field(default=2.1, gt=0)
    sill: float = Field(default=0.0, ge=0)  # peitoril; 0 = base da parede
    offset: float | None = None  # centro ao longo do comprimento; None = meio
    point: list[float] | None = Field(default=None, min_length=3, max_length=3)
    folga: float = Field(default=0.04, gt=0)
    panel_thickness: float = Field(default=0.05, gt=0)  # espessura do painel
    storey_guid: str | None = None


class CreateWindowRequest(BaseModel):
    # Janela: IfcWindow que fura a parede hospedeira e preenche o vão.
    name: str | None = None
    host_guid: str  # parede a furar
    width: float = Field(default=1.2, gt=0)
    height: float = Field(default=1.2, gt=0)
    sill: float = Field(default=1.0, ge=0)  # peitoril padrão da janela (m)
    offset: float | None = None  # centro ao longo do comprimento; None = meio
    point: list[float] | None = Field(default=None, min_length=3, max_length=3)
    folga: float = Field(default=0.04, gt=0)
    panel_thickness: float = Field(default=0.05, gt=0)
    storey_guid: str | None = None


class EditPlacementRequest(BaseModel):
    guid: str
    # absoluto: matrix[16] OU position(+rotation_z). relativo (gizmo): translate
    # e/ou rotate_z (delta em radianos). Tudo em metros / radianos.
    matrix: list[float] | None = Field(default=None, min_length=16, max_length=16)
    position: list[float] | None = Field(default=None, min_length=3, max_length=3)
    rotation_z: float | None = None
    translate: list[float] | None = Field(default=None, min_length=3, max_length=3)
    rotate_z: float | None = None
    rotation_matrix: list[float] | None = Field(default=None, min_length=9, max_length=9)
    rotation_center: list[float] | None = Field(default=None, min_length=3, max_length=3)


class EditDimensionsRequest(BaseModel):
    guid: str
    length: float = Field(gt=0)
    height: float = Field(gt=0)
    thickness: float = Field(gt=0)


class CreateSlabRequest(BaseModel):
    name: str | None = None
    length: float = Field(default=4.0, gt=0)
    width: float = Field(default=3.0, gt=0)
    thickness: float = Field(default=0.25, gt=0)
    polyline: list[list[float]] | None = Field(default=None, min_length=3)
    position: list[float] = Field(default=[0.0, 0.0, 0.0], min_length=3, max_length=3)
    rotation_z: float = 0.0
    storey_guid: str | None = None


class CreateFloorRequest(BaseModel):
    # Piso: mesmo IfcSlab, mas PredefinedType=FLOOR (distinto da laje generica).
    name: str | None = None
    length: float = Field(default=4.0, gt=0)
    width: float = Field(default=3.0, gt=0)
    thickness: float = Field(default=0.25, gt=0)
    polyline: list[list[float]] | None = Field(default=None, min_length=3)
    position: list[float] = Field(default=[0.0, 0.0, 0.0], min_length=3, max_length=3)
    rotation_z: float = 0.0
    storey_guid: str | None = None


class CreateColumnRequest(BaseModel):
    name: str | None = None
    width: float = Field(default=0.4, gt=0)
    depth: float = Field(default=0.4, gt=0)
    height: float = Field(default=3.0, gt=0)
    position: list[float] = Field(default=[0.0, 0.0, 0.0], min_length=3, max_length=3)
    rotation_z: float = 0.0
    storey_guid: str | None = None


class CreateBeamRequest(BaseModel):
    name: str | None = None
    width: float = Field(default=0.2, gt=0)
    depth: float = Field(default=0.3, gt=0)
    length: float = Field(default=5.0, gt=0)
    position: list[float] = Field(default=[0.0, 0.0, 0.0], min_length=3, max_length=3)
    rotation_z: float = 0.0
    storey_guid: str | None = None


# ----- estrutura espacial -----


class StoreySpec(BaseModel):
    name: str = "Level"
    elevation: float = 0.0


class SpatialBootstrapRequest(BaseModel):
    site_name: str = "Site"
    building_name: str = "Building"
    storeys: list[StoreySpec] | None = None


class AssignContainerRequest(BaseModel):
    guid: str
    container_guid: str


# ----- níveis (IfcBuildingStorey como datum) -----


class LevelRequest(BaseModel):
    name: str = "Level"
    elevation: float = 0.0  # cota Z em metros


class LevelPatch(BaseModel):
    name: str | None = None
    elevation: float | None = None


# ----- grids (IfcGrid + IfcGridAxis) -----


class GridAxisU(BaseModel):
    tag: str
    x: float  # posição do eixo U ao longo de X (m)


class GridAxisV(BaseModel):
    tag: str
    y: float  # posição do eixo V ao longo de Y (m)


class GridRequest(BaseModel):
    name: str | None = None
    u: list[GridAxisU] = Field(default_factory=list)
    v: list[GridAxisV] = Field(default_factory=list)
    extent: float | None = None  # meia-largura das linhas (m); auto se None
