"""Criação e edição de geometria paramétrica IFC (Fase 1+2).

Toda manipulação de forma e posição passa por `ifcopenshell.api` para preservar
inverses e manter o arquivo válido. Coordenadas são sempre IFC (Z-up, metros).

Toda função que muta o modelo usa `with mutate(entry) as f:` (lock + snapshot de
undo + dirty). Para adicionar uma geometria nova, copie `create_column` e ajuste
a representação — ver estrutura_pedagogica_backend.md.
"""
from __future__ import annotations

import math

import numpy as np
import ifcopenshell
import ifcopenshell.api
import ifcopenshell.util.placement
import ifcopenshell.util.representation
import ifcopenshell.util.unit

from app.services._mutation import mutate
from app.services.ifc_service import ModelEntry


def get_body_context(f: ifcopenshell.file):
    """Get-or-create o contexto geométrico Model/Body/MODEL_VIEW.

    Modelos carregados de disco já costumam ter um; modelos criados em branco
    (`create_blank`) não. Esta função cobre os dois casos.
    """
    body = ifcopenshell.util.representation.get_context(
        f, "Model", "Body", "MODEL_VIEW"
    )
    if body is not None:
        return body
    parent = ifcopenshell.util.representation.get_context(f, "Model")
    if parent is None:
        parent = ifcopenshell.api.run(
            "context.add_context", f, context_type="Model"
        )
    return ifcopenshell.api.run(
        "context.add_context",
        f,
        context_type="Model",
        context_identifier="Body",
        target_view="MODEL_VIEW",
        parent=parent,
    )


def matrix_from(position=(0.0, 0.0, 0.0), rotation_z: float = 0.0) -> np.ndarray:
    """Monta uma matriz 4x4 (rotação em torno de Z + translação), em radianos."""
    c, s = math.cos(rotation_z), math.sin(rotation_z)
    m = np.eye(4)
    m[0, 0], m[0, 1] = c, -s
    m[1, 0], m[1, 1] = s, c
    m[0, 3], m[1, 3], m[2, 3] = position
    return m


def _assign_storey(f, product, storey_guid: str | None):
    if not storey_guid:
        return
    storey = f.by_guid(storey_guid)
    ifcopenshell.api.run(
        "spatial.assign_container",
        f,
        products=[product],
        relating_structure=storey,
    )


def place_product(f, product, matrix, storey_guid: str | None = None) -> None:
    """Aplica o placement (matriz 4x4, metros) e associa ao storey, se houver.

    Centraliza os dois últimos passos comuns a toda geometria criada.
    """
    ifcopenshell.api.run(
        "geometry.edit_object_placement", f, product=product, matrix=matrix
    )
    _assign_storey(f, product, storey_guid)


def rect_profile(f, width: float, depth: float):
    """IfcRectangleProfileDef nas unidades do arquivo (converte metros→unidade)."""
    scale = ifcopenshell.util.unit.calculate_unit_scale(f)  # file unit -> m
    return f.create_entity(
        "IfcRectangleProfileDef",
        ProfileType="AREA",
        XDim=width / scale,
        YDim=depth / scale,
    )


def create_wall(
    entry: ModelEntry,
    name: str | None,
    length: float,
    height: float,
    thickness: float,
    position=(0.0, 0.0, 0.0),
    rotation_z: float = 0.0,
    storey_guid: str | None = None,
) -> ifcopenshell.entity_instance:
    """Cria um IfcWall com representação extrudada e placement."""
    with mutate(entry) as f:
        body = get_body_context(f)
        wall = ifcopenshell.api.run(
            "root.create_entity", f, ifc_class="IfcWall", name=name
        )
        rep = ifcopenshell.api.run(
            "geometry.add_wall_representation",
            f,
            context=body,
            length=length,
            height=height,
            thickness=thickness,
        )
        ifcopenshell.api.run(
            "geometry.assign_representation", f, product=wall, representation=rep
        )
        place_product(f, wall, matrix_from(position, rotation_z), storey_guid)
    return wall


