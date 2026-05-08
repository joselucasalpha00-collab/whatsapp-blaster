import { Router, Response } from 'express';
import multer from 'multer';
import { parse } from 'csv-parse/sync';
import { eq, desc, sql } from 'drizzle-orm';
import { v4 as uuidv4 } from 'uuid';
import { authMiddleware, AuthRequest } from '../middleware/auth.js';
import * as wa from '../services/whatsapp.js';
import { db } from '../db/index.js';
import { messageLogs } from '../db/schema.js';

const router = Router();
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 10 * 1024 * 1024 } });
router.use(authMiddleware);

function log(msg: string): void {
  console.log(`[${new Date().toISOString()}] [MESSAGES] ${msg}`);
}

interface Job {
  total: number;
  sent: number;
  done: boolean;
  errors: number;
  results: Array<{ phone: string; status: string; error?: string }>;
}
const activeJobs = new Map<string, Job>();

router.post('/send', async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const userId = req.userId!;
    const { contacts, message, delayMin = 3, delayMax = 8 } = req.body as {
      contacts: Array<{ phone: string; nome?: string; empresa?: string }>;
      message: string;
      delayMin: number;
      delayMax: number;
    };

    if (!contacts || !Array.isArray(contacts) || contacts.length === 0) {
      res.status(400).json({ error: 'Lista de contatos é obrigatória' });
      return;
    }
    if (!message?.trim()) {
      res.status(400).json({ error: 'Mensagem é obrigatória' });
      return;
    }

    const batchId = uuidv4();
    const now = Math.floor(Date.now() / 1000);

    for (const contact of contacts) {
      const msg = message
        .replace(/\{nome\}/gi, contact.nome ?? '')
        .replace(/\{empresa\}/gi, contact.empresa ?? '');
      await db.insert(messageLogs).values({ userId, batchId, phone: contact.phone, message: msg, status: 'pending', sentAt: now });
    }

    const job: Job = { total: contacts.length, sent: 0, done: false, errors: 0, results: [] };
    activeJobs.set(batchId, job);

    wa.sendMessages(userId, contacts, message, Number(delayMin), Number(delayMax), async (sent, _total, phone, status, error) => {
      job.sent = sent;
      if (status === 'error') job.errors++;
      if (sent === job.total) job.done = true;
      job.results.push({ phone, status, error });

      try {
        await db.run(sql`
          UPDATE message_logs
          SET status = ${status}, error = ${error ?? null}
          WHERE id = (
            SELECT id FROM message_logs
            WHERE batch_id = ${batchId} AND phone = ${phone} AND status = 'pending'
            LIMIT 1
          )
        `);
      } catch { /* silent */ }
    }).catch((err: unknown) => {
      log(`Batch ${batchId} failed: ${err}`);
      job.done = true;
    });

    log(`Disparo ${batchId} iniciado com ${contacts.length} contatos`);
    res.json({ batchId, total: contacts.length });
  } catch (err) {
    log(`Send error: ${err}`);
    res.status(500).json({ error: 'Erro interno' });
  }
});

router.get('/progress/:batchId', (req: AuthRequest, res: Response): void => {
  const job = activeJobs.get(req.params.batchId);
  if (!job) {
    res.json({ sent: 0, total: 0, done: true, errors: 0, results: [] });
    return;
  }
  res.json(job);
});

router.get('/history', async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const userId = req.userId!;
    const rows = await db
      .select({
        batchId: messageLogs.batchId,
        total: sql<number>`count(*)`,
        sent: sql<number>`sum(case when ${messageLogs.status} = 'sent' then 1 else 0 end)`,
        errors: sql<number>`sum(case when ${messageLogs.status} = 'error' then 1 else 0 end)`,
        pending: sql<number>`sum(case when ${messageLogs.status} = 'pending' then 1 else 0 end)`,
        sentAt: sql<number>`min(${messageLogs.sentAt})`,
      })
      .from(messageLogs)
      .where(eq(messageLogs.userId, userId))
      .groupBy(messageLogs.batchId)
      .orderBy(desc(sql`min(${messageLogs.sentAt})`))
      .limit(100);

    res.json({ history: rows });
  } catch (err) {
    log(`History error: ${err}`);
    res.status(500).json({ error: 'Erro interno' });
  }
});

router.get('/batch/:id', async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const userId = req.userId!;
    const batchId = req.params.id;
    const logs = await db
      .select()
      .from(messageLogs)
      .where(sql`${messageLogs.userId} = ${userId} AND ${messageLogs.batchId} = ${batchId}`)
      .orderBy(messageLogs.id);
    res.json({ logs });
  } catch (err) {
    log(`Batch detail error: ${err}`);
    res.status(500).json({ error: 'Erro interno' });
  }
});

router.post('/stats', async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const userId = req.userId!;
    const nowTs = Math.floor(Date.now() / 1000);
    const startOfDay = nowTs - (nowTs % 86400);
    const d = new Date();
    const startOfMonth = Math.floor(new Date(d.getFullYear(), d.getMonth(), 1).getTime() / 1000);

    const [todayRow, monthRow] = await Promise.all([
      db.select({ count: sql<number>`count(*)` }).from(messageLogs)
        .where(sql`${messageLogs.userId} = ${userId} AND ${messageLogs.status} = 'sent' AND ${messageLogs.sentAt} >= ${startOfDay}`)
        .get(),
      db.select({ count: sql<number>`count(*)` }).from(messageLogs)
        .where(sql`${messageLogs.userId} = ${userId} AND ${messageLogs.status} = 'sent' AND ${messageLogs.sentAt} >= ${startOfMonth}`)
        .get(),
    ]);

    res.json({ today: todayRow?.count ?? 0, month: monthRow?.count ?? 0 });
  } catch (err) {
    log(`Stats error: ${err}`);
    res.status(500).json({ error: 'Erro interno' });
  }
});

router.post('/parse-csv', upload.single('file'), (req: AuthRequest, res: Response): void => {
  try {
    if (!req.file) {
      res.status(400).json({ error: 'Arquivo não enviado' });
      return;
    }
    const content = req.file.buffer.toString('utf-8');
    const records = parse(content, { columns: true, skip_empty_lines: true, trim: true, relax_column_count: true }) as Array<Record<string, string>>;
    const contacts = records
      .map(r => ({
        phone: (r.telefone || r.phone || r.numero || r.celular || '').replace(/\D/g, ''),
        nome: r.nome || r.name || r.Name || '',
        empresa: r.empresa || r.company || r.Company || '',
      }))
      .filter(c => c.phone.length >= 10);
    res.json({ contacts, total: contacts.length });
  } catch (err) {
    log(`CSV parse error: ${err}`);
    res.status(400).json({ error: 'Erro ao processar CSV. Verifique o formato do arquivo.' });
  }
});

export default router;
