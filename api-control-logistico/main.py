from contextlib import asynccontextmanager
from typing import Optional

from fastapi import FastAPI, HTTPException, Query, Request, status
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse

import database
from schemas import EstadoViaje, ViajeActualizar, ViajeCrear, ViajeRespuesta


@asynccontextmanager
async def lifespan(_: FastAPI):
    database.init_db()
    yield


app = FastAPI(
    title="API Control Logístico",
    description=(
        "Servicio Backend REST para la gestión de viajes y unidades de transporte. "
        "Expone respuestas JSON con validación estricta en Pydantic y persistencia en SQLite."
    ),
    version="1.0.0",
    lifespan=lifespan,
)


@app.exception_handler(RequestValidationError)
async def validation_exception_handler(_: Request, exc: RequestValidationError) -> JSONResponse:
    errores = [
        {
            "campo": ".".join(str(loc) for loc in err.get("loc", []) if loc != "body"),
            "mensaje": err.get("msg", "Error de validación"),
        }
        for err in exc.errors()
    ]
    return JSONResponse(
        status_code=status.HTTP_400_BAD_REQUEST,
        content={
            "detail": "Datos inválidos en la solicitud.",
            "errores": errores,
        },
    )


@app.post(
    "/viajes",
    response_model=ViajeRespuesta,
    status_code=status.HTTP_201_CREATED,
    summary="Registrar un nuevo viaje",
    tags=["Viajes"],
)
def crear_viaje(viaje: ViajeCrear) -> ViajeRespuesta:
    if not viaje.destino.strip():
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="El viaje debe incluir un destino válido.",
        )

    nuevo = database.crear_viaje(
        origen=viaje.origen,
        destino=viaje.destino,
        unidad_asignada=viaje.unidad_asignada,
        fecha_salida=viaje.fecha_salida,
        estado=viaje.estado.value,
    )
    return ViajeRespuesta(**nuevo)


@app.get(
    "/viajes",
    response_model=list[ViajeRespuesta],
    status_code=status.HTTP_200_OK,
    summary="Listar viajes con filtro opcional por estado",
    tags=["Viajes"],
)
def listar_viajes(
    estado: Optional[str] = Query(
        default=None,
        description="Filtrar viajes por estado: Programado, En ruta o Entregado.",
    )
) -> list[ViajeRespuesta]:
    if estado is not None:
        estados_validos = {e.value for e in EstadoViaje}
        if estado not in estados_validos:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Estado inválido '{estado}'. Valores permitidos: Programado, En ruta, Entregado.",
            )

    registros = database.listar_viajes(estado=estado)
    return [ViajeRespuesta(**item) for item in registros]


@app.patch(
    "/viajes/{viaje_id}",
    response_model=ViajeRespuesta,
    status_code=status.HTTP_200_OK,
    summary="Actualizar el estado de un viaje",
    tags=["Viajes"],
)
def actualizar_estado_viaje(viaje_id: int, datos: ViajeActualizar) -> ViajeRespuesta:
    actualizado = database.actualizar_estado_viaje(
        viaje_id=viaje_id,
        nuevo_estado=datos.estado.value,
    )
    if actualizado is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"No se encontró ningún viaje con id {viaje_id}.",
        )
    return ViajeRespuesta(**actualizado)


@app.delete(
    "/viajes/{viaje_id}",
    status_code=status.HTTP_200_OK,
    summary="Cancelar o eliminar un viaje",
    tags=["Viajes"],
)
def eliminar_viaje(viaje_id: int) -> dict[str, object]:
    eliminado = database.eliminar_viaje(viaje_id=viaje_id)
    if not eliminado:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"No se encontró ningún viaje con id {viaje_id}.",
        )
    return {
        "mensaje": f"Viaje {viaje_id} cancelado y eliminado correctamente.",
        "id": viaje_id,
    }
