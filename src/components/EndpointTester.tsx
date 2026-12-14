import { useState } from 'react';
import { ChevronDown, ChevronRight, Play, RotateCcw } from 'lucide-react';

export type HttpMethod = 'POST' | 'GET' | 'PATCH' | 'DELETE';

export interface ExecutionResult {
  status: number;
  statusText: string;
  durationMs: number;
  url: string;
  method: HttpMethod;
  body: unknown;
}

interface EndpointTesterProps {
  method: HttpMethod;
  path: string;
  summary: string;
  description: string;
  isOpen: boolean;
  onToggle: () => void;
  onMutated: () => void;
}

const METHOD_STYLES: Record<HttpMethod, string> = {
  POST: 'bg-emerald-700 text-white',
  GET: 'bg-sky-700 text-white',
  PATCH: 'bg-amber-700 text-white',
  DELETE: 'bg-rose-700 text-white',
};

const VALID_POST_JSON = JSON.stringify(
  {
    origen: 'Tijuana, BC',
    destino: 'Hermosillo, SON',
    unidad_asignada: 'TR-512',
    fecha_salida: '2026-12-18T09:00:00',
    estado: 'Programado',
  },
  null,
  2
);

const NO_DESTINO_POST_JSON = JSON.stringify(
  {
    origen: 'Tijuana, BC',
    destino: '',
    unidad_asignada: 'TR-512',
    fecha_salida: '2026-12-18T09:00:00',
    estado: 'Programado',
  },
  null,
  2
);

const INVALID_STATE_POST_JSON = JSON.stringify(
  {
    origen: 'Tijuana, BC',
    destino: 'Hermosillo, SON',
    unidad_asignada: 'TR-512',
    fecha_salida: '2026-12-18T09:00:00',
    estado: 'Cancelado',
  },
  null,
  2
);

