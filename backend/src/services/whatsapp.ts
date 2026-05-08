import fs from 'fs';
import path from 'path';
import { db } from '../db/index.js';
import { whatsappSessions } from '../db/schema.js';
import { eq } from 'drizzle-orm';

// Lazy import for Baileys (pure ESM package)
type WASocket = Awaited<ReturnType<typeof import('@whiskeysockets/baileys').default>>;

const SESSIONS_DIR = process.env.SESSIONS_DIR || './sessions';

interface SessionData {
  socket: WASocket;
  qr: string | null;
  status: 'connecting' | 'connected' | 'disconnected';
  phone: string | null;
  reconnecting: boolean;
}

const sessions = new Map<number, SessionData>();

function log(msg: string): void {
  console.log(`[${new Date().toISOString()}] [WA] ${msg}`);
}

function silentLogger() {
  const noop = () => undefined;
  const logger: Record<string, unknown> = { level: 'silent', trace: noop, debug: noop, info: noop, warn: noop, error: noop };
  logger.child = () => logger;
  return logger;
}

async function updateSessionInDb(userId: number, status: string, phone?: string | null): Promise<void> {
  const now = Math.floor(Date.now() / 1000);
  try {
    const existing = await db.select().from(whatsappSessions).where(eq(whatsappSessions.userId, userId)).get();
    if (existing) {
      await db.update(whatsappSessions)
        .set({ status, phone: phone !== undefined ? phone : existing.phone, updatedAt: now })
        .where(eq(whatsappSessions.userId, userId));
    } else {
      await db.insert(whatsappSessions).values({ userId, status, phone: phone ?? null, updatedAt: now });
    }
  } catch (err) {
    log(`DB update error for user ${userId}: ${err}`);
  }
}

export async function startSession(userId: number): Promise<void> {
  const sessionDir = path.join(SESSIONS_DIR, String(userId));
  if (!fs.existsSync(sessionDir)) {
    fs.mkdirSync(sessionDir, { recursive: true });
  }

  const { default: makeWASocket, DisconnectReason, useMultiFileAuthState } = await import('@whiskeysockets/baileys');
  const { state, saveCreds } = await useMultiFileAuthState(sessionDir);

  const sessionData: SessionData = {
    socket: null as unknown as WASocket,
    qr: null,
    status: 'connecting',
    phone: null,
    reconnecting: false,
  };
  sessions.set(userId, sessionData);
  await updateSessionInDb(userId, 'connecting');

  const sock = makeWASocket({
    auth: state,
    logger: silentLogger() as never,
    printQRInTerminal: false,
    browser: ['WhatsApp Blaster', 'Chrome', '120.0.0'],
    syncFullHistory: false,
    markOnlineOnConnect: false,
  });

  sessionData.socket = sock;
  sock.ev.on('creds.update', saveCreds);

  sock.ev.on('connection.update', async (update) => {
    const { connection, lastDisconnect, qr } = update;

    if (qr) {
      log(`QR code gerado para usuário ${userId}`);
      sessionData.qr = qr;
      sessionData.status = 'connecting';
    }

    if (connection === 'close') {
      const { Boom } = await import('@hapi/boom');
      const statusCode = (lastDisconnect?.error as InstanceType<typeof Boom>)?.output?.statusCode;
      const loggedOut = statusCode === DisconnectReason.loggedOut;

      log(`Conexão encerrada para usuário ${userId}. Código: ${statusCode}. LoggedOut: ${loggedOut}`);
      sessionData.status = 'disconnected';
      sessionData.qr = null;
      sessionData.phone = null;
      sessions.delete(userId);
      await updateSessionInDb(userId, 'disconnected', null);

      if (loggedOut) {
        clearSessionFiles(userId);
      } else if (!sessionData.reconnecting) {
        sessionData.reconnecting = true;
        log(`Reconectando usuário ${userId} em 5s...`);
        setTimeout(() => startSession(userId), 5000);
      }
    }

    if (connection === 'open') {
      const phone = sock.user?.id?.split(':')[0] ?? null;
      log(`Conectado para usuário ${userId}. Número: ${phone}`);
      sessionData.status = 'connected';
      sessionData.qr = null;
      sessionData.phone = phone;
      await updateSessionInDb(userId, 'connected', phone);
    }
  });
}

