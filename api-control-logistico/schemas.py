from enum import Enum
from datetime import datetime
from pydantic import BaseModel, Field, field_validator


class EstadoViaje(str, Enum):
    PROGRAMADO = "Programado"
    EN_RUTA = "En ruta"
    ENTREGADO = "Entregado"


def _validar_texto_no_vacio(valor: str, campo: str) -> str:
    if not isinstance(valor, str) or not valor.strip():
        raise ValueError(f"El campo '{campo}' es obligatorio y no puede estar vacío.")
    return valor.strip()


class ViajeCrear(BaseModel):
    origen: str = Field(
        ...,
        min_length=2,
        max_length=120,
        description="Ciudad o almacén de origen del viaje.",
        examples=["Monterrey, NL"],
    )
    destino: str = Field(
        ...,
        min_length=2,
        max_length=120,
        description="Ciudad o centro de distribución de destino (obligatorio).",
        examples=["Guadalajara, JAL"],
    )
    unidad_asignada: str = Field(
        ...,
        min_length=2,
        max_length=60,
        description="Identificador o placa de la unidad de transporte asignada.",
        examples=["TR-408"],
    )
    fecha_salida: str = Field(
        ...,
        description="Fecha y hora de salida programada en formato ISO 8601 (YYYY-MM-DD o YYYY-MM-DDTHH:MM:SS).",
        examples=["2026-12-15T08:30:00"],
    )
    estado: EstadoViaje = Field(
        default=EstadoViaje.PROGRAMADO,
        description="Estado inicial del viaje: Programado, En ruta o Entregado.",
        examples=["Programado"],
    )

    @field_validator("origen")
    @classmethod
    def validar_origen(cls, v: str) -> str:
        return _validar_texto_no_vacio(v, "origen")

    @field_validator("destino")
    @classmethod
    def validar_destino(cls, v: str) -> str:
        return _validar_texto_no_vacio(v, "destino")

    @field_validator("unidad_asignada")
    @classmethod
    def validar_unidad(cls, v: str) -> str:
        return _validar_texto_no_vacio(v, "unidad_asignada")

    @field_validator("fecha_salida")
    @classmethod
    def validar_fecha_salida(cls, v: str) -> str:
        limpio = _validar_texto_no_vacio(v, "fecha_salida")
        try:
            datetime.fromisoformat(limpio.replace("Z", "+00:00"))
        except ValueError as exc:
            raise ValueError(
                "El campo 'fecha_salida' debe tener formato ISO 8601 válido (ej. 2026-12-15 o 2026-12-15T08:30:00)."
            ) from exc
        return limpio


class ViajeActualizar(BaseModel):
    estado: EstadoViaje = Field(
        ...,
        description="Nuevo estado del viaje: Programado, En ruta o Entregado.",
        examples=["En ruta"],
    )


class ViajeRespuesta(BaseModel):
    id: int = Field(..., description="Identificador único del viaje en base de datos.", examples=[1])
    origen: str = Field(..., examples=["Monterrey, NL"])
    destino: str = Field(..., examples=["Guadalajara, JAL"])
    unidad_asignada: str = Field(..., examples=["TR-408"])
    fecha_salida: str = Field(..., examples=["2026-12-15T08:30:00"])
    estado: EstadoViaje = Field(..., examples=["Programado"])
