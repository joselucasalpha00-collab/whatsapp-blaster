# WhatsApp Blaster

Aplicação web para disparo de mensagens no WhatsApp via Baileys.

## Requisitos

- Node.js 18+
- npm ou yarn

## Instalação

### Backend

```bash
cd backend
npm install
cp .env.example .env
# Edite o .env com seus valores
npm run dev
```

### Frontend

```bash
cd frontend
npm install
npm run dev
```

## Variáveis de ambiente (backend/.env)

```env
PORT=3001
JWT_SECRET=sua_chave_secreta_aqui
DB_PATH=./data/app.db
SESSIONS_DIR=./sessions
```

## Estrutura

- `backend/` — API Express + Baileys + Drizzle ORM + SQLite
- `frontend/` — React + Vite + Tailwind CSS

## Uso

1. Acesse `http://localhost:5173`
2. Crie uma conta ou faça login
3. Vá em **Conectar WhatsApp** e escaneie o QR code
4. Use **Novo Disparo** para enviar mensagens

## Formato do CSV

O arquivo CSV deve ter as seguintes colunas (header obrigatório):

```
telefone,nome,empresa
5584999999999,João Silva,ACME Corp
5511988888888,Maria Santos,Tech Co
```

## Variáveis nas mensagens

Use `{nome}` e `{empresa}` no texto para personalizar por contato.

## Scripts disponíveis

### Backend
- `npm run dev` — servidor com hot reload (tsx watch)
- `npm start` — servidor em produção

### Frontend
- `npm run dev` — servidor de desenvolvimento (porta 5173)
- `npm run build` — build de produção