function clearSessionFiles(userId: number): void {
  const sessionDir = path.join(SESSIONS_DIR, String(userId));
  if (fs.existsSync(sessionDir)) {
    fs.rmSync(sessionDir, { recursive: true, force: true });
    log(`Arquivos de sessão removidos para usuário ${userId}`);
  }
}

export async function getOrCreateSession(userId: number): Promise<void> {
  if (!sessions.has(userId)) {
    await startSession(userId);
  }
}

export function getSessionStatus(userId: number): { status: string; phone: string | null; qr: string | null } {
  const s = sessions.get(userId);
  if (!s) return { status: 'disconnected', phone: null, qr: null };
  return { status: s.status, phone: s.phone, qr: s.qr };
}

export function getQR(userId: number): string | null {
  return sessions.get(userId)?.qr ?? null;
}

export async function disconnectSession(userId: number): Promise<void> {
  const session = sessions.get(userId);
  if (session?.socket) {
    try { await session.socket.logout(); } catch { /* ignore */ }
  }
  sessions.delete(userId);
  clearSessionFiles(userId);
  await updateSessionInDb(userId, 'disconnected', null);
  log(`Sessão encerrada para usuário ${userId}`);
}

function formatPhone(phone: string): string {
  let cleaned = phone.replace(/\D/g, '');
  if (!cleaned.startsWith('55')) cleaned = '55' + cleaned;
  return cleaned + '@s.whatsapp.net';
}

function randomDelay(min: number, max: number): Promise<void> {
  const ms = (Math.floor(Math.random() * (max - min + 1)) + min) * 1000;
  return new Promise(resolve => setTimeout(resolve, ms));
}

export interface Contact {
  phone: string;
  nome?: string;
  empresa?: string;
}

export type ProgressCallback = (
  sent: number,
  total: number,
  phone: string,
  status: 'sent' | 'error',
  error?: string
) => void | Promise<void>;

export async function sendMessages(
  userId: number,
  contacts: Contact[],
  messageTemplate: string,
  delayMin: number,
  delayMax: number,
  onProgress: ProgressCallback
): Promise<void> {
  const session = sessions.get(userId);
  if (!session || session.status !== 'connected') {
    throw new Error('WhatsApp não está conectado');
  }

  const sock = session.socket;

  for (let i = 0; i < contacts.length; i++) {
    const contact = contacts[i];
    const message = messageTemplate
      .replace(/\{nome\}/gi, contact.nome ?? '')
      .replace(/\{empresa\}/gi, contact.empresa ?? '');
    const jid = formatPhone(contact.phone);

    try {
      await sock.sendMessage(jid, { text: message });
      log(`Mensagem enviada para ${contact.phone} (${i + 1}/${contacts.length})`);
      await onProgress(i + 1, contacts.length, contact.phone, 'sent');
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      log(`Erro ao enviar para ${contact.phone}: ${msg}`);
      await onProgress(i + 1, contacts.length, contact.phone, 'error', msg);
    }

    if (i < contacts.length - 1) {
      await randomDelay(delayMin, delayMax);
    }
  }
}

export async function restoreAllSessions(): Promise<void> {
  if (!fs.existsSync(SESSIONS_DIR)) return;
  const entries = fs.readdirSync(SESSIONS_DIR);
  for (const entry of entries) {
    const userId = parseInt(entry, 10);
    if (isNaN(userId)) continue;
    const sessionDir = path.join(SESSIONS_DIR, entry);
    const files = fs.readdirSync(sessionDir);
    if (files.length === 0) continue;
    log(`Restaurando sessão para usuário ${userId}`);
    try {
      await startSession(userId);
    } catch (err) {
      log(`Erro ao restaurar sessão para usuário ${userId}: ${err}`);
    }
  }
}

export async function closeAllSessions(): Promise<void> {
  for (const [userId, session] of sessions.entries()) {
    try {
      await session.socket?.end(undefined as never);
      log(`Sessão encerrada para usuário ${userId}`);
    } catch { /* ignore */ }
  }
  sessions.clear();
}