export function EndpointTester({
  method,
  path,
  summary,
  description,
  isOpen,
  onToggle,
  onMutated,
}: EndpointTesterProps) {
  const [postBody, setPostBody] = useState<string>(VALID_POST_JSON);
  const [getEstado, setGetEstado] = useState<string>('');
  const [patchId, setPatchId] = useState<string>('1');
  const [patchBody, setPatchBody] = useState<string>(
    JSON.stringify({ estado: 'En ruta' }, null, 2)
  );
  const [deleteId, setDeleteId] = useState<string>('1');
  const [loading, setLoading] = useState<boolean>(false);
  const [result, setResult] = useState<ExecutionResult | null>(null);
  const [clientError, setClientError] = useState<string | null>(null);

  const buildCurlPreview = (): string => {
    const origin = typeof window !== 'undefined' ? window.location.origin : 'http://127.0.0.1:8000';
    if (method === 'POST') {
      return `curl -X POST "${origin}/viajes" -H "Content-Type: application/json" -d '${postBody.replace(/\s+/g, ' ')}'`;
    }
    if (method === 'GET') {
      const q = getEstado.trim() ? `?estado=${encodeURIComponent(getEstado.trim())}` : '';
      return `curl -X GET "${origin}/viajes${q}"`;
    }
    if (method === 'PATCH') {
      return `curl -X PATCH "${origin}/viajes/${patchId.trim() || '1'}" -H "Content-Type: application/json" -d '${patchBody.replace(/\s+/g, ' ')}'`;
    }
    return `curl -X DELETE "${origin}/viajes/${deleteId.trim() || '1'}"`;
  };

  const executeRequest = async () => {
    setLoading(true);
    setClientError(null);
    const start = performance.now();

    try {
      let targetUrl = '/viajes';
      const init: RequestInit = { method };

      if (method === 'POST') {
        init.headers = { 'Content-Type': 'application/json' };
        init.body = postBody;
      } else if (method === 'GET') {
        if (getEstado.trim()) {
          targetUrl = `/viajes?estado=${encodeURIComponent(getEstado.trim())}`;
        }
      } else if (method === 'PATCH') {
        targetUrl = `/viajes/${encodeURIComponent(patchId.trim() || '1')}`;
        init.headers = { 'Content-Type': 'application/json' };
        init.body = patchBody;
      } else if (method === 'DELETE') {
        targetUrl = `/viajes/${encodeURIComponent(deleteId.trim() || '1')}`;
      }

      const response = await fetch(targetUrl, init);
      const durationMs = Math.round(performance.now() - start);
      let parsedBody: unknown;
      const text = await response.text();
      try {
        parsedBody = text ? JSON.parse(text) : null;
      } catch {
        parsedBody = text;
      }

      setResult({
        status: response.status,
        statusText: response.statusText,
        durationMs,
        url: targetUrl,
        method,
        body: parsedBody,
      });

      if (response.ok && method !== 'GET') {
        onMutated();
      }
    } catch (err) {
      setClientError(err instanceof Error ? err.message : 'Error de red al ejecutar la solicitud.');
    } finally {
      setLoading(false);
    }
  };

  const getStatusBadgeClasses = (status: number) => {
    if (status >= 200 && status < 300) {
      return 'bg-emerald-50 text-emerald-800 border-emerald-200';
    }
    if (status === 404) {
      return 'bg-amber-50 text-amber-800 border-amber-200';
    }
    return 'bg-rose-50 text-rose-800 border-rose-200';
  };

  return (
    <div className="border border-slate-200 bg-white rounded-xl overflow-hidden transition-colors">
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={isOpen}
        className="w-full flex items-center justify-between gap-4 px-5 py-3.5 text-left hover:bg-slate-50 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900 focus-visible:ring-inset"
      >
        <div className="flex items-center gap-3.5 min-w-0">
          <span
            className={`inline-flex items-center justify-center w-20 py-1 rounded-md text-xs font-mono font-semibold tracking-wide shrink-0 ${METHOD_STYLES[method]}`}
          >
            {method}
          </span>
          <span className="font-mono text-sm font-semibold text-slate-900 whitespace-nowrap shrink-0">
            {path}
          </span>
          <span className="text-sm text-slate-600 truncate hidden sm:inline">
            {summary}
          </span>
        </div>
        <div className="flex items-center gap-3 shrink-0 text-slate-500">
          <span className="text-xs font-medium whitespace-nowrap hidden md:inline">
            {isOpen ? 'Ocultar' : 'Probar'}
          </span>
          {isOpen ? <ChevronDown className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
        </div>
      </button>

      {isOpen && (
        <div className="border-t border-slate-200 px-5 py-5 bg-slate-50/60 space-y-5">
          <p className="text-sm text-slate-700 leading-relaxed">{description}</p>

          {method === 'POST' && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label
                  htmlFor="post-body-editor"
                  className="text-xs font-semibold text-slate-800"
                >
                  Cuerpo JSON (ViajeCrear)
                </label>
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setPostBody(VALID_POST_JSON)}
                    className="px-2.5 py-1 text-xs font-medium rounded-md border border-slate-300 bg-white text-slate-700 hover:bg-slate-100 transition-colors whitespace-nowrap shrink-0"
                  >
                    Válido (201)
                  </button>
                  <button
                    type="button"
                    onClick={() => setPostBody(NO_DESTINO_POST_JSON)}
                    className="px-2.5 py-1 text-xs font-medium rounded-md border border-slate-300 bg-white text-slate-700 hover:bg-slate-100 transition-colors whitespace-nowrap shrink-0"
                  >
                    Sin destino (400)
                  </button>
                  <button
                    type="button"
                    onClick={() => setPostBody(INVALID_STATE_POST_JSON)}
                    className="px-2.5 py-1 text-xs font-medium rounded-md border border-slate-300 bg-white text-slate-700 hover:bg-slate-100 transition-colors whitespace-nowrap shrink-0"
                  >
                    Estado inválido (400)
                  </button>
                </div>
              </div>
              <textarea
                id="post-body-editor"
                value={postBody}
                onChange={(e) => setPostBody(e.target.value)}
                rows={8}
                spellCheck={false}
                className="w-full rounded-lg border border-slate-300 bg-slate-950 text-slate-100 font-mono text-xs p-3.5 leading-relaxed focus:outline-none focus:ring-2 focus:ring-slate-900"
              />
            </div>
          )}

          {method === 'GET' && (
            <div className="space-y-2.5">
              <label
                htmlFor="get-estado-input"
                className="block text-xs font-semibold text-slate-800"
              >
                Parámetro query opcional: estado
              </label>
              <div className="flex flex-wrap items-center gap-2">
                <input
                  id="get-estado-input"
                  type="text"
                  value={getEstado}
                  onChange={(e) => setGetEstado(e.target.value)}
                  placeholder="Todos los viajes (vacío) o Programado / En ruta / Entregado"
                  className="flex-1 min-w-[240px] rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-mono text-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900"
                />
                <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-200/70 rounded-lg">
                  {[
                    { label: 'Todos', val: '' },
                    { label: 'Programado', val: 'Programado' },
                    { label: 'En ruta', val: 'En ruta' },
                    { label: 'Entregado', val: 'Entregado' },
                    { label: 'Inválido (400)', val: 'Cancelado' },
                  ].map((opt) => (
                    <button
                      key={opt.label}
                      type="button"
                      onClick={() => setGetEstado(opt.val)}
                      className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                        getEstado === opt.val
                          ? 'bg-white text-slate-900 shadow-sm'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          {method === 'PATCH' && (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="space-y-2">
                <label
                  htmlFor="patch-id-input"
                  className="block text-xs font-semibold text-slate-800"
                >
                  Parámetro ruta: id
                </label>
                <input
                  id="patch-id-input"
                  type="text"
                  value={patchId}
                  onChange={(e) => setPatchId(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-mono text-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900"
                />
                <div className="flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    onClick={() => setPatchId('1')}
                    className="px-2 py-1 text-xs rounded border border-slate-300 bg-white text-slate-700 hover:bg-slate-100 whitespace-nowrap"
                  >
                    ID 1
                  </button>
                  <button
                    type="button"
                    onClick={() => setPatchId('9999')}
                    className="px-2 py-1 text-xs rounded border border-slate-300 bg-white text-slate-700 hover:bg-slate-100 whitespace-nowrap"
                  >
                    Inexistente 9999 (404)
                  </button>
                </div>
              </div>
              <div className="md:col-span-2 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label
                    htmlFor="patch-body-editor"
                    className="text-xs font-semibold text-slate-800"
                  >
                    Cuerpo JSON (ViajeActualizar)
                  </label>
                  <div className="flex flex-wrap gap-1.5">
                    {['Programado', 'En ruta', 'Entregado', 'Demorado'].map((st) => (
                      <button
                        key={st}
                        type="button"
                        onClick={() => setPatchBody(JSON.stringify({ estado: st }, null, 2))}
                        className="px-2 py-1 text-xs rounded border border-slate-300 bg-white text-slate-700 hover:bg-slate-100 whitespace-nowrap"
                      >
                        {st === 'Demorado' ? 'Inválido (400)' : st}
                      </button>
                    ))}
                  </div>
                </div>
                <textarea
                  id="patch-body-editor"
                  value={patchBody}
                  onChange={(e) => setPatchBody(e.target.value)}
                  rows={4}
                  spellCheck={false}
                  className="w-full rounded-lg border border-slate-300 bg-slate-950 text-slate-100 font-mono text-xs p-3 leading-relaxed focus:outline-none focus:ring-2 focus:ring-slate-900"
                />
              </div>
            </div>
          )}

          {method === 'DELETE' && (
            <div className="space-y-2">
              <label
                htmlFor="delete-id-input"
                className="block text-xs font-semibold text-slate-800"
              >
                Parámetro ruta: id
              </label>
              <div className="flex flex-wrap items-center gap-2">
                <input
                  id="delete-id-input"
                  type="text"
                  value={deleteId}
                  onChange={(e) => setDeleteId(e.target.value)}
                  className="w-48 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-mono text-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900"
                />
                <button
                  type="button"
                  onClick={() => setDeleteId('9999')}
                  className="px-2.5 py-2 text-xs font-medium rounded-lg border border-slate-300 bg-white text-slate-700 hover:bg-slate-100 whitespace-nowrap"
                >
                  Probar ID inexistente 9999 (404)
                </button>
              </div>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={executeRequest}
                disabled={loading}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
              >
                <Play className="w-3.5 h-3.5" />
                {loading ? 'Ejecutando...' : 'Ejecutar solicitud'}
              </button>
              {result && (
                <button
                  type="button"
                  onClick={() => setResult(null)}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 bg-white text-slate-700 text-xs font-medium hover:bg-slate-100 transition-colors whitespace-nowrap shrink-0"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  Limpiar
                </button>
              )}
            </div>
            <div className="text-xs font-mono text-slate-500 truncate max-w-full">
              {buildCurlPreview()}
            </div>
          </div>

          {clientError && (
            <div className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-800">
              {clientError}
            </div>
          )}

          {result && (
            <div className="space-y-2 pt-2 border-t border-slate-200">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="flex items-center gap-2.5">
                  <span className="font-semibold text-slate-700">Respuesta del servidor:</span>
                  <span
                    className={`inline-flex items-center px-2.5 py-0.5 rounded-md border font-mono font-semibold tabular-nums ${getStatusBadgeClasses(
                      result.status
                    )}`}
                  >
                    HTTP {result.status} {result.statusText}
                  </span>
                </div>
                <span className="font-mono text-slate-500 tabular-nums">
                  {result.method} {result.url} · {result.durationMs} ms
                </span>
              </div>
              <pre className="rounded-lg border border-slate-200 bg-slate-950 text-slate-100 font-mono text-xs p-4 overflow-x-auto leading-relaxed">
                {JSON.stringify(result.body, null, 2)}
              </pre>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