def create_partition(
    entry: ModelEntry,
    name: str | None,
    length: float,
    height: float,
    thickness: float,
    position=(0.0, 0.0, 0.0),
    rotation_z: float = 0.0,
    storey_guid: str | None = None,
) -> ifcopenshell.entity_instance:
    """Cria um IfcWall de VEDAÇÃO (PredefinedType=PARTITIONING) — não estrutural.

    Espelha `create_wall`: mesma representação extrudada e placement, distinta
    apenas pelo PredefinedType, que a separa da parede estrutural.
    """
    with mutate(entry) as f:
        body = get_body_context(f)
        wall = ifcopenshell.api.run(
            "root.create_entity",
            f,
            ifc_class="IfcWall",
            name=name,
            predefined_type="PARTITIONING",
        )
        rep = ifcopenshell.api.run(
            "geometry.add_wall_representation",
            f,
            context=body,
            length=length,
            height=height,
            thickness=thickness,
        )
        ifcopenshell.api.run(
            "geometry.assign_representation", f, product=wall, representation=rep
        )
        place_product(f, wall, matrix_from(position, rotation_z), storey_guid)
    return wall


def _wall_extents(f, wall) -> tuple[float, float, float]:
    """Lê (comprimento, espessura, base_z) da parede, em metros.

    Vale para paredes deste app, sempre geradas por `add_wall_representation`:
    um `IfcExtrudedAreaSolid` com perfil `IfcArbitraryClosedProfileDef` cujos
    pontos são (0,0),(0,t),(L,t),(L,0). O comprimento é a extensão em X do
    perfil, a espessura a extensão em Y e a base_z a cota Z da extrusão.
    """
    scale = ifcopenshell.util.unit.calculate_unit_scale(f)  # file unit -> m
    rep = ifcopenshell.util.representation.get_representation(
        wall, "Model", "Body", "MODEL_VIEW"
    )
    if rep is None or not rep.Items:
        raise ValueError("parede sem representação Body")
    solid = rep.Items[0]
    if not solid.is_a("IfcExtrudedAreaSolid"):
        raise ValueError(
            f"representação inesperada da parede: {solid.is_a()} "
            "(esperado IfcExtrudedAreaSolid)"
        )
    profile = solid.SweptArea
    if not profile.is_a("IfcArbitraryClosedProfileDef"):
        raise ValueError(
            f"perfil inesperado da parede: {profile.is_a()} "
            "(esperado IfcArbitraryClosedProfileDef)"
        )
    coords = profile.OuterCurve.Points.CoordList
    xs = [c[0] for c in coords]
    ys = [c[1] for c in coords]
    length = (max(xs) - min(xs)) * scale
    thickness = (max(ys) - min(ys)) * scale
    base_z = solid.Position.Location.Coordinates[2] * scale
    return length, thickness, base_z


def _wall_local_placement(f, wall, dx: float, dy: float, dz: float) -> np.ndarray:
    """Matriz mundo = placement da parede @ translação local (dx,dy,dz) em metros.

    Alinha os eixos locais da parede (X=comprimento, Y=espessura, Z=altura) e
    desloca no frame dela, para posicionar vãos e esquadrias acompanhando a
    rotação/posição da parede hospedeira.
    """
    scale = ifcopenshell.util.unit.calculate_unit_scale(f)  # file unit -> m
    m_wall = np.array(
        ifcopenshell.util.placement.get_local_placement(wall.ObjectPlacement),
        dtype=float,
    )
    m_wall[:3, 3] *= scale  # unidades do arquivo -> metros
    t_local = np.eye(4)
    t_local[:3, 3] = [dx, dy, dz]
    return m_wall @ t_local


_WHITE_STYLE_NAME = "Esquadria Branca"
_METAL_STYLE_NAME = "Maçaneta Metálica"


def _white_style(f):
    """Get-or-create um IfcSurfaceStyle branco opaco (uma vez por arquivo).

    Assim porta/janela saem brancas também no leitor de IFC (o viewport usa a
    cor de `ifcMeshLoader.colorForType`; o arquivo IFC precisa do estilo).
    """
    for s in f.by_type("IfcSurfaceStyle"):
        if s.Name == _WHITE_STYLE_NAME:
            return s
    style = ifcopenshell.api.run("style.add_style", f, name=_WHITE_STYLE_NAME)
    ifcopenshell.api.run(
        "style.add_surface_style",
        f,
        style=style,
        ifc_class="IfcSurfaceStyleShading",
        attributes={
            "SurfaceColour": {"Name": None, "Red": 1.0, "Green": 1.0, "Blue": 1.0},
            "Transparency": 0.0,
        },
    )
    return style


