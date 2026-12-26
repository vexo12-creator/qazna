// QAZNA — o'z serverimizga API mijozi (Supabase kerak emas)
const TOKEN_KEY = 'qazna_token';

export const isConfigured = true;

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

export function getToken(): string | null {
  try {
    return localStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
}

export function setToken(token: string | null): void {
  try {
    if (token) localStorage.setItem(TOKEN_KEY, token);
    else localStorage.removeItem(TOKEN_KEY);
  } catch {
    // Ignore storage errors
  }
}

export const errorText = (e: unknown) => (e as { message?: string })?.message || 'Xatolik yuz berdi.';

function authHeaders(): Record<string, string> {
  const token = getToken();
  return token ? { Authorization: `Bearer ${token}` } : {};
}

export async function apiRequest<T = any>(method: string, path: string, body?: unknown): Promise<T> {
  let res: Response;
  try {
    res = await fetch(path, {
      method,
      headers: { 'Content-Type': 'application/json', ...authHeaders() },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    throw new ApiError('Serverga ulanib bo‘lmadi. Internetni tekshiring.', 0);
  }
  let data: any = null;
  try {
    data = await res.json();
  } catch {
    data = null;
  }
  if (!res.ok) throw new ApiError(data?.error || `Server xatosi (${res.status})`, res.status);
  return data as T;
}

/** Server funksiyasini chaqiradi; xato bo‘lsa o‘qiladigan matn bilan throw qiladi */
export async function rpc<T = any>(fn: string, args?: Record<string, unknown>): Promise<T> {
  return apiRequest<T>('POST', `/api/rpc/${fn}`, args ?? {});
}

/** Ro‘yxat o‘qish: xatoda bo‘sh ro‘yxat qaytaradi */
export async function rows<T>(q: PromiseLike<{ data: unknown; error: { message: string } | null }>): Promise<T[]> {
  const { data, error } = await q;
  if (error) console.error(error.message);
  return (data ?? []) as T[];
}

type Args = Record<string, unknown>;
type Filter = { kind: 'eq'; col: string; val: unknown };
type Order = { col: string; asc: boolean };
type SelectOpts = { count?: 'exact'; head?: boolean };

class Query implements PromiseLike<{ data: any; error: { message: string } | null; count?: number | null }> {
  private table: string;
  private action: 'select' | 'insert' | 'update' | 'delete' | 'upsert' = 'select';
  private payload: unknown = undefined;
  private filters: Filter[] = [];
  private orderBy: Order | null = null;
  private limitN: number | null = null;
  private singleRow = false;
  private countMode = false;
  private headMode = false;

  constructor(table: string) {
    this.table = table;
  }

  select(_cols: string, opts?: SelectOpts) {
    if (this.action === 'select') {
      this.countMode = opts?.count === 'exact';
      this.headMode = Boolean(opts?.head);
    }
    return this;
  }

  eq(col: string, val: unknown) {
    this.filters.push({ kind: 'eq', col, val });
    return this;
  }

  order(col: string, opts?: { ascending?: boolean }) {
    this.orderBy = { col, asc: opts?.ascending !== false };
    return this;
  }

  limit(n: number) {
    this.limitN = n;
    return this;
  }

  maybeSingle() {
    this.singleRow = true;
    return this;
  }

  insert(payload: unknown) {
    this.action = 'insert';
    this.payload = payload;
    return this;
  }

  update(payload: Args) {
    this.action = 'update';
    this.payload = payload;
    return this;
  }

  upsert(payload: Args) {
    this.action = 'upsert';
    this.payload = payload;
    return this;
  }

  delete() {
    this.action = 'delete';
    return this;
  }

  private async run(): Promise<{ data: any; error: { message: string } | null; count?: number | null }> {
    try {
      const qs = new URLSearchParams();
      for (const f of this.filters) qs.set(`eq.${f.col}`, String(f.val));
      if (this.action === 'select') {
        if (this.orderBy) qs.set('order', `${this.orderBy.col}.${this.orderBy.asc ? 'asc' : 'desc'}`);
        if (this.limitN) qs.set('limit', String(this.limitN));
        if (this.countMode) qs.set('count', '1');
        if (this.headMode) qs.set('head', '1');
        const q = qs.toString();
        const out = await apiRequest<{ rows: any[]; count: number | null }>(
          'GET',
          `/api/db/${this.table}${q ? `?${q}` : ''}`,
        );
        let data: any = this.countMode || this.headMode ? null : out.rows;
        if (this.singleRow) data = Array.isArray(data) ? data[0] ?? null : null;
        return { data, error: null, count: out.count ?? null };
      }
      if (this.action === 'insert') {
        const out = await apiRequest('POST', `/api/db/${this.table}`, this.payload);
        return { data: out, error: null };
      }
      if (this.action === 'upsert') {
        const out = await apiRequest('PUT', `/api/db/${this.table}`, this.payload);
        return { data: out, error: null };
      }
      const idFilter = this.filters.find((f) => f.col === 'id' || f.col === 'uid');
      if (!idFilter) return { data: null, error: { message: 'Xavfsizlik uchun shart (eq) kerak.' } };
      const q = `?eq.${idFilter.col}=${encodeURIComponent(String(idFilter.val))}`;
      if (this.action === 'update') {
        const out = await apiRequest('PATCH', `/api/db/${this.table}${q}`, this.payload);
        return { data: out, error: null };
      }
      const out = await apiRequest('DELETE', `/api/db/${this.table}${q}`);
      return { data: out, error: null };
    } catch (e) {
      return { data: null, error: { message: errorText(e) } };
    }
  }

  then<TResult1 = { data: any; error: { message: string } | null }, TResult2 = never>(
    onfulfilled?: ((value: { data: any; error: { message: string } | null; count?: number | null }) => TResult1 | PromiseLike<TResult1>) | null,
    onrejected?: ((reason: unknown) => TResult2 | PromiseLike<TResult2>) | null,
  ): Promise<TResult1 | TResult2> {
    return this.run().then(onfulfilled, onrejected);
  }
}

export const db = {
  from(table: string): Query {
    return new Query(table);
  },
};

export interface SessionPayload {
  token: string;
  profile: import('../types/domain').UserProfile;
  privateInfo: import('../types/domain').UserPrivateInfo;
  isAdmin: boolean;
}

export const authApi = {
  guest: () => apiRequest<SessionPayload>('POST', '/api/auth/guest', {}),
  telegram: (initData: string) => apiRequest<SessionPayload>('POST', '/api/auth/telegram', { initData }),
  me: () => apiRequest<SessionPayload>('GET', '/api/me'),
  logout: () => apiRequest('POST', '/api/auth/logout', {}),
  createRecoveryCode: () => apiRequest<{ code: string }>('POST', '/api/auth/recovery-code', {}),
  recover: (code: string) => apiRequest<SessionPayload>('POST', '/api/auth/recover', { code }),
  updatePrivate: (updates: Record<string, boolean>) => apiRequest('PATCH', '/api/me/private', { updates }),
};
