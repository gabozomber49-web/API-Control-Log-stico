import { useCallback, useEffect, useState } from 'react';
import { Check, Copy, Download, ExternalLink, RefreshCw, Search, Trash2, X } from 'lucide-react';
import { EndpointTester, type HttpMethod } from './components/EndpointTester';

interface Viaje {
  id: number;
  origen: string;
  destino: string;
  unidad_asignada: string;
  fecha_salida: string;
  estado: 'Programado' | 'En ruta' | 'Entregado';
}

interface PythonFile {
  filename: string;
  language: string;
  description: string;
  content: string;
}

const ENDPOINTS: ReadonlyArray<{
  id: string;
  method: HttpMethod;
  path: string;
  summary: string;
  description: string;
}> = [
  {
    id: 'post-viajes',
    method: 'POST',
    path: '/viajes',
    summary: 'Registrar un nuevo viaje',
    description:
      'Crea un viaje en SQLite validando el esquema ViajeCrear. Rechaza viajes sin destino o con estados inválidos devolviendo HTTP 400 Bad Request, y responde HTTP 201 Created con el registro creado.',
  },
  {
    id: 'get-viajes',
    method: 'GET',
    path: '/viajes',
    summary: 'Listar viajes y filtrar por estado',
    description:
      'Devuelve el arreglo JSON de viajes almacenados en SQLite. Admite el parámetro de consulta opcional ?estado=Programado|En ruta|Entregado. Devuelve HTTP 400 si el estado solicitado no existe.',
  },
  {
    id: 'patch-viajes',
    method: 'PATCH',
    path: '/viajes/{id}',
    summary: 'Actualizar el estado de un viaje',
    description:
      'Actualiza el estado del viaje indicado por ID mediante ViajeActualizar. Devuelve HTTP 404 Not Found si el ID no existe y HTTP 400 Bad Request si el estado no es válido.',
  },
  {
    id: 'delete-viajes',
    method: 'DELETE',
    path: '/viajes/{id}',
    summary: 'Cancelar o eliminar un viaje',
    description:
      'Elimina de forma parametrizada el viaje indicado en SQLite. Devuelve HTTP 404 Not Found cuando el ID no existe o HTTP 200 OK con confirmación JSON.',
  },
];

const PYDANTIC_SCHEMAS = [
  {
    name: 'ViajeCrear',
    subtitle: 'Entrada para POST /viajes',
    fields: [
      { name: 'origen', type: 'str', rule: 'Obligatorio · 2–120 caracteres' },
      { name: 'destino', type: 'str', rule: 'Obligatorio · no vacío · 2–120 caracteres' },
      { name: 'unidad_asignada', type: 'str', rule: 'Obligatorio · 2–60 caracteres' },
      { name: 'fecha_salida', type: 'str', rule: 'Obligatorio · formato ISO 8601' },
      { name: 'estado', type: 'EstadoViaje', rule: 'Por defecto "Programado"' },
    ],
  },
  {
    name: 'ViajeActualizar',
    subtitle: 'Entrada para PATCH /viajes/{id}',
    fields: [
      {
        name: 'estado',
        type: 'EstadoViaje',
        rule: 'Obligatorio · "Programado" | "En ruta" | "Entregado"',
      },
    ],
  },
  {
    name: 'ViajeRespuesta',
    subtitle: 'Salida JSON estándar',
    fields: [
      { name: 'id', type: 'int', rule: 'Clave primaria autoincremental SQLite' },
      { name: 'origen', type: 'str', rule: 'Ciudad o almacén de origen' },
      { name: 'destino', type: 'str', rule: 'Destino validado del viaje' },
      { name: 'unidad_asignada', type: 'str', rule: 'Unidad asignada' },
      { name: 'fecha_salida', type: 'str', rule: 'Fecha ISO 8601' },
      { name: 'estado', type: 'EstadoViaje', rule: 'Programado · En ruta · Entregado' },
    ],
  },
];

const ESTADO_OPTIONS: ReadonlyArray<'Programado' | 'En ruta' | 'Entregado'> = [
  'Programado',
  'En ruta',
  'Entregado',
];