def _metal_style(f):
    """Get-or-create um IfcSurfaceStyle metálico (cinza escuro) para a maçaneta."""
    for s in f.by_type("IfcSurfaceStyle"):
        if s.Name == _METAL_STYLE_NAME:
            return s
    style = ifcopenshell.api.run("style.add_style", f, name=_METAL_STYLE_NAME)
    ifcopenshell.api.run(
        "style.add_surface_style",
        f,
        style=style,
        ifc_class="IfcSurfaceStyleShading",
        attributes={
            "SurfaceColour": {"Name": None, "Red": 0.55, "Green": 0.57, "Blue": 0.62},
            "Transparency": 0.0,
        },
    )
    return style


def _offset_from_point(f, wall, point) -> float:
    """Projeta um ponto do mundo (m) no eixo do comprimento (X local) da parede.

    Permite ao frontend mandar o ponto do raycast na parede em vez de calcular o
    offset — a projeção acompanha a rotação/posição da parede hospedeira.
    """
    scale = ifcopenshell.util.unit.calculate_unit_scale(f)  # file unit -> m
    m = np.array(
        ifcopenshell.util.placement.get_local_placement(wall.ObjectPlacement),
        dtype=float,
    )
    m[:3, 3] *= scale  # unidades do arquivo -> metros
    local = np.linalg.inv(m) @ np.array(
        [point[0], point[1], point[2], 1.0], dtype=float
    )
    return float(local[0])


def _add_opening(
    f,
    wall,
    width: float,
    height: float,
    sill: float = 0.0,
    offset: float | None = None,
    folga: float = 0.04,
    name: str | None = None,
    point: list[float] | None = None,
) -> tuple[ifcopenshell.entity_instance, float, float, float]:
    """Cria a abertura, posiciona no frame da parede e a fura (add_feature).

    Opera sobre um arquivo já aberto (sem `mutate` próprio) para ser reusada por
    `create_opening` (MARCO 1) e por `create_door`/`create_window` (esquadria +
    add_filling) dentro de uma única transação. Devolve
    `(opening, offset_resolvido, thickness, base_z)` para o chamador alinhar a
    esquadria com o mesmo vão.

    O centro do vão vem de `point` (ponto do mundo, projetado no eixo da parede),
    ou de `offset` (m ao longo do comprimento), ou o meio da parede. O offset é
    mantido dentro da parede para o vão não vazar pelas pontas.
    """
    body = get_body_context(f)
    length, thickness, base_z = _wall_extents(f, wall)
    if point is not None:
        offset = _offset_from_point(f, wall, point)
    if offset is None:
        offset = length / 2.0
    if width < length:  # mantém o vão inteiro dentro da parede
        offset = min(max(offset, width / 2.0), length - width / 2.0)

    opening = ifcopenshell.api.run(
        "root.create_entity", f, ifc_class="IfcOpeningElement", name=name
    )
    rep = ifcopenshell.api.run(
        "geometry.add_wall_representation",
        f,
        context=body,
        length=width,
        height=height,
        thickness=thickness + folga,  # atravessa as duas faces (sem coplanar)
    )
    ifcopenshell.api.run(
        "geometry.assign_representation", f, product=opening, representation=rep
    )
    # borda esquerda em offset-width/2; -folga/2 centraliza o box na espessura;
    # base em base_z+sill.
    m_opening = _wall_local_placement(
        f, wall, offset - width / 2.0, -folga / 2.0, base_z + sill
    )
    ifcopenshell.api.run(
        "geometry.edit_object_placement", f, product=opening, matrix=m_opening
    )
    # Fura a parede: cria o IfcRelVoidsElement (o tessellator subtrai o vão).
    ifcopenshell.api.run("feature.add_feature", f, feature=opening, element=wall)
    return opening, offset, thickness, base_z


def create_opening(
    entry: ModelEntry,
    host_guid: str,
    width: float,
    height: float,
    sill: float = 0.0,
    offset: float | None = None,
    folga: float = 0.04,
    name: str | None = None,
    point: list[float] | None = None,
) -> ifcopenshell.entity_instance:
    """Cria um IfcOpeningElement que atravessa a parede e a fura (add_feature).

    Wrapper transacional sobre `_add_opening`. Devolve o IfcOpeningElement (o
    guid da parede o chamador já tem).
    """
    with mutate(entry) as f:
        wall = f.by_guid(host_guid)
        opening, *_ = _add_opening(
            f, wall, width, height, sill=sill, offset=offset, folga=folga,
            name=name, point=point,
        )
    return opening


