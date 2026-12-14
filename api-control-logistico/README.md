# API Control Logístico (FastAPI + Pydantic + SQLite)

Servicio Backend REST diseñado para recibir y enviar datos JSON hacia aplicaciones móviles (Android/iOS) o clientes web externos, con documentación interactiva autogenerada en `/docs` (Swagger UI).

## Estructura del proyecto

- `schemas.py`: Esquemas Pydantic (`ViajeCrear`, `ViajeActualizar`, `ViajeRespuesta`) y enum `EstadoViaje` (`Programado`, `En ruta`, `Entregado`).
- `database.py`: Capa de acceso a datos con `sqlite3` y consultas SQL parametrizadas.
- `main.py`: Aplicación `FastAPI()` con los 4 endpoints REST y manejo de códigos HTTP estándar (`201`, `200`, `400`, `404`).
- `requirements.txt`: Dependencias exactas del servicio.

## Ejecución local

```bash
cd api-control-logistico
python3 -m venv .venv
source .venv/bin/activate  # En Windows: .venv\Scripts\activate
pip install -r requirements.txt
uvicorn main:app --reload
```

Luego abre `http://127.0.0.1:8000/docs` en tu navegador para probar los endpoints interactivamente.