export default function App() {
  const [openEndpoint, setOpenEndpoint] = useState<string>('post-viajes');
  const [viajes, setViajes] = useState<Viaje[]>([]);
  const [viajesLoading, setViajesLoading] = useState<boolean>(true);
  const [viajesError, setViajesError] = useState<string | null>(null);
  const [estadoFilter, setEstadoFilter] = useState<string>('Todos');
  const [searchQuery, setSearchQuery] = useState<string>('');

  const [pythonFiles, setPythonFiles] = useState<PythonFile[]>([]);
  const [activeFile, setActiveFile] = useState<string>('main.py');
  const [copiedFile, setCopiedFile] = useState<string | null>(null);
  const [busyRowId, setBusyRowId] = useState<number | null>(null);

  const fetchViajes = useCallback(async (filter: string) => {
    setViajesLoading(true);
    setViajesError(null);
    try {
      const url =
        filter && filter !== 'Todos'
          ? `/viajes?estado=${encodeURIComponent(filter)}`
          : '/viajes';
      const res = await fetch(url);
      if (!res.ok) {
        throw new Error(`Error HTTP ${res.status}`);
      }
      const data = (await res.json()) as Viaje[];
      setViajes(data);
    } catch (err) {
      setViajesError(err instanceof Error ? err.message : 'No se pudieron cargar los viajes.');
    } finally {
      setViajesLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchViajes(estadoFilter);
  }, [estadoFilter, fetchViajes]);

  useEffect(() => {
    fetch('/api/python-files')
      .then((res) => res.json())
      .then((data: { files?: PythonFile[] }) => {
        if (data.files && data.files.length > 0) {
          setPythonFiles(data.files);
        }
      })
      .catch(() => {
        setPythonFiles([]);
      });
  }, []);

  const handleQuickStatusChange = async (id: number, nuevoEstado: Viaje['estado']) => {
    setBusyRowId(id);
    try {
      const res = await fetch(`/viajes/${id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ estado: nuevoEstado }),
      });
      if (res.ok) {
        await fetchViajes(estadoFilter);
      }
    } finally {
      setBusyRowId(null);
    }
  };

  const handleQuickDelete = async (id: number) => {
    setBusyRowId(id);
    try {
      const res = await fetch(`/viajes/${id}`, { method: 'DELETE' });
      if (res.ok) {
        await fetchViajes(estadoFilter);
      }
    } finally {
      setBusyRowId(null);
    }
  };

  const handleCopyFile = async (file: PythonFile) => {
    try {
      await navigator.clipboard.writeText(file.content);
      setCopiedFile(file.filename);
      setTimeout(() => setCopiedFile(null), 1800);
    } catch {
      // Clipboard API unavailable
    }
  };

  const handleDownloadFile = (file: PythonFile) => {
    const blob = new Blob([file.content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = file.filename;
    link.click();
    URL.revokeObjectURL(url);
  };

  const escapeCsvCell = (value: string | number): string => {
    const raw = String(value);
    const neutralized = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
    if (/[",\n\r]/.test(neutralized)) {
      return `"${neutralized.replace(/"/g, '""')}"`;
    }
    return neutralized;
  };

  const normalizedQuery = searchQuery.trim().toLowerCase();
  const filteredViajes = normalizedQuery
    ? viajes.filter(
        (v) =>
          v.unidad_asignada.toLowerCase().includes(normalizedQuery) ||
          v.destino.toLowerCase().includes(normalizedQuery)
      )
    : viajes;

  const handleDownloadCsv = () => {
    if (filteredViajes.length === 0) return;
    const headers = ['id', 'origen', 'destino', 'unidad_asignada', 'fecha_salida', 'estado'];
    const rows = filteredViajes.map((v) =>
      [
        escapeCsvCell(v.id),
        escapeCsvCell(v.origen),
        escapeCsvCell(v.destino),
        escapeCsvCell(v.unidad_asignada),
        escapeCsvCell(v.fecha_salida),
        escapeCsvCell(v.estado),
      ].join(',')
    );
    const csvContent = `\uFEFF${[headers.join(','), ...rows].join('\r\n')}`;
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    const slug = estadoFilter.toLowerCase().replace(/\s+/g, '-');
    link.href = url;
    link.download = `viajes-${slug}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const jumpToPostTester = () => {
    setOpenEndpoint('post-viajes');
    const el = document.getElementById('docs-endpoints');
    el?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const selectedPythonFile =
    pythonFiles.find((f) => f.filename === activeFile) ?? pythonFiles[0] ?? null;

  const estadoTone = (estado: Viaje['estado']) => {
    if (estado === 'Entregado') return 'text-emerald-700';
    if (estado === 'En ruta') return 'text-amber-700';
    return 'text-sky-700';
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      {/* Top Bar Contract: exactamente 3 zonas separadas por gap-8 */}
      <header className="sticky top-0 z-20 bg-white/95 backdrop-blur border-b border-slate-200">
        <div className="max-w-6xl mx-auto px-6 py-3.5 flex items-center justify-between gap-8">
          <a
            href="#docs-endpoints"
            className="font-display text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0"
          >
            Control Logístico API
          </a>

          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600">
            <a
              href="#docs-endpoints"
              className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0"
            >
              Endpoints
            </a>
            <a
              href="#pydantic-schemas"
              className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0"
            >
              Esquemas
            </a>
            <a
              href="#sqlite-data"
              className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0"
            >
              Registros SQLite
            </a>
            <a
              href="#python-source"
              className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0"
            >
              Código FastAPI
            </a>
          </nav>

          <div className="flex items-center shrink-0">
            <button
              type="button"
              onClick={jumpToPostTester}
              className="px-4 py-2 rounded-lg bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
            >
              Probar POST /viajes
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-6 py-10 space-y-12">
        {/* Encabezado OpenAPI */}
        <section className="space-y-4 pb-8 border-b border-slate-200">
          <div className="text-xs font-medium text-slate-500 flex flex-wrap items-center gap-2">
            <span>OpenAPI 3.1.0</span>
            <span aria-hidden="true">·</span>
            <span>FastAPI + Pydantic + SQLite</span>
            <span aria-hidden="true">·</span>
            <a
              href="/openapi.json"
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 text-slate-700 hover:text-slate-900 underline underline-offset-2"
            >
              /openapi.json
              <ExternalLink className="w-3 h-3" />
            </a>
          </div>

          <h1 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-slate-900 max-w-3xl [text-wrap:balance]">
            Documentación interactiva y consola de pruebas REST (/docs)
          </h1>

          <p className="text-base text-slate-600 max-w-3xl leading-relaxed">
            Servicio backend diseñado para intercambiar datos JSON con aplicaciones Android, iOS y clientes web externos. Ejecuta los cuatro endpoints REST en vivo contra SQLite o inspecciona el código fuente Python en{' '}
            <code className="font-mono text-sm text-slate-900">api-control-logistico/</code>.
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-2">
            <div className="border border-slate-200 bg-white rounded-xl p-4 space-y-1">
              <div className="text-xs font-medium text-slate-500">Validación de negocio</div>
              <div className="text-sm font-semibold text-slate-900">
                Destino obligatorio y estados cerrados
              </div>
              <p className="text-xs text-slate-600">
                Solo acepta Programado, En ruta o Entregado.
              </p>
            </div>
            <div className="border border-slate-200 bg-white rounded-xl p-4 space-y-1">
              <div className="text-xs font-medium text-slate-500">Códigos HTTP estándar</div>
              <div className="text-sm font-semibold text-slate-900 font-mono tabular-nums">
                201 · 200 · 400 · 404
              </div>
              <p className="text-xs text-slate-600">
                Respuestas JSON claras ante errores o IDs inexistentes.
              </p>
            </div>
            <div className="border border-slate-200 bg-white rounded-xl p-4 space-y-1">
              <div className="text-xs font-medium text-slate-500">Persistencia SQLite</div>
              <div className="text-sm font-semibold text-slate-900">
                Consultas parametrizadas
              </div>
              <p className="text-xs text-slate-600">
                Tabla viajes protegida contra inyección SQL.
              </p>
            </div>
          </div>
        </section>

        {/* Endpoints Interactivos (/docs) */}
        <section id="docs-endpoints" className="space-y-4 scroll-mt-20">
          <div className="flex flex-wrap items-baseline justify-between gap-4">
            <div>
              <h2 className="font-display text-xl font-bold text-slate-900">
                Endpoints REST de Viajes
              </h2>
              <p className="text-sm text-slate-600">
                Despliega cualquier operación para editar el JSON de entrada, probar reglas de error 400/404 y observar la respuesta real del servidor.
              </p>
            </div>
            <span className="text-xs font-mono text-slate-500">4 operaciones</span>
          </div>

          <div className="space-y-3">
            {ENDPOINTS.map((ep) => (
              <EndpointTester
                key={ep.id}
                method={ep.method}
                path={ep.path}
                summary={ep.summary}
                description={ep.description}
                isOpen={openEndpoint === ep.id}
                onToggle={() =>
                  setOpenEndpoint((prev) => (prev === ep.id ? '' : ep.id))
                }
                onMutated={() => fetchViajes(estadoFilter)}
              />
            ))}
          </div>
        </section>

        {/* Registros actuales en SQLite */}
        <section id="sqlite-data" className="space-y-4 scroll-mt-20">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <h2 className="font-display text-xl font-bold text-slate-900">
                Estado actual en SQLite (tabla viajes)
              </h2>
              <p className="text-sm text-slate-600">
                Datos persistidos en <code className="font-mono text-xs">logistica.db</code> sincronizados con las pruebas de la API.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Buscar unidad o destino..."
                  aria-label="Buscar por unidad asignada o destino"
                  className="w-56 sm:w-64 rounded-lg border border-slate-300 bg-white pl-8 pr-8 py-1.5 text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-slate-900"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    aria-label="Limpiar búsqueda"
                    className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 p-0.5"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
              <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg">
                {['Todos', 'Programado', 'En ruta', 'Entregado'].map((tab) => (
                  <button
                    key={tab}
                    type="button"
                    onClick={() => setEstadoFilter(tab)}
                    className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                      estadoFilter === tab
                        ? 'bg-white text-slate-900 shadow-sm'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {tab}
                  </button>
                ))}
              </div>
              <button
                type="button"
                onClick={handleDownloadCsv}
                disabled={viajesLoading || filteredViajes.length === 0}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-50 disabled:pointer-events-none transition-colors whitespace-nowrap shrink-0"
              >
                <Download className="w-3.5 h-3.5" />
                Descargar CSV
              </button>
              <button
                type="button"
                onClick={() => fetchViajes(estadoFilter)}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs font-medium text-slate-700 hover:bg-slate-100 transition-colors whitespace-nowrap shrink-0"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                Actualizar
              </button>
            </div>
          </div>

          <div className="border border-slate-200 bg-white rounded-xl overflow-hidden">
            {viajesLoading ? (
              <div className="p-6 space-y-3">
                {[1, 2, 3].map((row) => (
                  <div
                    key={row}
                    className="h-10 rounded-md bg-slate-100 animate-pulse"
                  />
                ))}
              </div>
            ) : viajesError ? (
              <div className="p-6 text-sm text-rose-700 bg-rose-50">
                {viajesError}
              </div>
            ) : filteredViajes.length === 0 ? (
              <div className="p-10 text-center space-y-3">
                <p className="text-sm font-medium text-slate-800">
                  {normalizedQuery
                    ? 'No hay viajes que coincidan con tu búsqueda.'
                    : 'No hay viajes registrados para el filtro seleccionado.'}
                </p>
                <p className="text-xs text-slate-500">
                  {normalizedQuery
                    ? 'Prueba con otro número de unidad asignada o ciudad de destino.'
                    : 'Usa el endpoint POST /viajes arriba para registrar un nuevo viaje.'}
                </p>
                {normalizedQuery ? (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    className="px-4 py-2 rounded-lg border border-slate-300 bg-white text-slate-800 text-xs font-semibold hover:bg-slate-100 transition-colors"
                  >
                    Limpiar búsqueda
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={jumpToPostTester}
                    className="px-4 py-2 rounded-lg bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800 transition-colors"
                  >
                    Registrar primer viaje
                  </button>
                )}
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                      <th className="py-3 px-4 font-mono">ID</th>
                      <th className="py-3 px-4">Origen</th>
                      <th className="py-3 px-4">Destino</th>
                      <th className="py-3 px-4">Unidad</th>
                      <th className="py-3 px-4">Fecha de salida</th>
                      <th className="py-3 px-4">Estado (PATCH)</th>
                      <th className="py-3 px-4 text-right">Acción</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 text-sm">
                    {filteredViajes.map((v) => (
                      <tr key={v.id} className="hover:bg-slate-50/80 transition-colors">
                        <td className="py-2.5 px-4 font-mono text-xs font-semibold text-slate-700 tabular-nums">
                          #{v.id}
                        </td>
                        <td className="py-2.5 px-4 text-slate-900">{v.origen}</td>
                        <td className="py-2.5 px-4 font-medium text-slate-900">{v.destino}</td>
                        <td className="py-2.5 px-4 font-mono text-xs text-slate-700">
                          {v.unidad_asignada}
                        </td>
                        <td className="py-2.5 px-4 font-mono text-xs text-slate-600 tabular-nums">
                          {v.fecha_salida}
                        </td>
                        <td className="py-2.5 px-4">
                          <select
                            aria-label={`Cambiar estado del viaje ${v.id}`}
                            value={v.estado}
                            disabled={busyRowId === v.id}
                            onChange={(e) =>
                              handleQuickStatusChange(v.id, e.target.value as Viaje['estado'])
                            }
                            className={`rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-slate-900 ${estadoTone(
                              v.estado
                            )}`}
                          >
                            {ESTADO_OPTIONS.map((opt) => (
                              <option key={opt} value={opt} className="text-slate-900">
                                {opt}
                              </option>
                            ))}
                          </select>
                        </td>
                        <td className="py-2.5 px-4 text-right">
                          <button
                            type="button"
                            disabled={busyRowId === v.id}
                            onClick={() => handleQuickDelete(v.id)}
                            title={`Eliminar viaje ${v.id}`}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-medium text-rose-700 hover:bg-rose-50 transition-colors disabled:opacity-50 whitespace-nowrap"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            Cancelar
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </section>

        {/* Esquemas Pydantic */}
        <section id="pydantic-schemas" className="space-y-4 scroll-mt-20">
          <div>
            <h2 className="font-display text-xl font-bold text-slate-900">
              Esquemas de validación Pydantic (schemas.py)
            </h2>
            <p className="text-sm text-slate-600">
              Modelos estrictos heredados de BaseModel para entrada, actualización parcial y respuesta JSON.
            </p>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            {PYDANTIC_SCHEMAS.map((schema) => (
              <div
                key={schema.name}
                className="border border-slate-200 bg-white rounded-xl p-5 space-y-4"
              >
                <div className="border-b border-slate-100 pb-3">
                  <div className="font-mono text-sm font-semibold text-slate-900">
                    {schema.name}
                  </div>
                  <div className="text-xs text-slate-500 mt-0.5">{schema.subtitle}</div>
                </div>
                <dl className="space-y-2.5">
                  {schema.fields.map((field) => (
                    <div key={field.name} className="space-y-0.5">
                      <dt className="flex items-center justify-between gap-2 text-xs font-mono">
                        <span className="font-semibold text-slate-900">{field.name}</span>
                        <span className="text-slate-500">{field.type}</span>
                      </dt>
                      <dd className="text-xs text-slate-600">{field.rule}</dd>
                    </div>
                  ))}
                </dl>
              </div>
            ))}
          </div>
        </section>

        {/* Código Fuente Python FastAPI */}
        <section id="python-source" className="space-y-4 scroll-mt-20">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <h2 className="font-display text-xl font-bold text-slate-900">
                Proyecto Python FastAPI (api-control-logistico/)
              </h2>
              <p className="text-sm text-slate-600">
                Archivos listos para ejecutar localmente con{' '}
                <code className="font-mono text-xs text-slate-900">uvicorn main:app --reload</code> y abrir{' '}
                <code className="font-mono text-xs text-slate-900">http://127.0.0.1:8000/docs</code>.
              </p>
            </div>
          </div>

          <div className="border border-slate-200 bg-white rounded-xl overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 border-b border-slate-200 bg-slate-50">
              <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-200/70 rounded-lg">
                {pythonFiles.map((file) => (
                  <button
                    key={file.filename}
                    type="button"
                    onClick={() => setActiveFile(file.filename)}
                    className={`px-3 py-1.5 text-xs font-mono font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                      selectedPythonFile?.filename === file.filename
                        ? 'bg-white text-slate-900 shadow-sm'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {file.filename}
                  </button>
                ))}
              </div>

              {selectedPythonFile && (
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => handleCopyFile(selectedPythonFile)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-slate-300 bg-white text-xs font-medium text-slate-700 hover:bg-slate-100 transition-colors whitespace-nowrap"
                  >
                    {copiedFile === selectedPythonFile.filename ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-emerald-700" />
                        Copiado
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" />
                        Copiar
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDownloadFile(selectedPythonFile)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-slate-300 bg-white text-xs font-medium text-slate-700 hover:bg-slate-100 transition-colors whitespace-nowrap"
                  >
                    <Download className="w-3.5 h-3.5" />
                    Descargar
                  </button>
                </div>
              )}
            </div>

            {selectedPythonFile ? (
              <div>
                <div className="px-4 py-2 border-b border-slate-200 text-xs text-slate-600 bg-white">
                  {selectedPythonFile.description}
                </div>
                <pre className="p-4 bg-slate-950 text-slate-100 font-mono text-xs overflow-x-auto leading-relaxed max-h-[460px]">
                  {selectedPythonFile.content}
                </pre>
              </div>
            ) : (
              <div className="p-6 text-sm text-slate-500">
                Cargando archivos de api-control-logistico/...
              </div>
            )}
          </div>
        </section>
      </main>

      <footer className="border-t border-slate-200 bg-white mt-12">
        <div className="max-w-6xl mx-auto px-6 py-5 flex flex-wrap items-center justify-between gap-4 text-xs text-slate-500">
          <span>API Control Logístico · Servicio REST JSON con FastAPI, Pydantic y SQLite</span>
          <span className="font-mono">uvicorn main:app --reload</span>
        </div>
      </footer>
    </div>
  );
}
