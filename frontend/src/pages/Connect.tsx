import { useState, useEffect, useRef } from 'react';
import { waQR, waDisconnect, WAStatus } from '../api/index.ts';

export default function Connect() {
  const [qr, setQr] = useState<string | null>(null);
  const [status, setStatus] = useState<WAStatus>('disconnected');
  const [phone, setPhone] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [disconnecting, setDisconnecting] = useState(false);
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);

  async function poll() {
    try {
      const res = await waQR();
      setStatus(res.data.status as WAStatus);
      setQr(res.data.qr);
      if (res.data.phone) setPhone(res.data.phone);
      if (res.data.status === 'connected') setPhone(res.data.phone ?? null);
    } catch {
      // silent
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    poll();
    intervalRef.current = setInterval(poll, 3000);
    return () => {
      if (intervalRef.current) clearInterval(intervalRef.current);
    };
  }, []);

  async function handleDisconnect() {
    setDisconnecting(true);
    try {
      await waDisconnect();
      setStatus('disconnected');
      setQr(null);
      setPhone(null);
      // Restart polling to get new QR
      poll();
    } catch {
      // silent
    } finally {
      setDisconnecting(false);
    }
  }

  const statusConfig: Record<WAStatus, { label: string; color: string; dot: string }> = {
    connected: {
      label: 'Conectado',
      color: 'text-emerald-400',
      dot: 'bg-emerald-500',
    },
    connecting: {
      label: 'Aguardando scan do QR code',
      color: 'text-yellow-400',
      dot: 'bg-yellow-500 animate-pulse',
    },
    disconnected: {
      label: 'Desconectado',
      color: 'text-red-400',
      dot: 'bg-red-500',
    },
  };

  const cfg = statusConfig[status];

  return (
    <div className="max-w-2xl mx-auto">
      <div className="mb-8">
        <h1 className="text-2xl font-bold text-white">Conectar WhatsApp</h1>
        <p className="text-gray-500 text-sm mt-1">Vincule seu número para enviar mensagens</p>
      </div>

      {/* Status bar */}
      <div className="flex items-center gap-2 mb-8 bg-gray-900 border border-gray-800 rounded-xl px-5 py-4">
        <span className={`w-2.5 h-2.5 rounded-full flex-shrink-0 ${cfg.dot}`} />
        <span className={`text-sm font-medium ${cfg.color}`}>{cfg.label}</span>
        {phone && status === 'connected' && (
          <span className="text-gray-500 text-sm ml-1">— +{phone}</span>
        )}
      </div>

      {/* Main card */}
      <div className="bg-gray-900 border border-gray-800 rounded-2xl p-8">
        {loading ? (
          <div className="flex flex-col items-center gap-4 py-10">
            <svg className="w-8 h-8 animate-spin text-emerald-500" fill="none" viewBox="0 0 24 24">
              <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
              <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
            </svg>
            <p className="text-gray-500 text-sm">Iniciando conexão...</p>
          </div>
        ) : status === 'connected' ? (
          /* Connected state */
          <div className="flex flex-col items-center py-6">
            <div className="w-20 h-20 bg-emerald-500/10 rounded-full flex items-center justify-center mb-4">
              <svg className="w-10 h-10 text-emerald-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M5 13l4 4L19 7" />
              </svg>
            </div>
            <h2 className="text-xl font-semibold text-white mb-1">WhatsApp conectado!</h2>
            {phone && (
              <p className="text-gray-400 text-sm mb-6">Número: +{phone}</p>
            )}
            <button
              onClick={handleDisconnect}
              disabled={disconnecting}
              className="flex items-center gap-2 px-5 py-2.5 bg-gray-800 hover:bg-red-500/10 hover:text-red-400 text-gray-400 border border-gray-700 hover:border-red-500/30 rounded-lg text-sm font-medium transition-colors disabled:opacity-50"
            >
              {disconnecting ? (
                <svg className="w-4 h-4 animate-spin" fill="none" viewBox="0 0 24 24">
                  <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                  <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                </svg>
              ) : (
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5}
                    d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1" />
                </svg>
              )}
              Desconectar / Trocar número
            </button>
          </div>
        ) : (
          /* QR Code state */
          <div className="flex flex-col items-center">
            <div className="mb-6 bg-white p-4 rounded-2xl w-72 h-72 flex items-center justify-center">
              {qr ? (
                <img src={qr} alt="QR Code WhatsApp" className="w-full h-full object-contain" />
              ) : (
                <div className="flex flex-col items-center gap-3 text-gray-400">
                  <svg className="w-8 h-8 animate-spin text-gray-600" fill="none" viewBox="0 0 24 24">
                    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                    <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                  </svg>
                  <p className="text-xs text-gray-500">Gerando QR code...</p>
                </div>
              )}
            </div>

            <div className="text-center max-w-sm">
              <h2 className="text-base font-semibold text-white mb-3">
                Escaneie o código QR
              </h2>
              <ol className="text-sm text-gray-400 space-y-1.5 text-left list-none">
                <li className="flex items-start gap-2">
                  <span className="text-emerald-500 font-semibold mt-0.5">1.</span>
                  Abra o WhatsApp no seu celular
                </li>
                <li className="flex items-start gap-2">
                  <span className="text-emerald-500 font-semibold mt-0.5">2.</span>
                  Toque em <strong className="text-gray-300">Dispositivos vinculados</strong>
                </li>
                <li className="flex items-start gap-2">
                  <span className="text-emerald-500 font-semibold mt-0.5">3.</span>
                  Toque em <strong className="text-gray-300">Vincular um dispositivo</strong>
                </li>
                <li className="flex items-start gap-2">
                  <span className="text-emerald-500 font-semibold mt-0.5">4.</span>
                  Aponte a câmera para o código acima
                </li>
              </ol>
              <p className="text-xs text-gray-600 mt-4">
                O QR code atualiza automaticamente a cada 60 segundos
              </p>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
