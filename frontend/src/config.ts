// URL base da API — configure via variável de ambiente VITE_API_URL no Railway.
// Exemplo: VITE_API_URL=https://whatsapp-blaster-backend.up.railway.app
// O sufixo /api é adicionado automaticamente aqui.
const raw = import.meta.env.VITE_API_URL as string | undefined;
export const API_BASE_URL = raw ? raw.replace(/\/$/, '') + '/api' : 'http://localhost:3001/api';
