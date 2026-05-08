import { Router, Request, Response } from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { eq } from 'drizzle-orm';
import { db } from '../db/index.js';
import { users, whatsappSessions } from '../db/schema.js';
import { authMiddleware, AuthRequest } from '../middleware/auth.js';

const router = Router();

function makeToken(userId: number): string {
  return jwt.sign({ userId }, process.env.JWT_SECRET!, { expiresIn: '7d' });
}

router.post('/register', async (req: Request, res: Response): Promise<void> => {
  try {
    const { email, password, name } = req.body as Record<string, string>;

    if (!email || !password || !name) {
      res.status(400).json({ error: 'Todos os campos são obrigatórios' });
      return;
    }
    if (password.length < 6) {
      res.status(400).json({ error: 'Senha deve ter pelo menos 6 caracteres' });
      return;
    }

    const existing = await db.select().from(users).where(eq(users.email, email)).get();
    if (existing) {
      res.status(400).json({ error: 'Este email já está cadastrado' });
      return;
    }

    const hash = await bcrypt.hash(password, 12);
    const now = Math.floor(Date.now() / 1000);

    const [user] = await db.insert(users).values({ email, password: hash, name, createdAt: now }).returning();

    await db.insert(whatsappSessions).values({ userId: user.id, status: 'disconnected', updatedAt: now });

    const token = makeToken(user.id);
    res.status(201).json({ token, user: { id: user.id, email: user.email, name: user.name } });
  } catch (err) {
    console.error(`[${new Date().toISOString()}] [AUTH] Register error:`, err);
    res.status(500).json({ error: 'Erro interno no servidor' });
  }
});

router.post('/login', async (req: Request, res: Response): Promise<void> => {
  try {
    const { email, password } = req.body as Record<string, string>;

    if (!email || !password) {
      res.status(400).json({ error: 'Email e senha são obrigatórios' });
      return;
    }

    const user = await db.select().from(users).where(eq(users.email, email)).get();
    if (!user) {
      res.status(401).json({ error: 'Credenciais inválidas' });
      return;
    }

    const valid = await bcrypt.compare(password, user.password);
    if (!valid) {
      res.status(401).json({ error: 'Credenciais inválidas' });
      return;
    }

    const token = makeToken(user.id);
    res.json({ token, user: { id: user.id, email: user.email, name: user.name } });
  } catch (err) {
    console.error(`[${new Date().toISOString()}] [AUTH] Login error:`, err);
    res.status(500).json({ error: 'Erro interno no servidor' });
  }
});

router.get('/me', authMiddleware, async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const user = await db
      .select({ id: users.id, email: users.email, name: users.name })
      .from(users)
      .where(eq(users.id, req.userId!))
      .get();

    if (!user) {
      res.status(404).json({ error: 'Usuário não encontrado' });
      return;
    }
    res.json({ user });
  } catch (err) {
    console.error(`[${new Date().toISOString()}] [AUTH] Me error:`, err);
    res.status(500).json({ error: 'Erro interno no servidor' });
  }
});

export default router;
