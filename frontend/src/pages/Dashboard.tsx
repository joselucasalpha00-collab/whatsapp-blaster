import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { waStatus, msgStats, msgHistory, WAStatus, BatchSummary } from '../api/index.ts';

function StatusDot({ status }: { status: WAStatus }) {
  const map = {
    connected: 'bg-emerald-500',
    connecting: 'bg-yellow-500',
    disconnected: 'bg-red-500',
  };
  return (
    <span className={`inline-block w-2.5 h-2.5 rounded-full ${map[status]} ${status === 'connecting' ? 'animate-pulse' : ''}`} />
  );
}

function StatCard({ label, value, sub }: { label: string; value: string | number; sub?: string }) {
  return (
    <div className="bg-gray-900 border border-gray-800 rounded-xl p-5">
      <p className="text-sm text-gray-500 mb-1">{label}</p>
      <p className="text-3xl font-bold text-white">{value}</p>
      {sub && <p className="text-xs text-gray-600 mt-1">{sub}</p>}
    </div>
  );
}

function formatTs(ts: number): string {
  if (!ts) return '—';
  return new Date(ts * 1000).toLocaleString('pt-BR', {
    day: '2-digit', month: '2-digit', year: 'numeric',
    hour: '2-digit', minute: '2-digit',
  });
}

export default function Dashboard() {
  const [waState, setWaState] = useState<{ status: WAStatus; phone: string | null }>({
    status: 'disconnected',
    phone: null,
  });
  const [stats, setStats] = useState({ today: 0, month: 0 });
  const [history, setHistory] = useState<BatchSummary[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function load() {
      try {
        const [s, st, h] = await Promise.all([
          waStatus(),
          msgStats(),
          msgHistory(),
        ]);
        setWaState(s.data);
        setStats(st.data);
        setHistory(h.data.history.slice(0, 5));
      } catch {
        // silent
      } finally {
        setLoading(false);
      }
    }
    load();
  }, []);

  const waLabel: Record<WAStatus, string> = {
    connected: 'Conectado',
    connecting: 'Aguardando scan',
    disconnected: 'Desconectado',
  };

  return (
    <div className="max-w-5xl mx-auto">
      <div className="mb-8">
        <h1 className="text-2xl font-bold text-white">Dashboard</h1>
        <p className="text-gray-500 text-sm mt-1">Visão geral do sistema</p>
      </div>

      {loading ? (
        <div className="flex items-center gap-2 text-gray-500">
          <svg className="w-4 h-4 animate-spin" fill="none" viewBox="0 0 24 24">
            <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
            <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
          </svg>
          Carregando...
        </div>
      ) : (
        <>
          {/* Status + Stats */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-8">
            {/* WhatsApp status card */}
            <div className="bg-gray-900 border border-gray-800 rounded-xl p-5">
              <p className="text-sm text-gray-500 mb-3">WhatsApp</p>
              <div className="flex items-center gap-2 mb-1">
                <StatusDot status={waState.status} />
                <span className="text-lg font-semibold text-white">{waLabel[waState.status]}</span>
              </div>
              {waState.phone && (
                <p className="text-xs text-gray-500">+{waState.phone}</p>
              )}
              {waState.status === 'disconnected' && (
                <Link
                  to="/connect"
                  className="inline-block mt-3 text-xs text-emerald-400 hover:text-emerald-300 transition-colors"
                >
                  Conectar agora →
                </Link>
              )}
            </div>

            <StatCard
              label="Mensagens hoje"
              value={stats.today.toLocaleString('pt-BR')}
              sub="apenas enviadas com sucesso"
            />
            <StatCard
              label="Mensagens este mês"
              value={stats.month.toLocaleString('pt-BR')}
              sub="apenas enviadas com sucesso"
            />
          </div>

          {/* Recent history */}
          <div className="bg-gray-900 border border-gray-800 rounded-xl">
            <div className="flex items-center justify-between px-6 py-4 border-b border-gray-800">
              <h2 className="font-semibold text-white">Últimos disparos</h2>
              <Link to="/historico" className="text-xs text-emerald-400 hover:text-emerald-300 transition-colors">
                Ver todos →
              </Link>
            </div>

            {history.length === 0 ? (
              <div className="px-6 py-10 text-center text-gray-600 text-sm">
                Nenhum disparo realizado ainda.{' '}
                <Link to="/disparos" className="text-emerald-400 hover:underline">
                  Criar primeiro disparo
                </Link>
              </div>
            ) : (
              <div className="divide-y divide-gray-800">
                {history.map(batch => (
                  <div key={batch.batchId} className="px-6 py-4 flex items-center justify-between">
                    <div>
                      <p className="text-sm text-white font-mono truncate max-w-[200px]">
                        {batch.batchId.slice(0, 8)}…
                      </p>
                      <p className="text-xs text-gray-500 mt-0.5">{formatTs(batch.sentAt)}</p>
                    </div>
                    <div className="flex items-center gap-4 text-sm">
                      <span className="text-emerald-400">{batch.sent} enviadas</span>
                      {batch.errors > 0 && (
                        <span className="text-red-400">{batch.errors} erros</span>
                      )}
                      <span className="text-gray-600">/ {batch.total} total</span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}
