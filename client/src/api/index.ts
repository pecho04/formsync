const BASE = '/api';

async function request<T>(path: string, init?: RequestInit, _attempt = 0): Promise<T> {
  const res = await fetch(`${BASE}${path}`, {
    headers: { 'Content-Type': 'application/json', ...init?.headers },
    ...init,
  });
  if (res.status === 503 && _attempt < 10) {
    await new Promise((r) => setTimeout(r, 600));
    return request<T>(path, init, _attempt + 1);
  }
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.error ?? `HTTP ${res.status}`);
  }
  if (res.status === 204) return undefined as T;
  return res.json();
}

// ---- ARES ----
export interface AresSubject {
  ico: string; name: string; address: string; legalForm: string; vatPayer: boolean;
}
export const ares = { lookup: (ico: string) => request<AresSubject>(`/ares/${ico}`) };

// ---- Clients ----
export interface Client {
  id: number; ico: string; name: string; address: string | null;
  legal_form: string | null; vat_payer: number; notes: string | null;
  contact_name: string | null; contact_email: string | null; contact_phone: string | null;
  contact_salutation: string | null;
  created_at: string; updated_at: string; archived: number;
}
export interface ClientInput {
  ico: string; name: string; address?: string; legal_form?: string;
  vat_payer?: boolean; notes?: string;
  contact_name?: string; contact_email?: string; contact_phone?: string;
  contact_salutation?: string;
}
export const clients = {
  list: (showArchived?: boolean) => request<Client[]>(`/clients${showArchived ? '?show_archived=1' : ''}`),
  get: (id: number) => request<Client>(`/clients/${id}`),
  create: (data: ClientInput) => request<Client>('/clients', { method: 'POST', body: JSON.stringify(data) }),
  update: (id: number, data: Partial<ClientInput>) => request<Client>(`/clients/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
  delete: (id: number) => request<void>(`/clients/${id}`, { method: 'DELETE' }),
  archive: (id: number) => request<Client>(`/clients/${id}/archive`, { method: 'PATCH' }),
  aresRefresh: (id: number) => request<Client>(`/clients/${id}/ares-refresh`, { method: 'POST' }),
};

// ---- Cases ----
export type TaxType = string;
export type Stage = string; // dynamic — see /api/stages
export type DocStatus = 'missing' | 'partial' | 'received';

// ---- Stages ----
export interface StageRecord {
  code: string;
  label: string;
  position: number;
  hidden: number;
  color: string;
  is_system: number;
  role: string | null;
}
export const stagesApi = {
  list: () => request<StageRecord[]>('/stages'),
  create: (data: { label: string; color?: string }) =>
    request<StageRecord>('/stages', { method: 'POST', body: JSON.stringify(data) }),
  update: (code: string, data: Partial<{ label: string; hidden: boolean; color: string }>) =>
    request<StageRecord>(`/stages/${code}`, { method: 'PUT', body: JSON.stringify(data) }),
  delete: (code: string) => request<void>(`/stages/${code}`, { method: 'DELETE' }),
  reorder: (codes: string[]) =>
    request<{ ok: boolean }>('/stages/reorder', { method: 'POST', body: JSON.stringify({ codes }) }),
};

export interface Document {
  id: number; case_id: number; label: string; required: number;
  status: DocStatus; partial_note: string | null; is_custom: number; notes: string | null;
}
export interface StageLogEntry {
  id: number; case_id: number; from_stage: Stage | null; to_stage: Stage;
  note: string | null; created_at: string;
}
export interface EmailLogEntry {
  id: number; case_id: number; sent_at: string; draft_text: string;
  follow_up_due: string | null;
}
export interface EmailReminder {
  id: number; case_id: number; sent_at: string; follow_up_due: string;
  client_name: string; ico: string; tax_type: string; period: string;
}
export interface PhoneLogEntry {
  id: number; case_id: number; called_at: string; note: string | null; created_at: string;
}
export interface Case {
  id: number; client_id: number; client_name: string; ico: string;
  tax_type: TaxType; period: string; stage: Stage; deadline: string | null;
  notes: string | null; created_at: string; updated_at: string;
  delivery_ref: string | null; delivery_date: string | null; delivery_note: string | null;
  p7s_verified: number; p7s_verified_at: string | null; p7s_file_name: string | null;
  documents?: Document[]; stageLog?: StageLogEntry[];
}
export interface CaseInput {
  client_id: number; tax_type: TaxType; period: string; deadline?: string; notes?: string;
}

export const cases = {
  list: (clientId?: number) => request<Case[]>(`/cases${clientId ? `?client_id=${clientId}` : ''}`),
  get: (id: number) => request<Case>(`/cases/${id}`),
  create: (data: CaseInput) => request<Case>('/cases', { method: 'POST', body: JSON.stringify(data) }),
  bulkCreate: (data: { tax_type: string; period: string; deadline?: string; client_ids: number[] }) =>
    request<{ created: number; skipped: number; caseIds: number[] }>('/cases/bulk', { method: 'POST', body: JSON.stringify(data) }),
  bulkSetStage: (ids: number[], stage: Stage, note?: string) =>
    request<{ updated: number }>('/cases/bulk-stage', { method: 'POST', body: JSON.stringify({ ids, stage, note }) }),
  setStage: (id: number, stage: Stage, note?: string) =>
    request<Case>(`/cases/${id}/stage`, { method: 'PATCH', body: JSON.stringify({ stage, note }) }),
  updateDocument: (caseId: number, docId: number, status: DocStatus, partial_note?: string | null) =>
    request<{ ok: boolean; complete: boolean }>(`/cases/${caseId}/documents/${docId}`, {
      method: 'PATCH', body: JSON.stringify({ status, partial_note: partial_note ?? null }),
    }),
  addDocument: (caseId: number, label: string, required: boolean) =>
    request<Document>(`/cases/${caseId}/documents`, { method: 'POST', body: JSON.stringify({ label, required }) }),
  deleteDocument: (caseId: number, docId: number) =>
    request<void>(`/cases/${caseId}/documents/${docId}`, { method: 'DELETE' }),
  getMissing: (id: number) =>
    request<{ missing: { label: string; required: boolean; status: DocStatus; partial_note: string | null }[]; complete: boolean }>(`/cases/${id}/missing`),
  getEmailDraft: (id: number) => request<{ draft: string | null; message?: string }>(`/cases/${id}/email-draft`),
  getEmailLog: (id: number) => request<EmailLogEntry[]>(`/cases/${id}/email-log`),
  logEmail: (id: number, draft_text: string, follow_up_due?: string | null) =>
    request<EmailLogEntry>(`/cases/${id}/email-log`, { method: 'POST', body: JSON.stringify({ draft_text, follow_up_due: follow_up_due ?? null }) }),
  getPhoneLog: (id: number) => request<PhoneLogEntry[]>(`/cases/${id}/phone-log`),
  logPhone: (id: number, note?: string, called_at?: string) =>
    request<PhoneLogEntry>(`/cases/${id}/phone-log`, { method: 'POST', body: JSON.stringify({ note, called_at }) }),
  deleteStageLog: (caseId: number, logId: number) => request<void>(`/cases/${caseId}/stage-log/${logId}`, { method: 'DELETE' }),
  deleteEmailLog: (caseId: number, logId: number) => request<void>(`/cases/${caseId}/email-log/${logId}`, { method: 'DELETE' }),
  deletePhoneLog: (caseId: number, logId: number) => request<void>(`/cases/${caseId}/phone-log/${logId}`, { method: 'DELETE' }),
  updateDelivery: (id: number, data: { delivery_ref?: string; delivery_date?: string; delivery_note?: string; p7s_verified?: boolean }) =>
    request<Case>(`/cases/${id}/delivery`, { method: 'PATCH', body: JSON.stringify(data) }),
  updateNotes: (id: number, notes: string) =>
    request<Case>(`/cases/${id}`, { method: 'PATCH', body: JSON.stringify({ notes }) }),
  getEmailReminders: () => request<EmailReminder[]>('/email-reminders'),
  uploadP7s: async (id: number, file: File): Promise<Case> => {
    const res = await fetch(`${BASE}/cases/${id}/p7s`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/octet-stream', 'x-file-name': encodeURIComponent(file.name) },
      body: file,
    });
    if (!res.ok) { const b = await res.json().catch(() => ({})); throw new Error(b.error ?? `HTTP ${res.status}`); }
    return res.json();
  },
  downloadP7s: (id: number) => {
    const a = document.createElement('a');
    a.href = `${BASE}/cases/${id}/p7s`;
    a.click();
  },
  deleteP7s: (id: number) => request<Case>(`/cases/${id}/p7s`, { method: 'DELETE' }),
};

// ---- Tax Types ----
export interface TaxTypeRecord {
  id: number; code: string; label: string; deadline_formula: string | null;
}
export const taxTypes = {
  list: () => request<TaxTypeRecord[]>('/tax-types'),
  create: (data: { code: string; label: string; deadline_formula?: string | null }) =>
    request<TaxTypeRecord>('/tax-types', { method: 'POST', body: JSON.stringify(data) }),
  update: (id: number, data: { label?: string; deadline_formula?: string | null }) =>
    request<TaxTypeRecord>(`/tax-types/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
  delete: (id: number) => request<void>(`/tax-types/${id}`, { method: 'DELETE' }),
};

// ---- Templates ----
export interface DocumentTemplate { id: number; tax_type: TaxType; label: string; required: number; vat_payer_only: number; }
export const templates = {
  list: (taxType?: TaxType) => request<DocumentTemplate[]>(`/templates${taxType ? `?tax_type=${taxType}` : ''}`),
  create: (data: { tax_type: TaxType; label: string; required: boolean; vat_payer_only?: boolean }) =>
    request<DocumentTemplate>('/templates', { method: 'POST', body: JSON.stringify(data) }),
  update: (id: number, data: Partial<{ tax_type: TaxType; label: string; required: boolean; vat_payer_only: boolean }>) =>
    request<DocumentTemplate>(`/templates/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
  delete: (id: number) => request<void>(`/templates/${id}`, { method: 'DELETE' }),
};

// ---- Email Templates ----
export interface EmailTemplate {
  id: number; tax_type: string; subject: string; body_template: string; updated_at: string;
}
export const emailTemplates = {
  list: (taxType?: string) => request<EmailTemplate[]>(`/email-templates${taxType ? `?tax_type=${taxType}` : ''}`),
  get: (taxType: string) => request<EmailTemplate>(`/email-templates/${taxType}`),
  upsert: (taxType: string, data: { subject?: string; body_template?: string }) =>
    request<EmailTemplate>(`/email-templates/${taxType}`, { method: 'PUT', body: JSON.stringify(data) }),
  delete: (taxType: string) => request<void>(`/email-templates/${taxType}`, { method: 'DELETE' }),
};

// ---- AML ----
export interface AmlPerson {
  id: number; client_id: number; name: string; role: string;
  id_type: 'OP' | 'PASS'; id_number: string | null; id_expiry: string | null;
  notes: string | null; created_at: string; updated_at: string;
}
export interface AmlExpiring extends AmlPerson {
  client_name: string; ico: string;
}
export interface AmlPersonInput {
  client_id: number; name: string; role?: string;
  id_type?: 'OP' | 'PASS'; id_number?: string; id_expiry?: string; notes?: string;
}
export const aml = {
  list: (clientId: number) => request<AmlPerson[]>(`/aml?client_id=${clientId}`),
  create: (data: AmlPersonInput) => request<AmlPerson>('/aml', { method: 'POST', body: JSON.stringify(data) }),
  update: (id: number, data: Partial<Omit<AmlPersonInput, 'client_id'>>) =>
    request<AmlPerson>(`/aml/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
  delete: (id: number) => request<void>(`/aml/${id}`, { method: 'DELETE' }),
  getExpiring: () => request<AmlExpiring[]>('/aml/expiring'),
};

// ---- Settings ----
export interface AppSettings {
  advisor_name: string;
  advisor_email: string;
  firm_name: string;
  auto_recurring: string;     // '0' | '1'
  stuck_threshold_days: string;
  hidden_stages: string;      // comma-separated stage keys
  stage_label_overrides: string; // JSON: Record<Stage, string>
}
export const settings = {
  get: () => request<AppSettings>('/settings'),
  update: (data: Partial<AppSettings>) => request<AppSettings>('/settings', { method: 'PUT', body: JSON.stringify(data) }),
};

// ---- Search ----
export interface SearchResults {
  clients: Pick<Client, 'id' | 'ico' | 'name' | 'address' | 'vat_payer'>[];
  cases: Pick<Case, 'id' | 'tax_type' | 'period' | 'stage' | 'deadline' | 'client_name' | 'ico'>[];
}
export const search = { query: (q: string) => request<SearchResults>(`/search?q=${encodeURIComponent(q)}`) };

// ---- Stats ----
export interface StatsData {
  casesByMonth: { month: string; count: number }[];
  archivedByMonth: { month: string; count: number }[];
  avgDaysPerStage: { stage: string; avg_days: number }[];
  avgTotalDays: number | null;
  byTaxType: { tax_type: string; count: number }[];
  topClients: { name: string; ico: string; case_count: number }[];
  stageLabels: Record<string, string>;
}
export const stats = {
  get: () => request<StatsData>('/stats'),
};

// ---- Export ----
export async function exportToFormStudio(caseIds: number[]) {
  const res = await fetch(`${BASE}/export/form-studio`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ caseIds }),
  });
  if (!res.ok) throw new Error('Export selhal');
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = 'form-studio-export.csv'; a.click();
  URL.revokeObjectURL(url);
}

export async function exportFilteredCasesToCsv(caseIds: number[]) {
  const res = await fetch(`${BASE}/export/cases-csv`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ caseIds }),
  });
  if (!res.ok) throw new Error('Export CSV selhal');
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = 'cases-export.csv'; a.click();
  URL.revokeObjectURL(url);
}

export async function downloadBackup() {
  const res = await fetch(`${BASE}/export/backup`);
  if (!res.ok) throw new Error('Záloha selhala');
  const blob = await res.blob();
  const date = new Date().toISOString().slice(0, 10);
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = `formsync-backup-${date}.db`; a.click();
  URL.revokeObjectURL(url);
}

export async function restoreFromBackup(file: File) {
  const res = await fetch(`${BASE}/export/restore`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/octet-stream' },
    body: file,
  });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.error ?? 'Obnovení selhalo');
  }
}
