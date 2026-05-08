import { useState, useEffect, useRef, ChangeEvent } from 'react';
import { Contact, msgSend, msgProgress, msgParseCSV, waStatus } from '../api/index.ts';

type InputTab = 'manual' | 'csv';

function parseManualContacts(raw: string): Contact[] {
  return raw
    .split(/[\n,]+/)
    .map(s => s.trim())
    .filter(Boolean)
    .map(phone => ({ phone: phone.replace(/\D/g, '') }))
    .filter(c => c.phone.length >= 8);
}

function applyVars(template: string, contact: Contact): string {
  return template
    .replace(/\{nome\}/gi, contact.nome ?? '')
    .replace(/\{empresa\}/gi, contact.empresa ?? '');
}

export default function Disparos() {
  const [tab, setTab] = useState<InputTab>('manual');
  const [manualText, setManualText] = useState('');
  const [csvContacts, setCsvContacts] = useState<Contact[]>([]);
  const [message, setMessage] = useState('');
  const [delayMin, setDelayMin] = useState(3);
  const [delayMax, setDelayMax] = useState(8);
  const [waConnected, setWaConnected] = useState(false);
  const [csvLoading, setCsvLoading] = useState(false);

  // Send state
  const [sending, setSending] = useState(false);
  const [done, setDone] = useState(false);
  const [batchId, setBatchId] = useState<string | null>(null);
  const [progress, setProgress] = useState({ sent: 0, total: 0, errors: 0 });
  const [sendError, setSendError] = useState('');
  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => {
    waStatus().then(r => setWaConnected(r.data.status === 'connected')).catch(() => {});
  }, []);

  useEffect(() => {
    if (!batchId || done) return;
    pollRef.current = setInterval(async () => {
      try {
        const res = await msgProgress(batchId);
        setProgress({ sent: res.data.sent, total: res.data.total, errors: res.data.errors });
        if (res.data.done) {
          setDone(true);
          setSending(false);
          if (pollRef.current) clearInterval(pollRef.current);
        }
      } catch {
        // silent
      }
    }, 1000);
    return () => { if (pollRef.current) clearInterval(pollRef.current); };
  }, [batchId, done]);

  const contacts = tab === 'manual' ? parseManualContacts(manualText) : csvContacts;
  const preview = contacts.length > 0 ? applyVars(message, contacts[0]) : message;

  async function handleCsvUpload(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setCsvLoading(true);
    try {
      const res = await msgParseCSV(file);
      setCsvContacts(res.data.contacts);
    } catch {
      setCsvContacts([]);
    } finally {
      setCsvLoading(false);
      e.target.value = '';
    }
  }

  async function handleSend() {
    if (contacts.length === 0 || !message.trim()) return;
    setSendError('');
    setSending(true);
    setDone(false);
    setProgress({ sent: 0, total: contacts.length, errors: 0 });

    try {
      const res = await msgSend({ contacts, message, delayMin, delayMax });
      setBatchId(res.data.batchId);
    } catch (err: unknown) {
      const msg = (err as { response?: { data?: { error?: string } } })?.response?.data?.error
        ?? 'Erro ao iniciar disparo';
      setSendError(msg);
      setSending(false);
    }
  }

  function handleReset() {
    setDone(false);
    setSending(false);
    setBatchId(null);
    setProgress({ sent: 0, total: 0, errors: 0 });
    setSendError('');
    setManualText('');
    setCsvContacts([]);
  }

  const pct = progress.total > 0 ? Math.round((progress.sent / progress.total) * 100) : 0;

  return (
    <div className="max-w-3xl mx-auto">
      <div className="mb-8">
        <h1 className="text-2xl font-bold text-white">Novo Disparo</h1>
        <p className="text-gray-500 text-sm mt-1">Envie mensagens personalizadas em massa</p>
      </div>

      {!waConnected && (
        <div className="mb-6 bg-yellow-500/10 border border-yellow-500/30 rounded-xl px-5 py-4 flex items-center gap-3">
          <svg className="w-5 h-5 text-yellow-400 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5}
              d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
          </svg>
          <p className="text-sm text-yellow-300">
            WhatsApp não conectado.{' '}
            <a href="/connect" className="underline hover:text-yellow-200">Conecte primeiro</a> para enviar mensagens.
          </p>
        </div>
      )}

      {/* After send: progress or result */}
      {(sending || done) && batchId ? (
        <div className="bg-gray-900 border border-gray-800 rounded-2xl p-8">
          <div className="text-center mb-6">
            {done ? (
              progress.errors === 0 ? (
                <div className="w-16 h-16 bg-emerald-500/10 rounded-full flex items-center justify-center mx-auto mb-4">
                  <svg className="w-8 h-8 text-emerald-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M5 13l4 4L19 7" />
                  </svg>
                </div>
              ) : (
                <div className="w-16 h-16 bg-yellow-500/10 rounded-full flex items-center justify-center mx-auto mb-4">
                  <svg className="w-8 h-8 text-yellow-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5}
                      d="M12 9v2m0 4h.01M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z" />
                  </svg>
                </div>
              )
            ) : (
              <div className="w-16 h-16 bg-emerald-500/10 rounded-full flex items-center justify-center mx-auto mb-4">
                <svg className="w-8 h-8 text-emerald-400 animate-spin" fill="none" viewBox="0 0 24 24">
                  <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                  <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                </svg>
              </div>
            )}

            <h2 className="text-lg font-semibold text-white">
              {done ? 'Disparo concluído' : 'Enviando mensagens...'}
            </h2>
            <p className="text-gray-400 text-sm mt-1">
              {progress.sent} de {progress.total} mensagens{' '}
              {done ? 'processadas' : 'enviadas'}
            </p>
            {progress.errors > 0 && (
              <p className="text-red-400 text-sm mt-1">{progress.errors} com erro</p>
            )}
          </div>

          {/* Progress bar */}
          <div className="mb-6">
            <div className="flex justify-between text-xs text-gray-500 mb-1.5">
              <span>{pct}%</span>
              <span>{progress.sent}/{progress.total}</span>
            </div>
            <div className="w-full bg-gray-800 rounded-full h-2.5 overflow-hidden">
              <div
                className="h-full bg-emerald-500 rounded-full transition-all duration-300"
                style={{ width: `${pct}%` }}
              />
            </div>
          </div>

          {done && (
            <button
              onClick={handleReset}
              className="w-full bg-gray-800 hover:bg-gray-700 text-gray-300 font-medium py-2.5 rounded-lg transition-colors text-sm"
            >
              Novo disparo
            </button>
          )}
        </div>
      ) : (
        /* Form */
        <div className="space-y-6">
          {/* Contacts input */}
          <div className="bg-gray-900 border border-gray-800 rounded-2xl p-6">
            <h2 className="font-semibold text-white mb-4">Contatos</h2>

            <div className="flex bg-gray-800 rounded-lg p-1 mb-4 w-fit">
              <button
                onClick={() => setTab('manual')}
                className={`px-4 py-1.5 text-sm font-medium rounded-md transition-colors ${
                  tab === 'manual' ? 'bg-gray-700 text-white' : 'text-gray-400 hover:text-gray-200'
                }`}
              >
                Digitar números
              </button>
              <button
                onClick={() => setTab('csv')}
                className={`px-4 py-1.5 text-sm font-medium rounded-md transition-colors ${
                  tab === 'csv' ? 'bg-gray-700 text-white' : 'text-gray-400 hover:text-gray-200'
                }`}
              >
                Importar CSV
              </button>
            </div>

            {tab === 'manual' ? (
              <>
                <textarea
                  value={manualText}
                  onChange={e => setManualText(e.target.value)}
                  placeholder={'5584999998888\n5511977776666\n5521955554444'}
                  rows={5}
                  className="w-full bg-gray-800 border border-gray-700 rounded-lg px-4 py-3 text-sm text-white placeholder-gray-600 focus:outline-none focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500/50 transition-colors font-mono resize-none"
                />
                <p className="text-xs text-gray-600 mt-2">
                  Um número por linha ou separados por vírgula. Formato: DDI+DDD+número (ex: 5584999999999)
                </p>
              </>
            ) : (
              <div>
                <label className="flex flex-col items-center justify-center w-full h-32 border-2 border-dashed border-gray-700 rounded-lg cursor-pointer hover:border-emerald-500/50 hover:bg-gray-800/50 transition-colors">
                  <div className="text-center">
                    {csvLoading ? (
                      <svg className="w-6 h-6 animate-spin text-emerald-500 mx-auto mb-2" fill="none" viewBox="0 0 24 24">
                        <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                        <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                      </svg>
                    ) : (
                      <svg className="w-6 h-6 text-gray-500 mx-auto mb-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5}
                          d="M7 16a4 4 0 01-.88-7.903A5 5 0 1115.9 6L16 6a5 5 0 011 9.9M15 13l-3-3m0 0l-3 3m3-3v12" />
                      </svg>
                    )}
                    <p className="text-sm text-gray-400">
                      {csvLoading ? 'Processando...' : 'Clique para selecionar o CSV'}
                    </p>
                    <p className="text-xs text-gray-600 mt-1">Colunas: telefone, nome, empresa</p>
                  </div>
                  <input
                    type="file"
                    accept=".csv,text/csv"
                    className="hidden"
                    onChange={handleCsvUpload}
                    disabled={csvLoading}
                  />
                </label>

                {csvContacts.length > 0 && (
                  <div className="mt-3 bg-emerald-500/10 border border-emerald-500/20 rounded-lg px-4 py-3 flex items-center justify-between">
                    <p className="text-sm text-emerald-400">
                      {csvContacts.length} contatos importados
                    </p>
                    <button
                      onClick={() => setCsvContacts([])}
                      className="text-xs text-gray-500 hover:text-red-400 transition-colors"
                    >
                      Remover
                    </button>
                  </div>
                )}
              </div>
            )}

            {contacts.length > 0 && (
              <p className="text-xs text-emerald-400 mt-3">
                {contacts.length} contato{contacts.length !== 1 ? 's' : ''} pronto{contacts.length !== 1 ? 's' : ''}
              </p>
            )}
          </div>

          {/* Message */}
          <div className="bg-gray-900 border border-gray-800 rounded-2xl p-6">
            <h2 className="font-semibold text-white mb-1">Mensagem</h2>
            <p className="text-xs text-gray-500 mb-4">
              Use <code className="bg-gray-800 px-1 rounded text-emerald-400">{'{nome}'}</code> e{' '}
              <code className="bg-gray-800 px-1 rounded text-emerald-400">{'{empresa}'}</code> para personalizar
            </p>
            <textarea
              value={message}
              onChange={e => setMessage(e.target.value)}
              placeholder="Olá {nome}, temos uma oferta especial para a {empresa}!"
              rows={5}
              className="w-full bg-gray-800 border border-gray-700 rounded-lg px-4 py-3 text-sm text-white placeholder-gray-600 focus:outline-none focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500/50 transition-colors resize-none"
            />

            {message && contacts.length > 0 && (
              <div className="mt-3 bg-gray-800 border border-gray-700 rounded-lg px-4 py-3">
                <p className="text-xs text-gray-500 mb-1.5">Preview (primeiro contato):</p>
                <p className="text-sm text-gray-300 whitespace-pre-wrap">{preview}</p>
              </div>
            )}
          </div>

          {/* Delay */}
          <div className="bg-gray-900 border border-gray-800 rounded-2xl p-6">
            <h2 className="font-semibold text-white mb-1">Delay entre mensagens</h2>
            <p className="text-xs text-gray-500 mb-4">
              Intervalo aleatório para evitar bloqueio do WhatsApp
            </p>
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-xs text-gray-400 mb-1.5">Mínimo (segundos)</label>
                <input
                  type="number"
                  min={1}
                  max={60}
                  value={delayMin}
                  onChange={e => setDelayMin(Math.max(1, parseInt(e.target.value) || 1))}
                  className="w-full bg-gray-800 border border-gray-700 rounded-lg px-4 py-2.5 text-sm text-white focus:outline-none focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500/50 transition-colors"
                />
              </div>
              <div>
                <label className="block text-xs text-gray-400 mb-1.5">Máximo (segundos)</label>
                <input
                  type="number"
                  min={1}
                  max={120}
                  value={delayMax}
                  onChange={e => setDelayMax(Math.max(delayMin, parseInt(e.target.value) || delayMin))}
                  className="w-full bg-gray-800 border border-gray-700 rounded-lg px-4 py-2.5 text-sm text-white focus:outline-none focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500/50 transition-colors"
                />
              </div>
            </div>
            <p className="text-xs text-gray-600 mt-2">
              Cada mensagem aguardará entre {delayMin} e {delayMax} segundos antes de enviar a próxima
            </p>
          </div>

          {sendError && (
            <div className="bg-red-500/10 border border-red-500/30 rounded-xl px-5 py-4 text-sm text-red-400">
              {sendError}
            </div>
          )}

          <button
            onClick={handleSend}
            disabled={contacts.length === 0 || !message.trim() || !waConnected}
            className="w-full bg-emerald-500 hover:bg-emerald-400 disabled:bg-gray-800 disabled:text-gray-600 disabled:cursor-not-allowed text-white font-semibold py-3 rounded-xl transition-colors text-sm"
          >
            {!waConnected
              ? 'WhatsApp não conectado'
              : contacts.length === 0
              ? 'Adicione contatos para continuar'
              : !message.trim()
              ? 'Escreva uma mensagem'
              : `Disparar para ${contacts.length} contato${contacts.length !== 1 ? 's' : ''}`}
          </button>
        </div>
      )}
    </div>
  );
}
