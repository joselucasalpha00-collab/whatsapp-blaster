import { useState, useEffect } from 'react';
import { msgHistory, msgBatch, BatchSummary, MessageLog } from '../api/index.ts';

function formatTs(ts: number): string {
  if (!ts) return '—';
  return new Date(ts * 1000).toLocaleString('pt-BR', {
    day: '2-digit', month: '2-digit', year: 'numeric',
    hour: '2-digit', minute: '2-digit',
  });
}

function StatusBadge({ status }: { status: 'sent' | 'error' | 'pending' }) {
  const map = {
    sent: 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20',
    error: 'bg-red-500/10 text-red-400 border-red-500/20',
    pending: 'bg-yellow-500/10 text-yellow-400 border-yellow-500/20',
  };
  const labels = { sent: 'Enviado', error: 'Erro', pending: 'Pendente' };
  return (
    <span className={`inline-flex items-center px-2 py-0.5 rounded-md text-xs border font-medium ${map[status]}`}>
      {labels[status]}
    </span>
  );
}

export default function Historico() {
  const [history, setHistory] = useState<BatchSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedBatch, setSelectedBatch] = useState<string | null>(null);
  const [batchLogs, setBatchLogs] = useState<MessageLog[]>([]);
  const [batchLoading, setBatchLoading] = useState(false);

  useEffect(() => {
    msgHistory()
      .then(r => setHistory(r.data.history))
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  async function openBatch(batchId: string) {
    if (selectedBatch === batchId) {
      setSelectedBatch(null);
      return;
    }
    setSelectedBatch(batchId);
    setBatchLoading(true);
    try {
      const res = await msgBatch(batchId);
      setBatchLogs(res.data.logs);
    } catch {
      setBatchLogs([]);
    } finally {
      setBatchLoading(false);
    }
  }

  return (
    <div className="max-w-5xl mx-auto">
      <div className="mb-8">
        <h1 className="text-2xl font-bold text-white">Histórico</h1>
        <p className="text-gray-500 text-sm mt-1">Todos os disparos realizados</p>
      </div>

      {loading ? (
        <div className="flex items-center gap-2 text-gray-500">
          <svg className="w-4 h-4 animate-spin" fill="none" viewBox="0 0 24 24">
            <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
            <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
          </svg>
          Carregando...
        </div>
      ) : history.length === 0 ? (
        <div className="bg-gray-900 border border-gray-800 rounded-xl px-6 py-16 text-center">
          <svg className="w-10 h-10 text-gray-700 mx-auto mb-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5}
              d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2" />
          </svg>
          <p className="text-gray-600">Nenhum disparo realizado ainda</p>
        </div>
      ) : (
        <div className="bg-gray-900 border border-gray-800 rounded-xl overflow-hidden">
          {/* Table header */}
          <div className="grid grid-cols-[1fr_auto_auto_auto_auto] gap-4 px-6 py-3 border-b border-gray-800 text-xs font-medium text-gray-500 uppercase tracking-wider">
            <span>Lote</span>
            <span className="text-right">Total</span>
            <span className="text-right">Enviados</span>
            <span className="text-right">Erros</span>
            <span className="text-right">Data</span>
          </div>

          {history.map(batch => (
            <div key={batch.batchId}>
              {/* Batch row */}
              <button
                onClick={() => openBatch(batch.batchId)}
                className="w-full grid grid-cols-[1fr_auto_auto_auto_auto] gap-4 px-6 py-4 border-b border-gray-800 hover:bg-gray-800/50 transition-colors text-left"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <svg
                    className={`w-3.5 h-3.5 text-gray-600 flex-shrink-0 transition-transform ${
                      selectedBatch === batch.batchId ? 'rotate-90' : ''
                    }`}
                    fill="none" stroke="currentColor" viewBox="0 0 24 24"
                  >
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
                  </svg>
                  <span className="font-mono text-sm text-gray-400 truncate">
                    {batch.batchId.slice(0, 8)}…
                  </span>
                  {batch.pending > 0 && (
                    <span className="text-xs text-yellow-400 bg-yellow-500/10 border border-yellow-500/20 px-1.5 py-0.5 rounded">
                      em andamento
                    </span>
                  )}
                </div>
                <span className="text-sm text-gray-400 text-right">{batch.total}</span>
                <span className="text-sm text-emerald-400 text-right">{batch.sent}</span>
                <span className={`text-sm text-right ${batch.errors > 0 ? 'text-red-400' : 'text-gray-600'}`}>
                  {batch.errors}
                </span>
                <span className="text-sm text-gray-500 text-right whitespace-nowrap">
                  {formatTs(batch.sentAt)}
                </span>
              </button>

              {/* Expanded detail */}
              {selectedBatch === batch.batchId && (
                <div className="bg-gray-950 border-b border-gray-800">
                  {batchLoading ? (
                    <div className="flex items-center gap-2 px-8 py-6 text-gray-500 text-sm">
                      <svg className="w-4 h-4 animate-spin" fill="none" viewBox="0 0 24 24">
                        <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                        <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                      </svg>
                      Carregando detalhes...
                    </div>
                  ) : (
                    <div className="divide-y divide-gray-800/60">
                      {batchLogs.map(log => (
                        <div key={log.id} className="px-8 py-3 flex items-start gap-4">
                          <StatusBadge status={log.status} />
                          <div className="flex-1 min-w-0">
                            <p className="text-sm text-gray-300 font-mono">+{log.phone}</p>
                            <p className="text-xs text-gray-600 mt-0.5 truncate">{log.message.slice(0, 80)}{log.message.length > 80 ? '…' : ''}</p>
                            {log.error && (
                              <p className="text-xs text-red-400 mt-0.5">{log.error}</p>
                            )}
                          </div>
                          <span className="text-xs text-gray-600 whitespace-nowrap flex-shrink-0">
                            {formatTs(log.sentAt)}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
