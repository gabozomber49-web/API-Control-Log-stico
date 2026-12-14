import sqlite3
from pathlib import Path
from typing import Any, Optional

DB_PATH = Path(__file__).resolve().parent / "logistica.db"


def get_connection() -> sqlite3.Connection:
    conn = sqlite3.connect(DB_PATH, check_same_thread=False)
    conn.row_factory = sqlite3.Row
    return conn


def init_db() -> None:
    with get_connection() as conn:
        conn.execute(
            """
            CREATE TABLE IF NOT EXISTS viajes (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                origen TEXT NOT NULL,
                destino TEXT NOT NULL,
                unidad_asignada TEXT NOT NULL,
                fecha_salida TEXT NOT NULL,
                estado TEXT NOT NULL CHECK (estado IN ('Programado', 'En ruta', 'Entregado'))
            )
            """
        )
        conn.commit()


def crear_viaje(
    origen: str,
    destino: str,
    unidad_asignada: str,
    fecha_salida: str,
    estado: str,
) -> dict[str, Any]:
    with get_connection() as conn:
        cursor = conn.execute(
            """
            INSERT INTO viajes (origen, destino, unidad_asignada, fecha_salida, estado)
            VALUES (?, ?, ?, ?, ?)
            """,
            (origen, destino, unidad_asignada, fecha_salida, estado),
        )
        conn.commit()
        viaje_id = cursor.lastrowid
        row = conn.execute(
            "SELECT id, origen, destino, unidad_asignada, fecha_salida, estado FROM viajes WHERE id = ?",
            (viaje_id,),
        ).fetchone()
        return dict(row)


def listar_viajes(estado: Optional[str] = None) -> list[dict[str, Any]]:
    with get_connection() as conn:
        if estado is not None:
            rows = conn.execute(
                """
                SELECT id, origen, destino, unidad_asignada, fecha_salida, estado
                FROM viajes
                WHERE estado = ?
                ORDER BY id DESC
                """,
                (estado,),
            ).fetchall()
        else:
            rows = conn.execute(
                """
                SELECT id, origen, destino, unidad_asignada, fecha_salida, estado
                FROM viajes
                ORDER BY id DESC
                """
            ).fetchall()
        return [dict(row) for row in rows]


def obtener_viaje_por_id(viaje_id: int) -> Optional[dict[str, Any]]:
    with get_connection() as conn:
        row = conn.execute(
            "SELECT id, origen, destino, unidad_asignada, fecha_salida, estado FROM viajes WHERE id = ?",
            (viaje_id,),
        ).fetchone()
        return dict(row) if row else None


def actualizar_estado_viaje(viaje_id: int, nuevo_estado: str) -> Optional[dict[str, Any]]:
    with get_connection() as conn:
        cursor = conn.execute(
            "UPDATE viajes SET estado = ? WHERE id = ?",
            (nuevo_estado, viaje_id),
        )
        conn.commit()
        if cursor.rowcount == 0:
            return None
        row = conn.execute(
            "SELECT id, origen, destino, unidad_asignada, fecha_salida, estado FROM viajes WHERE id = ?",
            (viaje_id,),
        ).fetchone()
        return dict(row) if row else None


def eliminar_viaje(viaje_id: int) -> bool:
    with get_connection() as conn:
        cursor = conn.execute(
            "DELETE FROM viajes WHERE id = ?",
            (viaje_id,),
        )
        conn.commit()
        return cursor.rowcount > 0
