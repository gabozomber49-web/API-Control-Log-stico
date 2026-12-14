import express from 'express';
import type { NextFunction, Request, Response } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PYTHON_PROJECT_DIR = path.resolve(__dirname, 'api-control-logistico');
const DB_PATH = path.join(PYTHON_PROJECT_DIR, 'logistica.db');

const VALID_STATES = new Set(['Programado', 'En ruta', 'Entregado']);

const ALLOWLISTED_PYTHON_FILES: ReadonlyArray<{
  filename: string;
  language: string;
  description: string;
}> = [
  {
    filename: 'schemas.py',
    language: 'python',
    description: 'Modelos Pydantic estrictos (ViajeCrear, ViajeActualizar, ViajeRespuesta)',
  },
  {
    filename: 'database.py',
    language: 'python',
    description: 'Capa CRUD SQLite3 con consultas parametrizadas',
  },
  {
    filename: 'main.py',
    language: 'python',
    description: 'Aplicación FastAPI con endpoints REST y manejo de HTTPException',
  },
  {
    filename: 'requirements.txt',
    language: 'text',
    description: 'Dependencias Python del proyecto',
  },
  {
    filename: 'README.md',
    language: 'markdown',
    description: 'Guía de instalación y arranque con Uvicorn',
  },
];

fs.mkdirSync(PYTHON_PROJECT_DIR, { recursive: true });
const db = new DatabaseSync(DB_PATH);

db.exec(`
  CREATE TABLE IF NOT EXISTS viajes (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    origen TEXT NOT NULL,
    destino TEXT NOT NULL,
    unidad_asignada TEXT NOT NULL,
    fecha_salida TEXT NOT NULL,
    estado TEXT NOT NULL CHECK (estado IN ('Programado', 'En ruta', 'Entregado'))
  )
`);

const existingCountRow = db.prepare('SELECT COUNT(*) AS total FROM viajes').get() as { total: number };
if (existingCountRow.total === 0) {
  const seedStmt = db.prepare(
    'INSERT INTO viajes (origen, destino, unidad_asignada, fecha_salida, estado) VALUES (?, ?, ?, ?, ?)'
  );
  seedStmt.run('Monterrey, NL', 'Guadalajara, JAL', 'TR-408', '2026-12-15T08:30:00', 'En ruta');
  seedStmt.run('Ciudad de México, CDMX', 'Querétaro, QRO', 'TR-215', '2026-12-16T06:00:00', 'Programado');
  seedStmt.run('Puebla, PUE', 'Veracruz, VER', 'TR-109', '2026-12-12T14:15:00', 'Entregado');
}

interface ValidationIssue {
  campo: string;
  mensaje: string;
}

function isValidIsoDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:\d{2})?)?$/.test(value)) {
    return false;
  }
  const parsed = Date.parse(value);
  return !Number.isNaN(parsed);
}

function validateViajeCrear(body: unknown): {
  valid: boolean;
  errores: ValidationIssue[];
  data?: {
    origen: string;
    destino: string;
    unidad_asignada: string;
    fecha_salida: string;
    estado: string;
  };
} {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return {
      valid: false,
      errores: [{ campo: 'body', mensaje: 'El cuerpo JSON debe ser un objeto válido.' }],
    };
  }

  const record = body as Record<string, unknown>;
  const errores: ValidationIssue[] = [];

  const checkNonEmpty = (field: string, minLen = 2, maxLen = 120): string => {
    const raw = record[field];
    if (typeof raw !== 'string' || !raw.trim()) {
      errores.push({
        campo: field,
        mensaje: `El campo '${field}' es obligatorio y no puede estar vacío.`,
      });
      return '';
    }
    const trimmed = raw.trim();
    if (trimmed.length < minLen || trimmed.length > maxLen) {
      errores.push({
        campo: field,
        mensaje: `El campo '${field}' debe tener entre ${minLen} y ${maxLen} caracteres.`,
      });
    }
    return trimmed;
  };

  const origen = checkNonEmpty('origen', 2, 120);
  const destino = checkNonEmpty('destino', 2, 120);
  const unidad_asignada = checkNonEmpty('unidad_asignada', 2, 60);

  let fecha_salida = '';
  if (typeof record.fecha_salida !== 'string' || !record.fecha_salida.trim()) {
    errores.push({
      campo: 'fecha_salida',
      mensaje: "El campo 'fecha_salida' es obligatorio.",
    });
  } else {
    fecha_salida = record.fecha_salida.trim();
    if (!isValidIsoDate(fecha_salida)) {
      errores.push({
        campo: 'fecha_salida',
        mensaje:
          "El campo 'fecha_salida' debe tener formato ISO 8601 válido (ej. 2026-12-15 o 2026-12-15T08:30:00).",
      });
    }
  }

  let estado = 'Programado';
  if (record.estado !== undefined) {
    if (typeof record.estado !== 'string' || !VALID_STATES.has(record.estado)) {
      errores.push({
        campo: 'estado',
        mensaje: "Estado inválido. Valores permitidos: Programado, En ruta, Entregado.",
      });
    } else {
      estado = record.estado;
    }
  }

  if (errores.length > 0) {
    return { valid: false, errores };
  }

  return {
    valid: true,
    errores: [],
    data: { origen, destino, unidad_asignada, fecha_salida, estado },
  };
}

