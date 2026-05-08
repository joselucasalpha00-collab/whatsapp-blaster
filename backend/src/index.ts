import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import authRoutes from './routes/auth.js';
import whatsappRoutes from './routes/whatsapp.js';
import messagesRoutes from './routes/messages.js';
import { initDb } from './db/index.js';
import { restoreAllSessions, closeAllSessions } from './services/whatsapp.js';

const PORT = parseInt(process.env.PORT ?? '3001', 10);

function log(msg: string): void {
  console.log(`[${new Date().toISOString()}] ${msg}`);
}

const app = express();

// ALLOWED_ORIGIN aceita lista separada por vírgula ou wildcard (*).
// Ex no Railway: ALLOWED_ORIGIN=https://whatsapp-blaster-frontend.up.railway.app
const allowedOrigins = process.env.ALLOWED_ORIGIN
  ? process.env.ALLOWED_ORIGIN.split(',').map(s => s.trim())
  : ['http://localhost:5173', 'http://localhost:5174', 'http://127.0.0.1:5173'];

app.use(cors({
  origin: (origin, cb) => {
    // Allow requests with no origin (curl, Postman, server-to-server)
    if (!origin) return cb(null, true);
    if (allowedOrigins.includes('*') || allowedOrigins.includes(origin)) {
      return cb(null, true);
    }
    cb(new Error(`CORS: origin ${origin} not allowed`));
  },
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization'],
}));
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true }));

app.use('/api/auth', authRoutes);
app.use('/api/whatsapp', whatsappRoutes);
app.use('/api/messages', messagesRoutes);

app.get('/health', (_req, res) => {
  res.json({ ok: true, ts: new Date().toISOString() });
});

async function main(): Promise<void> {
  if (!process.env.JWT_SECRET) {
    console.error('ERRO FATAL: JWT_SECRET não definido no .env');
    process.exit(1);
  }

  await initDb();
  log('Banco de dados inicializado');

  app.listen(PORT, () => {
    log(`Servidor rodando em http://localhost:${PORT}`);
  });

  setTimeout(async () => {
    log('Restaurando sessões salvas...');
    await restoreAllSessions();
  }, 2000);

  async function shutdown(signal: string): Promise<void> {
    log(`${signal} recebido. Encerrando conexões WhatsApp...`);
    await closeAllSessions();
    process.exit(0);
  }

  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('uncaughtException', err => console.error(`[${new Date().toISOString()}] Uncaught:`, err));
  process.on('unhandledRejection', reason => console.error(`[${new Date().toISOString()}] Unhandled rejection:`, reason));
}

main();