def _create_filling(
    entry: ModelEntry,
    ifc_class: str,
    host_guid: str,
    width: float,
    height: float,
    sill: float,
    offset: float | None,
    folga: float,
    panel_thickness: float,
    name: str | None,
    storey_guid: str | None,
    point: list[float] | None = None,
) -> tuple[ifcopenshell.entity_instance, ifcopenshell.entity_instance]:
    """Fura a parede e preenche o vão com uma esquadria (IfcDoor/IfcWindow).

    Numa única transação: cria a abertura (`_add_opening` → add_feature), cria a
    esquadria como caixa fina (`panel_thickness`) centrada na espessura da parede
    e no mesmo vão, e liga as duas com `feature.add_filling`. Devolve
    `(esquadria, opening)`.
    """
    with mutate(entry) as f:
        wall = f.by_guid(host_guid)
        body = get_body_context(f)
        opening, offset, thickness, base_z = _add_opening(
            f, wall, width, height, sill=sill, offset=offset, folga=folga,
            point=point,
        )

        esquadria = ifcopenshell.api.run(
            "root.create_entity", f, ifc_class=ifc_class, name=name
        )
        rep = ifcopenshell.api.run(
            "geometry.add_wall_representation",
            f,
            context=body,
            length=width,
            height=height,
            thickness=panel_thickness,
        )
        ifcopenshell.api.run(
            "geometry.assign_representation", f, product=esquadria, representation=rep
        )
        # cor branca da esquadria no arquivo IFC (destaque no leitor).
        ifcopenshell.api.run(
            "style.assign_representation_styles",
            f,
            shape_representation=rep,
            styles=[_white_style(f)],
        )
        # painel fino centrado na espessura da parede; mesmo vão da abertura.
        m = _wall_local_placement(
            f,
            wall,
            offset - width / 2.0,
            (thickness - panel_thickness) / 2.0,
            base_z + sill,
        )
        ifcopenshell.api.run(
            "geometry.edit_object_placement", f, product=esquadria, matrix=m
        )
        _assign_storey(f, esquadria, storey_guid)

        # Preenche o vão: cria o IfcRelFillsElement (esquadria acompanha o vão).
        ifcopenshell.api.run(
            "feature.add_filling", f, opening=opening, element=esquadria
        )
    return esquadria, opening


def create_door(
    entry: ModelEntry,
    host_guid: str,
    width: float = 0.9,
    height: float = 2.1,
    sill: float = 0.0,
    offset: float | None = None,
    folga: float = 0.04,
    panel_thickness: float = 0.05,
    name: str | None = None,
    storey_guid: str | None = None,
    point: list[float] | None = None,
) -> tuple[ifcopenshell.entity_instance, ifcopenshell.entity_instance]:
    """Cria uma IfcDoor que fura e preenche a parede hospedeira."""
    return _create_filling(
        entry, "IfcDoor", host_guid, width, height, sill, offset, folga,
        panel_thickness, name, storey_guid, point=point,
    )


def create_window(
    entry: ModelEntry,
    host_guid: str,
    width: float = 1.2,
    height: float = 1.2,
    sill: float = 1.0,
    offset: float | None = None,
    folga: float = 0.04,
    panel_thickness: float = 0.05,
    name: str | None = None,
    storey_guid: str | None = None,
    point: list[float] | None = None,
) -> tuple[ifcopenshell.entity_instance, ifcopenshell.entity_instance]:
    """Cria uma IfcWindow que fura e preenche a parede hospedeira.

    Difere da porta pelo peitoril (`sill`) padrão ~1.0 m e pela classe IFC.
    """
    return _create_filling(
        entry, "IfcWindow", host_guid, width, height, sill, offset, folga,
        panel_thickness, name, storey_guid, point=point,
    )


