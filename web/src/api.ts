import axios from 'axios';
import { ZodError } from 'zod';
export const tokenKey = 'intelliasset.accessToken';
export function clearSession() {
  sessionStorage.removeItem(tokenKey);
  sessionStorage.removeItem('intelliasset.user');
}
export const api = axios.create({ baseURL: '/api', timeout: 20000 });
api.interceptors.request.use((config) => {
  const token = sessionStorage.getItem(tokenKey);
  if (token) config.headers.Authorization = 'Bearer ' + token;
  return config;
});
api.interceptors.response.use(
  (response) => response,
  (error) => {
    if (
      axios.isAxiosError(error) &&
      error.response?.status === 401 &&
      !error.config?.url?.includes('/auth/login') &&
      sessionStorage.getItem(tokenKey) !== null &&
      error.config?.headers?.Authorization === 'Bearer ' + sessionStorage.getItem(tokenKey)
    ) {
      clearSession();
      window.dispatchEvent(new Event('sessionexpired'));
    }
    return Promise.reject(error);
  },
);
export function errorText(error: unknown) {
  if (error instanceof ZodError) return error.issues[0]?.message || 'Invalid input.';
  return axios.isAxiosError<{ message?: string }>(error)
    ? error.response?.data?.message || 'Cannot reach the server. Please try again.'
    : error instanceof Error
      ? error.message
      : 'The request could not be completed. Please try again.';
}
export type Envelope<T> = {
  success: boolean;
  data: T;
  message?: string;
  page?: number;
  total?: number;
};
export interface Account {
  user_id: number;
  role_id: number;
  username: string;
  email: string;
  full_name: string;
}
export interface Item {
  item_id: number;
  category_id: number;
  location_id: number | null;
  name: string;
  brand: string | null;
  model: string | null;
  serial_number: string | null;
  purchase_price: string | number | null;
  current_value: string | number | null;
  purchase_date: string | null;
  condition: string | null;
  status: string;
  description: string | null;
  category_name: string;
  location_name: string | null;
}
export interface Category {
  category_id: number;
  category_name: string;
  description: string | null;
}
export interface Location {
  location_id: number;
  location_name: string;
  description: string | null;
}
export interface Care {
  warranty_id?: number;
  maintenance_id?: number;
  item_id: number;
  item_name: string;
  care_status: string;
  provider?: string | null;
  warranty_number?: string | null;
  start_date?: string | null;
  end_date?: string | null;
  terms?: string | null;
  maintenance_date?: string;
  type?: string | null;
  cost?: number | string | null;
  description?: string | null;
  service_provider?: string | null;
  next_service_date?: string | null;
}
export interface Facts {
  total_items: number;
  total_value: number;
  categories: number;
  attention_items: number;
  unlocated_items: number;
  warranty: { covered: number; expiring: number; expired: number };
  maintenance: { records: number; total_cost: number; overdue: number; due_soon: number };
  security: { failed_logins: number };
}
export interface Reminder {
  kind: 'warranty' | 'maintenance';
  id: number;
  item_id: number;
  name: string;
  due_date: string;
}
export interface Audit {
  log_id: number;
  action: string;
  entity_type: string | null;
  entity_id: number | null;
  result: string;
  record_name: string;
  created_at: string;
}
