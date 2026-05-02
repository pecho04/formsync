import { useEffect, useRef, useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import { clients, cases, taxTypes, aml, type Client, type Case, type CaseInput, type TaxTypeRecord, type AmlPerson } from '../api';
import { StageBadge } from '../components/Badge';
import { computeDeadline } from '../utils/deadline';
import { useToast } from '../components/Toast';

export function ClientDetail() {
  const { id } = useParams<{ id: string }>();
  const { toast } = useToast();
  const [client, setClient] = useState<Client | null>(null);
  const [clientCases, setClientCases] = useState<Case[]>([]);
  const [taxTypeList, setTaxTypeList] = useState<TaxTypeRecord[]>([]);
  const [showCaseForm, setShowCaseForm] = useState(false);
  const [loading, setLoading] = useState(true);
  const [aresRefreshing, setAresRefreshing] = useState(false);
  const [editingInfo, setEditingInfo] = useState(false);
  const [amlPersons, setAmlPersons] = useState<AmlPerson[]>([]);

  const reload = async () => {
    const [cl, cs, tt, ap] = await Promise.all([
      clients.get(Number(id)),
      cases.list(Number(id)),
      taxTypes.list(),
      aml.list(Number(id)),
    ]);
    setClient(cl);
    setClientCases(cs);
    setTaxTypeList(tt);
    setAmlPersons(ap);
    setLoading(false);
  };

  useEffect(() => { reload(); }, [id]);

  const aresRefresh = async () => {
    if (!client) return;
    setAresRefreshing(true);
    try {
      const updated = await clients.aresRefresh(client.id);
      setClient(updated);
      toast('Údaje z ARES aktualizovány');
    } catch (e: unknown) {
      toast(e instanceof Error ? e.message : 'Chyba ARES', 'error');
    } finally {
      setAresRefreshing(false);
    }
  };

  if (loading) return <p className="text-gray-400">Načítání…</p>;
  if (!client) return <p className="text-red-500">Klient nenalezen.</p>;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-start justify-between">
        <div>
          <Link to="/clients" className="text-sm text-blue-500 hover:underline">← Klienti</Link>
          <h1 className="text-2xl font-bold text-gray-900 mt-1">{client.name}</h1>
          <p className="text-gray-500 text-sm font-mono">IČO: {client.ico}</p>
        </div>
        <div className="flex gap-2">
          <button
            onClick={() => setEditingInfo(true)}
            className="text-xs text-gray-400 border border-gray-200 rounded-lg px-3 py-1.5 hover:bg-gray-50 hover:text-gray-700"
          >
            Upravit údaje
          </button>
          <button
            onClick={aresRefresh}
            disabled={aresRefreshing}
            className="text-xs text-gray-400 border border-gray-200 rounded-lg px-3 py-1.5 hover:bg-gray-50 hover:text-blue-600 disabled:opacity-50"
            title="Aktualizovat údaje z veřejného rejstříku ARES"
          >
            {aresRefreshing ? 'Načítám ARES…' : '↻ Aktualizovat z ARES'}
          </button>
        </div>
      </div>

      {/* Client info card */}
      {editingInfo ? (
        <ClientInfoEditor client={client} onSaved={(updated) => { setClient(updated); setEditingInfo(false); }} onCancel={() => setEditingInfo(false)} />
      ) : (
        <div className="bg-white rounded-xl border border-gray-200 p-5 grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
          <div className="space-y-1">
            <p className="text-xs font-semibold text-gray-400 uppercase tracking-wide mb-2">Základní údaje</p>
            {client.address && <p className="text-gray-700">{client.address}</p>}
            {client.legal_form && <p className="text-gray-500">{client.legal_form}</p>}
            <p className={client.vat_payer ? 'text-blue-600 font-medium' : 'text-gray-400'}>
              {client.vat_payer ? '✓ Plátce DPH' : 'Neplátce DPH'}
            </p>
          </div>
          <div className="space-y-1">
            <p className="text-xs font-semibold text-gray-400 uppercase tracking-wide mb-2">Kontaktní osoba</p>
            {client.contact_name || client.contact_email || client.contact_phone || client.contact_salutation ? (
              <>
                {(client.contact_salutation || client.contact_name) && (
                  <p className="text-gray-700 font-medium">
                    {client.contact_salutation === 'pan' ? 'Pan ' : client.contact_salutation === 'pani' ? 'Paní ' : client.contact_salutation === 'slecna' ? 'Slečna ' : ''}
                    {client.contact_name ?? ''}
                  </p>
                )}
                {client.contact_email && <p className="text-gray-500">{client.contact_email}</p>}
                {client.contact_phone && <p className="text-gray-500">{client.contact_phone}</p>}
              </>
            ) : (
              <p className="text-gray-300 text-xs italic">Nevyplněno — bude použito v e-mailech</p>
            )}
          </div>
        </div>
      )}

      {/* Inline notes editor */}
      <ClientNotesEditor client={client} onSaved={(updated) => setClient(updated)} />

      {/* AML — jednatel ID tracking */}
      <AmlSection clientId={client.id} persons={amlPersons} onChanged={setAmlPersons} />

      <div className="flex items-center justify-between">
        <h2 className="text-lg font-semibold text-gray-800">Daňové případy</h2>
        <button
          onClick={() => setShowCaseForm(true)}
          className="bg-blue-600 text-white px-3 py-1.5 rounded-lg text-sm font-medium hover:bg-blue-700"
        >
          + Nový případ
        </button>
      </div>

      {showCaseForm && (
        <NewCaseForm
          clientId={client.id}
          taxTypeList={taxTypeList}
          onSaved={() => { setShowCaseForm(false); reload(); }}
          onCancel={() => setShowCaseForm(false)}
        />
      )}

      {clientCases.length === 0 ? (
        <p className="text-gray-400 text-sm">Žádné případy.</p>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-gray-200 bg-white">
          <table className="min-w-full text-sm">
            <thead className="bg-gray-50 border-b border-gray-200">
              <tr>
                <th className="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase">Typ případu</th>
                <th className="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase">Období</th>
                <th className="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase">Stav</th>
                <th className="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase">Termín</th>
                <th className="px-4 py-2"></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {clientCases.map((c) => (
                <tr key={c.id} className="hover:bg-gray-50">
                  <td className="px-4 py-2 font-medium">{c.tax_type}</td>
                  <td className="px-4 py-2">{c.period}</td>
                  <td className="px-4 py-2"><StageBadge stage={c.stage} /></td>
                  <td className="px-4 py-2 text-gray-500">{c.deadline ?? '–'}</td>
                  <td className="px-4 py-2">
                    <Link to={`/cases/${c.id}`} className="text-xs text-blue-500 hover:underline">Detail</Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

// ---- AML helpers ----

function amlExpiryStatus(expiry: string | null): 'expired' | 'urgent' | 'warning' | 'ok' | 'none' {
  if (!expiry) return 'none';
  const today = new Date();
  const exp = new Date(expiry);
  const days = Math.ceil((exp.getTime() - today.getTime()) / 86_400_000);
  if (days < 0) return 'expired';
  if (days <= 30) return 'urgent';
  if (days <= 90) return 'warning';
  return 'ok';
}

function ExpiryBadge({ expiry }: { expiry: string | null }) {
  const status = amlExpiryStatus(expiry);
  if (!expiry || status === 'none') return <span className="text-gray-300 text-xs">—</span>;
  const days = Math.ceil((new Date(expiry).getTime() - Date.now()) / 86_400_000);
  const styles = {
    expired: 'bg-red-100 text-red-800',
    urgent:  'bg-orange-100 text-orange-800',
    warning: 'bg-yellow-100 text-yellow-800',
    ok:      'bg-green-100 text-green-700',
    none:    '',
  }[status];
  const label =
    status === 'expired' ? `Expirováno (${Math.abs(days)}d)` :
    status === 'urgent'  ? `Vyprší za ${days}d` :
    status === 'warning' ? `Vyprší za ${days}d` :
    `Platný (${days}d)`;
  return <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${styles}`}>{label}</span>;
}

function AmlSection({ clientId, persons, onChanged }: {
  clientId: number;
  persons: AmlPerson[];
  onChanged: (p: AmlPerson[]) => void;
}) {
  const { toast } = useToast();
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);

  const refresh = async () => {
    const updated = await aml.list(clientId);
    onChanged(updated);
  };

  const deletePerson = async (id: number) => {
    if (!confirm('Smazat tuto osobu?')) return;
    await aml.delete(id);
    await refresh();
    toast('Osoba odstraněna');
  };

  return (
    <div className="bg-white rounded-xl border border-gray-200 p-5 space-y-3">
      <div className="flex items-center justify-between">
        <h2 className="text-sm font-semibold text-gray-700 uppercase tracking-wide">AML — Osoby (jednatelé)</h2>
        <button
          onClick={() => { setShowForm(true); setEditingId(null); }}
          className="text-xs bg-gray-100 hover:bg-gray-200 text-gray-700 px-3 py-1.5 rounded-lg"
        >
          + Přidat osobu
        </button>
      </div>

      {persons.length === 0 && !showForm && (
        <p className="text-gray-400 text-xs italic">Žádné osoby evidovány.</p>
      )}

      {persons.length > 0 && (
        <div className="divide-y divide-gray-100">
          {persons.map((p) => (
            <div key={p.id} className="py-2">
              {editingId === p.id ? (
                <AmlPersonForm
                  clientId={clientId}
                  initial={p}
                  onSaved={async () => { setEditingId(null); await refresh(); toast('Uloženo'); }}
                  onCancel={() => setEditingId(null)}
                />
              ) : (
                <div className="flex items-start justify-between gap-4">
                  <div className="space-y-0.5 text-sm">
                    <p className="font-medium text-gray-800">{p.name} <span className="text-gray-400 font-normal text-xs">({p.role})</span></p>
                    <p className="text-gray-500 text-xs">
                      {p.id_type === 'OP' ? 'Občanský průkaz' : 'Cestovní pas'}
                      {p.id_number && ` č. ${p.id_number}`}
                      {p.id_expiry && ` · platnost do ${p.id_expiry}`}
                    </p>
                    {p.notes && <p className="text-gray-400 text-xs italic">{p.notes}</p>}
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <ExpiryBadge expiry={p.id_expiry} />
                    <button
                      onClick={() => setEditingId(p.id)}
                      className="text-xs text-gray-400 hover:text-blue-600"
                    >
                      Upravit
                    </button>
                    <button
                      onClick={() => deletePerson(p.id)}
                      className="text-xs text-gray-400 hover:text-red-600"
                    >
                      Smazat
                    </button>
                  </div>
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {showForm && (
        <AmlPersonForm
          clientId={clientId}
          onSaved={async () => { setShowForm(false); await refresh(); toast('Osoba přidána'); }}
          onCancel={() => setShowForm(false)}
        />
      )}
    </div>
  );
}

function AmlPersonForm({ clientId, initial, onSaved, onCancel }: {
  clientId: number;
  initial?: AmlPerson;
  onSaved: () => void;
  onCancel: () => void;
}) {
  const { toast } = useToast();
  const [form, setForm] = useState({
    name: initial?.name ?? '',
    role: initial?.role ?? 'jednatel',
    id_type: (initial?.id_type ?? 'OP') as 'OP' | 'PASS',
    id_number: initial?.id_number ?? '',
    id_expiry: initial?.id_expiry ?? '',
    notes: initial?.notes ?? '',
  });
  const [saving, setSaving] = useState(false);

  const inp = 'w-full border border-gray-300 rounded-lg px-3 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500';

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      if (initial) {
        await aml.update(initial.id, {
          name: form.name,
          role: form.role,
          id_type: form.id_type,
          id_number: form.id_number || undefined,
          id_expiry: form.id_expiry || undefined,
          notes: form.notes || undefined,
        });
      } else {
        await aml.create({
          client_id: clientId,
          name: form.name,
          role: form.role,
          id_type: form.id_type,
          id_number: form.id_number || undefined,
          id_expiry: form.id_expiry || undefined,
          notes: form.notes || undefined,
        });
      }
      onSaved();
    } catch (e: unknown) {
      toast(e instanceof Error ? e.message : 'Chyba uložení', 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={save} className="bg-gray-50 rounded-lg p-3 space-y-3 border border-gray-200">
      <div className="grid grid-cols-2 gap-3">
        <div className="col-span-2">
          <label className="block text-xs font-medium text-gray-600 mb-1">Jméno *</label>
          <input className={inp} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required placeholder="Jan Novák" />
        </div>
        <div>
          <label className="block text-xs font-medium text-gray-600 mb-1">Role</label>
          <input className={inp} value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value })} placeholder="jednatel" />
        </div>
        <div>
          <label className="block text-xs font-medium text-gray-600 mb-1">Typ dokladu</label>
          <select className={inp} value={form.id_type} onChange={(e) => setForm({ ...form, id_type: e.target.value as 'OP' | 'PASS' })}>
            <option value="OP">Občanský průkaz</option>
            <option value="PASS">Cestovní pas</option>
          </select>
        </div>
        <div>
          <label className="block text-xs font-medium text-gray-600 mb-1">Číslo dokladu</label>
          <input className={inp} value={form.id_number} onChange={(e) => setForm({ ...form, id_number: e.target.value })} placeholder="123456789" />
        </div>
        <div>
          <label className="block text-xs font-medium text-gray-600 mb-1">Platnost do</label>
          <input type="date" className={inp} value={form.id_expiry} onChange={(e) => setForm({ ...form, id_expiry: e.target.value })} />
        </div>
        <div className="col-span-2">
          <label className="block text-xs font-medium text-gray-600 mb-1">Poznámky</label>
          <input className={inp} value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} />
        </div>
      </div>
      <div className="flex gap-2">
        <button type="submit" disabled={saving} className="text-xs bg-blue-600 text-white px-3 py-1.5 rounded-lg hover:bg-blue-700 disabled:opacity-50">
          {saving ? 'Ukládám…' : (initial ? 'Uložit změny' : 'Přidat')}
        </button>
        <button type="button" onClick={onCancel} className="text-xs text-gray-400 hover:text-gray-700">Zrušit</button>
      </div>
    </form>
  );
}

function ClientInfoEditor({ client, onSaved, onCancel }: {
  client: Client;
  onSaved: (c: Client) => void;
  onCancel: () => void;
}) {
  const { toast } = useToast();
  const [form, setForm] = useState({
    name: client.name,
    address: client.address ?? '',
    legal_form: client.legal_form ?? '',
    vat_payer: !!client.vat_payer,
    contact_salutation: client.contact_salutation ?? '',
    contact_name: client.contact_name ?? '',
    contact_email: client.contact_email ?? '',
    contact_phone: client.contact_phone ?? '',
  });
  const [saving, setSaving] = useState(false);

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const updated = await clients.update(client.id, {
        name: form.name.trim() || client.name,
        address: form.address.trim() || undefined,
        legal_form: form.legal_form.trim() || undefined,
        vat_payer: form.vat_payer,
        contact_salutation: form.contact_salutation,
        contact_name: form.contact_name.trim() || undefined,
        contact_email: form.contact_email.trim() || undefined,
        contact_phone: form.contact_phone.trim() || undefined,
      });
      onSaved(updated);
      toast('Údaje klienta uloženy');
    } catch (e: unknown) {
      toast(e instanceof Error ? e.message : 'Uložení se nezdařilo', 'error');
    } finally {
      setSaving(false);
    }
  };

  const inp = 'w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500';

  return (
    <form onSubmit={save} className="bg-white rounded-xl border border-gray-200 p-5 space-y-4">
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div className="sm:col-span-2">
          <p className="text-xs font-semibold text-gray-400 uppercase tracking-wide mb-3">Základní údaje</p>
        </div>
        <div>
          <label className="block text-xs font-medium text-gray-600 mb-1">Název / jméno</label>
          <input className={inp} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required />
        </div>
        <div>
          <label className="block text-xs font-medium text-gray-600 mb-1">IČO</label>
          <input className={`${inp} bg-gray-50 text-gray-400`} value={client.ico} disabled title="IČO nelze měnit" />
        </div>
        <div className="sm:col-span-2">
          <label className="block text-xs font-medium text-gray-600 mb-1">Adresa</label>
          <input className={inp} value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} placeholder="Ulice, město, PSČ" />
        </div>
        <div>
          <label className="block text-xs font-medium text-gray-600 mb-1">Právní forma</label>
          <input className={inp} value={form.legal_form} onChange={(e) => setForm({ ...form, legal_form: e.target.value })} placeholder="s.r.o., a.s., OSVČ…" />
        </div>
        <div className="flex items-center gap-3 pt-5">
          <input
            type="checkbox"
            id="vat_payer_edit"
            checked={form.vat_payer}
            onChange={(e) => setForm({ ...form, vat_payer: e.target.checked })}
            className="rounded"
          />
          <label htmlFor="vat_payer_edit" className="text-sm text-gray-700 cursor-pointer">Plátce DPH</label>
        </div>

        <div className="sm:col-span-2 pt-2 border-t border-gray-100">
          <p className="text-xs font-semibold text-gray-400 uppercase tracking-wide mb-3">Kontaktní osoba</p>
          <p className="text-xs text-gray-400 mb-3">Oslovení a jméno kontaktní osoby se použijí v generovaných e-mailech.</p>
        </div>
        <div>
          <label className="block text-xs font-medium text-gray-600 mb-1">Oslovení</label>
          <select
            className={inp}
            value={form.contact_salutation}
            onChange={(e) => setForm({ ...form, contact_salutation: e.target.value })}
          >
            <option value="">Nezvoleno (Dobrý den)</option>
            <option value="pan">Pan (Vážený pane)</option>
            <option value="pani">Paní (Vážená paní)</option>
            <option value="slecna">Slečna (Vážená slečno)</option>
          </select>
        </div>
        <div>
          <label className="block text-xs font-medium text-gray-600 mb-1">Jméno</label>
          <input className={inp} value={form.contact_name} onChange={(e) => setForm({ ...form, contact_name: e.target.value })} placeholder="Ing. Jana Nováková" />
        </div>
        <div>
          <label className="block text-xs font-medium text-gray-600 mb-1">E-mail</label>
          <input type="email" className={inp} value={form.contact_email} onChange={(e) => setForm({ ...form, contact_email: e.target.value })} placeholder="jan.novak@firma.cz" />
        </div>
        <div>
          <label className="block text-xs font-medium text-gray-600 mb-1">Telefon</label>
          <input className={inp} value={form.contact_phone} onChange={(e) => setForm({ ...form, contact_phone: e.target.value })} placeholder="+420 123 456 789" />
        </div>
      </div>
      <div className="flex gap-2 pt-1">
        <button type="submit" disabled={saving} className="bg-blue-600 text-white px-4 py-2 rounded-lg text-sm font-medium hover:bg-blue-700 disabled:opacity-50">
          {saving ? 'Ukládám…' : 'Uložit'}
        </button>
        <button type="button" onClick={onCancel} className="text-sm text-gray-500 hover:text-gray-800 px-4">Zrušit</button>
      </div>
    </form>
  );
}

function ClientNotesEditor({ client, onSaved }: { client: Client; onSaved: (c: Client) => void }) {
  const { toast } = useToast();
  const [editing, setEditing] = useState(false);
  const [notes, setNotes] = useState(client.notes ?? '');
  const [saving, setSaving] = useState(false);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => { setNotes(client.notes ?? ''); }, [client.notes]);

  const save = async () => {
    setSaving(true);
    try {
      const updated = await clients.update(client.id, { notes: notes || undefined });
      onSaved(updated);
      toast('Poznámky uloženy');
    } catch {
      toast('Uložení se nezdařilo', 'error');
    } finally {
      setSaving(false);
      setEditing(false);
    }
  };

  if (!editing && !notes) {
    return (
      <button
        onClick={() => { setEditing(true); setTimeout(() => textareaRef.current?.focus(), 50); }}
        className="text-xs text-gray-400 hover:text-gray-600 hover:underline"
      >
        + Přidat poznámku ke klientovi
      </button>
    );
  }

  if (!editing) {
    return (
      <div
        className="rounded-lg bg-yellow-50 border border-yellow-200 px-4 py-3 text-sm text-yellow-800 cursor-pointer hover:border-yellow-400 transition-colors"
        onClick={() => { setEditing(true); setTimeout(() => textareaRef.current?.focus(), 50); }}
        title="Kliknutím upravit"
      >
        <p className="whitespace-pre-wrap">{notes}</p>
        <p className="text-xs text-yellow-500 mt-1">Kliknutím upravit</p>
      </div>
    );
  }

  return (
    <div className="rounded-lg border border-blue-300 bg-white p-3 space-y-2">
      <textarea
        ref={textareaRef}
        rows={3}
        className="w-full text-sm border border-gray-200 rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-blue-500 resize-none"
        placeholder="Poznámky ke klientovi…"
        value={notes}
        onChange={(e) => setNotes(e.target.value)}
      />
      <div className="flex gap-2">
        <button
          onClick={save}
          disabled={saving}
          className="text-xs bg-blue-600 text-white px-3 py-1.5 rounded-lg hover:bg-blue-700 disabled:opacity-50"
        >
          {saving ? 'Ukládám…' : 'Uložit'}
        </button>
        <button
          onClick={() => { setNotes(client.notes ?? ''); setEditing(false); }}
          className="text-xs text-gray-400 hover:text-gray-700"
        >
          Zrušit
        </button>
      </div>
    </div>
  );
}

function NewCaseForm({ clientId, taxTypeList, onSaved, onCancel }: {
  clientId: number;
  taxTypeList: TaxTypeRecord[];
  onSaved: () => void;
  onCancel: () => void;
}) {
  const [form, setForm] = useState<CaseInput>({
    client_id: clientId,
    tax_type: taxTypeList[0]?.code ?? '',
    period: '',
    deadline: '',
    notes: '',
  });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    const tt = taxTypeList.find((t) => t.code === form.tax_type);
    const computed = computeDeadline(tt?.deadline_formula, form.period ?? '');
    if (computed) setForm((f) => ({ ...f, deadline: computed }));
  }, [form.tax_type, form.period]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await cases.create({ ...form, deadline: form.deadline || undefined, notes: form.notes || undefined });
      onSaved();
    } catch (err: any) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  const inp = 'w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500';
  const selectedType = taxTypeList.find((t) => t.code === form.tax_type);

  return (
    <div className="rounded-xl border border-gray-200 bg-white p-5">
      <h3 className="font-semibold mb-3">Nový daňový případ</h3>
      <form onSubmit={submit} className="grid grid-cols-2 gap-4">
        <div>
          <label className="block text-xs font-medium text-gray-600 mb-1">Typ případu</label>
          <select className={inp} value={form.tax_type} onChange={(e) => setForm({ ...form, tax_type: e.target.value })}>
            {taxTypeList.map((t) => (
              <option key={t.code} value={t.code}>{t.code} — {t.label}</option>
            ))}
          </select>
        </div>
        <div>
          <label className="block text-xs font-medium text-gray-600 mb-1">
            Období {selectedType?.deadline_formula === 'NEXT_MONTH_25' ? '(RRRR-MM)' : '(RRRR)'}
          </label>
          <input
            className={inp}
            value={form.period}
            onChange={(e) => setForm({ ...form, period: e.target.value })}
            placeholder={selectedType?.deadline_formula === 'NEXT_MONTH_25' ? '2024-03' : '2024'}
            required
          />
        </div>
        <div>
          <label className="block text-xs font-medium text-gray-600 mb-1">
            Termín podání
            {selectedType?.deadline_formula && form.period && form.deadline && (
              <span className="text-blue-500 font-normal ml-1">(automaticky)</span>
            )}
          </label>
          <input type="date" className={inp} value={form.deadline ?? ''} onChange={(e) => setForm({ ...form, deadline: e.target.value })} />
        </div>
        <div>
          <label className="block text-xs font-medium text-gray-600 mb-1">Poznámky</label>
          <input className={inp} value={form.notes ?? ''} onChange={(e) => setForm({ ...form, notes: e.target.value })} />
        </div>
        {error && <p className="col-span-2 text-red-600 text-sm">{error}</p>}
        <div className="col-span-2 flex gap-2">
          <button type="submit" disabled={saving} className="bg-blue-600 text-white px-4 py-2 rounded-lg text-sm font-medium hover:bg-blue-700 disabled:opacity-50">
            {saving ? 'Ukládám…' : 'Vytvořit případ'}
          </button>
          <button type="button" onClick={onCancel} className="text-sm text-gray-500 hover:text-gray-800 px-4">Zrušit</button>
        </div>
      </form>
    </div>
  );
}
