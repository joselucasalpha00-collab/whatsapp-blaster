import axios from 'axios';
import { API_BASE_URL } from '../config.ts';

const api = axios.create({
  baseURL: API_BASE_URL,
  timeout: 30000,
});

api.interceptors.request.use(config => {
  const token = localStorage.getItem('token');
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

api.interceptors.response.use(
  res => res,
  err => {
    if (err.response?.status === 401) {
      localStorage.removeItem('token');
      localStorage.removeItem('user');
      window.location.href = '/login';
    }
    return Promise.reject(err);
  }
);

export default api;

// ── Auth ──────────────────────────────────────────────────────────────────────
export const authLogin = (email: string, password: string) =>
  api.post<{ token: string; user: User }>('/auth/login', { email, password });

export const authRegister = (name: string, email: string, password: string) =>
  api.post<{ token: string; user: User }>('/auth/register', { name, email, password });

export const authMe = () => api.get<{ user: User }>('/auth/me');

// ── WhatsApp ──────────────────────────────────────────────────────────────────
export const waStatus = () =>
  api.get<{ status: WAStatus; phone: string | null }>('/whatsapp/status');

export const waQR = () =>
  api.get<{ qr: string | null; status: WAStatus; phone?: string | null }>('/whatsapp/qr');

export const waDisconnect = () =>
  api.post<{ success: boolean }>('/whatsapp/disconnect');

// ── Messages ──────────────────────────────────────────────────────────────────
export interface Contact {
  phone: string;
  nome?: string;
  empresa?: string;
}

export const msgSend = (data: {
  contacts: Contact[];
  message: string;
  delayMin: number;
  delayMax: number;
}) => api.post<{ batchId: string; total: number }>('/messages/send', data);

export const msgProgress = (batchId: string) =>
  api.get<JobProgress>(`/messages/progress/${batchId}`);

export const msgHistory = () =>
  api.get<{ history: BatchSummary[] }>('/messages/history');

export const msgBatch = (id: string) =>
  api.get<{ logs: MessageLog[] }>(`/messages/batch/${id}`);

export const msgStats = () =>
  api.post<{ today: number; month: number }>('/messages/stats');

export const msgParseCSV = (file: File) => {
  const form = new FormData();
  form.append('file', file);
  return api.post<{ contacts: Contact[]; total: number }>('/messages/parse-csv', form, {
    headers: { 'Content-Type': 'multipart/form-data' },
  });
};

// ── Types ─────────────────────────────────────────────────────────────────────
export interface User {
  id: number;
  email: string;
  name: string;
}

export type WAStatus = 'connected' | 'connecting' | 'disconnected';

export interface JobProgress {
  total: number;
  sent: number;
  done: boolean;
  errors: number;
  results: Array<{ phone: string; status: string; error?: string }>;
}

export interface BatchSummary {
  batchId: string;
  total: number;
  sent: number;
  errors: number;
  pending: number;
  sentAt: number;
}

export interface MessageLog {
  id: number;
  userId: number;
  batchId: string;
  phone: string;
  message: string;
  status: 'sent' | 'error' | 'pending';
  error: string | null;
  sentAt: number;
}
