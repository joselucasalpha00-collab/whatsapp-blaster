import { Router, Response } from 'express';
import QRCode from 'qrcode';
import { eq } from 'drizzle-orm';
import { authMiddleware, AuthRequest } from '../middleware/auth.js';
import * as wa from '../services/whatsapp.js';
import { db } from '../db/index.js';
import { whatsappSessions } from '../db/schema.js';

const router = Router();
router.use(authMiddleware);

function log(msg: string): void {
  console.log(`[${new Date().toISOString()}] [WA ROUTE] ${msg}`);
}

router.get('/status', async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const userId = req.userId!;
    const memStatus = wa.getSessionStatus(userId);
    if (memStatus.status !== 'disconnected') {
      res.json({ status: memStatus.status, phone: memStatus.phone });
      return;
    }
    const session = await db.select().from(whatsappSessions).where(eq(whatsappSessions.userId, userId)).get();
    res.json({ status: session?.status ?? 'disconnected', phone: session?.phone ?? null });
  } catch (err) {
    log(`Status error: ${err}`);
    res.status(500).json({ error: 'Erro interno' });
  }
});

router.get('/qr', async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const userId = req.userId!;
    await wa.getOrCreateSession(userId);
    const memStatus = wa.getSessionStatus(userId);

    if (memStatus.status === 'connected') {
      res.json({ qr: null, status: 'connected', phone: memStatus.phone });
      return;
    }

    const qrRaw = wa.getQR(userId);
    if (!qrRaw) {
      res.json({ qr: null, status: memStatus.status });
      return;
    }

    const qrDataUrl = await QRCode.toDataURL(qrRaw, { width: 300 });
    res.json({ qr: qrDataUrl, status: 'connecting' });
  } catch (err) {
    log(`QR error: ${err}`);
    res.status(500).json({ error: 'Erro ao gerar QR code' });
  }
});

router.post('/disconnect', async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    await wa.disconnectSession(req.userId!);
    res.json({ success: true });
  } catch (err) {
    log(`Disconnect error: ${err}`);
    res.status(500).json({ error: 'Erro ao desconectar' });
  }
});

export default router;