def create_slab(
    entry: ModelEntry,
    name: str | None,
    length: float,
    width: float,
    thickness: float,
    polyline: list[list[float]] | None = None,
    position=(0.0, 0.0, 0.0),
    rotation_z: float = 0.0,
    storey_guid: str | None = None,
) -> ifcopenshell.entity_instance:
    """Cria um IfcSlab extrudado a partir do placement local.

    Se `polyline` for informada, ela define o contorno 2D local da laje.
    Caso contrario, usa o retangulo parametrico `length` x `width`.
    """
    with mutate(entry) as f:
        body = get_body_context(f)
        slab = ifcopenshell.api.run(
            "root.create_entity", f, ifc_class="IfcSlab", name=name
        )
        if polyline is None:
            slab_polyline = [(0.0, 0.0), (length, 0.0), (length, width), (0.0, width)]
        else:
            if len(polyline) < 3:
                raise ValueError("polyline da laje precisa de ao menos 3 pontos")
            slab_polyline = []
            for point in polyline:
                if len(point) < 2:
                    raise ValueError("cada ponto da polyline precisa ter x e y")
                slab_polyline.append((float(point[0]), float(point[1])))
        rep = ifcopenshell.api.run(
            "geometry.add_slab_representation",
            f,
            context=body,
            depth=thickness,
            polyline=slab_polyline,
        )
        ifcopenshell.api.run(
            "geometry.assign_representation", f, product=slab, representation=rep
        )
        place_product(f, slab, matrix_from(position, rotation_z), storey_guid)
    return slab


def create_floor(
    entry: ModelEntry,
    name: str | None,
    length: float,
    width: float,
    thickness: float,
    polyline: list[list[float]] | None = None,
    position=(0.0, 0.0, 0.0),
    rotation_z: float = 0.0,
    storey_guid: str | None = None,
) -> ifcopenshell.entity_instance:
    """Cria um IfcSlab de PISO (PredefinedType=FLOOR).

    Espelha `create_slab`: mesma representacao extrudada e placement, distinta
    apenas pelo PredefinedType, que a separa da laje generica.
    """
    with mutate(entry) as f:
        body = get_body_context(f)
        slab = ifcopenshell.api.run(
            "root.create_entity",
            f,
            ifc_class="IfcSlab",
            name=name,
            predefined_type="FLOOR",
        )
        if polyline is None:
            slab_polyline = [(0.0, 0.0), (length, 0.0), (length, width), (0.0, width)]
        else:
            if len(polyline) < 3:
                raise ValueError("polyline do piso precisa de ao menos 3 pontos")
            slab_polyline = []
            for point in polyline:
                if len(point) < 2:
                    raise ValueError("cada ponto da polyline precisa ter x e y")
                slab_polyline.append((float(point[0]), float(point[1])))
        rep = ifcopenshell.api.run(
            "geometry.add_slab_representation",
            f,
            context=body,
            depth=thickness,
            polyline=slab_polyline,
        )
        ifcopenshell.api.run(
            "geometry.assign_representation", f, product=slab, representation=rep
        )
        place_product(f, slab, matrix_from(position, rotation_z), storey_guid)
    return slab


def create_column(
    entry: ModelEntry,
    name: str | None,
    width: float,
    depth: float,
    height: float,
    position=(0.0, 0.0, 0.0),
    rotation_z: float = 0.0,
    storey_guid: str | None = None,
) -> ifcopenshell.entity_instance:
    """Cria um IfcColumn de seção retangular extrudada na vertical (Z)."""
    with mutate(entry) as f:
        body = get_body_context(f)
        column = ifcopenshell.api.run(
            "root.create_entity", f, ifc_class="IfcColumn", name=name
        )
        profile = rect_profile(f, width, depth)
        rep = ifcopenshell.api.run(
            "geometry.add_profile_representation",
            f,
            context=body,
            profile=profile,
            depth=height,
        )
        ifcopenshell.api.run(
            "geometry.assign_representation", f, product=column, representation=rep
        )
        place_product(f, column, matrix_from(position, rotation_z), storey_guid)
    return column


def create_beam(
    entry: ModelEntry,
    name: str | None,
    width: float,
    depth: float,
    length: float,
    position=(0.0, 0.0, 0.0),
    rotation_z: float = 0.0,
    storey_guid: str | None = None,
) -> ifcopenshell.entity_instance:
    """Cria um IfcBeam de seção retangular extrudada na horizontal (eixo X).

    O perfil é extrudado ao longo do +Z local; o placement aplica Ry(90°) para
    deitar a viga (eixo local +Z -> +X do mundo), depois Rz(rotation_z) e a
    translação.
    """
    with mutate(entry) as f:
        body = get_body_context(f)
        beam = ifcopenshell.api.run(
            "root.create_entity", f, ifc_class="IfcBeam", name=name
        )
        profile = rect_profile(f, width, depth)
        rep = ifcopenshell.api.run(
            "geometry.add_profile_representation",
            f,
            context=body,
            profile=profile,
            depth=length,
        )
        ifcopenshell.api.run(
            "geometry.assign_representation", f, product=beam, representation=rep
        )
        # Orienta a viga: rotação cíclica dos eixos locais para o mundo —
        # X(width)->Y, Y(depth)->Z (altura), Z(extrusão=length)->X (eixo).
        # As colunas são as imagens de x,y,z locais no mundo.
        orient = np.array(
            [[0.0, 0.0, 1.0, 0.0],
             [1.0, 0.0, 0.0, 0.0],
             [0.0, 1.0, 0.0, 0.0],
             [0.0, 0.0, 0.0, 1.0]]
        )
        matrix = matrix_from(position, rotation_z) @ orient
        place_product(f, beam, matrix, storey_guid)
    return beam