function buildOpenApiSpec() {
  return {
    openapi: '3.1.0',
    info: {
      title: 'API Control Logístico',
      version: '1.0.0',
      description:
        'Servicio Backend REST para la gestión de viajes y unidades de transporte. Respuestas JSON con validación estricta (Pydantic / REST) y persistencia en SQLite.',
    },
    paths: {
      '/viajes': {
        post: {
          tags: ['Viajes'],
          summary: 'Registrar un nuevo viaje',
          description: 'Crea un viaje en SQLite validando destino obligatorio, fecha ISO y estado permitido.',
          requestBody: {
            required: true,
            content: {
              'application/json': {
                schema: { $ref: '#/components/schemas/ViajeCrear' },
              },
            },
          },
          responses: {
            '201': {
              description: 'Viaje creado exitosamente (Created)',
              content: {
                'application/json': {
                  schema: { $ref: '#/components/schemas/ViajeRespuesta' },
                },
              },
            },
            '400': {
              description: 'Solicitud inválida (destino vacío, fecha incorrecta o estado inválido)',
            },
          },
        },
        get: {
          tags: ['Viajes'],
          summary: 'Listar viajes con filtro opcional por estado',
          parameters: [
            {
              name: 'estado',
              in: 'query',
              required: false,
              schema: {
                type: 'string',
                enum: ['Programado', 'En ruta', 'Entregado'],
              },
              description: 'Filtra los viajes por estado.',
            },
          ],
          responses: {
            '200': {
              description: 'Listado de viajes en formato JSON',
              content: {
                'application/json': {
                  schema: {
                    type: 'array',
                    items: { $ref: '#/components/schemas/ViajeRespuesta' },
                  },
                },
              },
            },
            '400': { description: 'Parámetro estado inválido' },
          },
        },
      },
      '/viajes/{id}': {
        patch: {
          tags: ['Viajes'],
          summary: 'Actualizar el estado de un viaje',
          parameters: [
            {
              name: 'id',
              in: 'path',
              required: true,
              schema: { type: 'integer' },
              description: 'ID numérico del viaje',
            },
          ],
          requestBody: {
            required: true,
            content: {
              'application/json': {
                schema: { $ref: '#/components/schemas/ViajeActualizar' },
              },
            },
          },
          responses: {
            '200': {
              description: 'Estado actualizado correctamente',
              content: {
                'application/json': {
                  schema: { $ref: '#/components/schemas/ViajeRespuesta' },
                },
              },
            },
            '400': { description: 'Estado inválido o ID mal formado' },
            '404': { description: 'ID de viaje no encontrado' },
          },
        },
        delete: {
          tags: ['Viajes'],
          summary: 'Cancelar o eliminar un viaje',
          parameters: [
            {
              name: 'id',
              in: 'path',
              required: true,
              schema: { type: 'integer' },
              description: 'ID numérico del viaje a eliminar',
            },
          ],
          responses: {
            '200': { description: 'Viaje cancelado y eliminado correctamente' },
            '400': { description: 'ID mal formado' },
            '404': { description: 'ID de viaje no encontrado' },
          },
        },
      },
    },
    components: {
      schemas: {
        EstadoViaje: {
          type: 'string',
          enum: ['Programado', 'En ruta', 'Entregado'],
        },
        ViajeCrear: {
          type: 'object',
          required: ['origen', 'destino', 'unidad_asignada', 'fecha_salida'],
          properties: {
            origen: { type: 'string', minLength: 2, maxLength: 120, example: 'Monterrey, NL' },
            destino: { type: 'string', minLength: 2, maxLength: 120, example: 'Guadalajara, JAL' },
            unidad_asignada: { type: 'string', minLength: 2, maxLength: 60, example: 'TR-408' },
            fecha_salida: { type: 'string', format: 'date-time', example: '2026-12-15T08:30:00' },
            estado: { $ref: '#/components/schemas/EstadoViaje', default: 'Programado' },
          },
        },
        ViajeActualizar: {
          type: 'object',
          required: ['estado'],
          properties: {
            estado: { $ref: '#/components/schemas/EstadoViaje', example: 'En ruta' },
          },
        },
        ViajeRespuesta: {
          type: 'object',
          required: ['id', 'origen', 'destino', 'unidad_asignada', 'fecha_salida', 'estado'],
          properties: {
            id: { type: 'integer', example: 1 },
            origen: { type: 'string', example: 'Monterrey, NL' },
            destino: { type: 'string', example: 'Guadalajara, JAL' },
            unidad_asignada: { type: 'string', example: 'TR-408' },
            fecha_salida: { type: 'string', example: '2026-12-15T08:30:00' },
            estado: { $ref: '#/components/schemas/EstadoViaje', example: 'Programado' },
          },
        },
      },
    },
  };
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '100kb' }));

  app.use((err: unknown, _req: Request, res: Response, next: NextFunction) => {
    if (err instanceof SyntaxError && 'status' in err) {
      res.status(400).json({
        detail: 'JSON mal formado en el cuerpo de la solicitud.',
      });
      return;
    }
    next(err);
  });

  app.get('/openapi.json', (_req: Request, res: Response) => {
    res.status(200).json(buildOpenApiSpec());
  });

  app.get('/api/python-files', (_req: Request, res: Response) => {
    const files = ALLOWLISTED_PYTHON_FILES.map((item) => {
      const targetPath = path.resolve(PYTHON_PROJECT_DIR, item.filename);
      if (!targetPath.startsWith(PYTHON_PROJECT_DIR + path.sep)) {
        return { ...item, content: '' };
      }
      const content = fs.existsSync(targetPath) ? fs.readFileSync(targetPath, 'utf-8') : '';
      return { ...item, content };
    });
    res.status(200).json({ files });
  });

  app.post('/viajes', (req: Request, res: Response) => {
    const check = validateViajeCrear(req.body);
    if (!check.valid || !check.data) {
      res.status(400).json({
        detail: 'Datos inválidos en la solicitud.',
        errores: check.errores,
      });
      return;
    }

    const { origen, destino, unidad_asignada, fecha_salida, estado } = check.data;
    const insertStmt = db.prepare(
      'INSERT INTO viajes (origen, destino, unidad_asignada, fecha_salida, estado) VALUES (?, ?, ?, ?, ?)'
    );
    const result = insertStmt.run(origen, destino, unidad_asignada, fecha_salida, estado);
    const created = db
      .prepare('SELECT id, origen, destino, unidad_asignada, fecha_salida, estado FROM viajes WHERE id = ?')
      .get(Number(result.lastInsertRowid));

    res.status(201).json(created);
  });

  app.get('/viajes', (req: Request, res: Response) => {
    const estadoParam = req.query.estado;
    if (estadoParam !== undefined && estadoParam !== '') {
      if (typeof estadoParam !== 'string' || !VALID_STATES.has(estadoParam)) {
        res.status(400).json({
          detail: `Estado inválido '${String(estadoParam)}'. Valores permitidos: Programado, En ruta, Entregado.`,
        });
        return;
      }
      const rows = db
        .prepare(
          'SELECT id, origen, destino, unidad_asignada, fecha_salida, estado FROM viajes WHERE estado = ? ORDER BY id DESC'
        )
        .all(estadoParam);
      res.status(200).json(rows);
      return;
    }

    const rows = db
      .prepare('SELECT id, origen, destino, unidad_asignada, fecha_salida, estado FROM viajes ORDER BY id DESC')
      .all();
    res.status(200).json(rows);
  });

  app.patch('/viajes/:id', (req: Request, res: Response) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({
        detail: "El parámetro 'id' debe ser un número entero positivo.",
      });
      return;
    }

    const body = req.body as Record<string, unknown> | undefined;
    const nuevoEstado = body?.estado;
    if (typeof nuevoEstado !== 'string' || !VALID_STATES.has(nuevoEstado)) {
      res.status(400).json({
        detail: "Estado inválido. Valores permitidos: Programado, En ruta, Entregado.",
      });
      return;
    }

    const updateResult = db.prepare('UPDATE viajes SET estado = ? WHERE id = ?').run(nuevoEstado, id);
    if (updateResult.changes === 0) {
      res.status(404).json({
        detail: `No se encontró ningún viaje con id ${id}.`,
      });
      return;
    }

    const updated = db
      .prepare('SELECT id, origen, destino, unidad_asignada, fecha_salida, estado FROM viajes WHERE id = ?')
      .get(id);
    res.status(200).json(updated);
  });

  app.delete('/viajes/:id', (req: Request, res: Response) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({
        detail: "El parámetro 'id' debe ser un número entero positivo.",
      });
      return;
    }

    const deleteResult = db.prepare('DELETE FROM viajes WHERE id = ?').run(id);
    if (deleteResult.changes === 0) {
      res.status(404).json({
        detail: `No se encontró ningún viaje con id ${id}.`,
      });
      return;
    }

    res.status(200).json({
      mensaje: `Viaje ${id} cancelado y eliminado correctamente.`,
      id,
    });
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const PORT = 3000;
  app.listen(PORT, '0.0.0.0', () => {
    console.log(`API Control Logístico escuchando en http://0.0.0.0:${PORT}`);
  });
}

startServer();