def edit_placement(entry: ModelEntry, guid: str, matrix) -> None:
    """Atualiza o ObjectPlacement de um produto a partir de uma matriz 4x4.

    A matriz é absoluta e em metros (a `geometry.edit_object_placement`
    converte para as unidades do arquivo ao gravar).
    """
    m = np.array(matrix, dtype=float).reshape(4, 4)
    with mutate(entry) as f:
        inst = f.by_guid(guid)
        ifcopenshell.api.run(
            "geometry.edit_object_placement", f, product=inst, matrix=m
        )


def transform_product(
    entry: ModelEntry,
    guid: str,
    translate=None,
    rotate_z: float | None = None,
    rotation_matrix=None,
    rotation_center=None,
) -> None:
    """Compõe translação e/ou rotação Z **relativas** sobre o placement atual.

    Composição feita no servidor — onde o placement corrente é conhecido — para
    que o frontend só precise enviar o delta do gizmo. O placement bruto vem nas
    unidades do arquivo (ex.: mm); convertemos para metros antes de compor e a
    API reconverte ao gravar. A rotação é em torno da origem do objeto (eixos do
    mundo), em radianos, ou de `rotation_center` quando informado.
    """
    with mutate(entry) as f:
        scale = ifcopenshell.util.unit.calculate_unit_scale(f)  # file unit -> m
        inst = f.by_guid(guid)
        m = np.array(
            ifcopenshell.util.placement.get_local_placement(inst.ObjectPlacement),
            dtype=float,
        )
        m[:3, 3] *= scale  # unidades do arquivo -> metros
        rot = None
        if rotation_matrix is not None:
            rot = np.array(rotation_matrix, dtype=float).reshape(3, 3)
        elif rotate_z:
            c, s = math.cos(rotate_z), math.sin(rotate_z)
            rot = np.array([[c, -s, 0.0], [s, c, 0.0], [0.0, 0.0, 1.0]])
        if rot is not None:
            if rotation_center is not None:
                center = np.array(rotation_center, dtype=float)
                m[:3, 3] = center + rot @ (m[:3, 3] - center)
            m[:3, :3] = rot @ m[:3, :3]
        if translate is not None:
            m[:3, 3] += np.array(translate, dtype=float)
        ifcopenshell.api.run(
            "geometry.edit_object_placement", f, product=inst, matrix=m
        )


def translate_product(entry: ModelEntry, guid: str, delta) -> None:
    """Atalho: translação relativa (metros). Ver `transform_product`."""
    transform_product(entry, guid, translate=delta)


def edit_wall_dimensions(
    entry: ModelEntry,
    guid: str,
    length: float,
    height: float,
    thickness: float,
) -> None:
    """Regenera a representação de uma parede com novas dimensões.

    Remove a representação Body anterior e cria outra; o placement é preservado.
    """
    with mutate(entry) as f:
        wall = f.by_guid(guid)
        body = get_body_context(f)
        old = ifcopenshell.util.representation.get_representation(
            wall, "Model", "Body", "MODEL_VIEW"
        )
        if old is not None:
            ifcopenshell.api.run(
                "geometry.unassign_representation",
                f,
                product=wall,
                representation=old,
            )
            ifcopenshell.api.run(
                "geometry.remove_representation", f, representation=old
            )
        rep = ifcopenshell.api.run(
            "geometry.add_wall_representation",
            f,
            context=body,
            length=length,
            height=height,
            thickness=thickness,
        )
        ifcopenshell.api.run(
            "geometry.assign_representation", f, product=wall, representation=rep
        )
