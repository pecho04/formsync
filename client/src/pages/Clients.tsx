import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { clients, ares, type Client, type ClientInput } from '../api';

export function ClientsPage() {
  const [list, setList] = useState<Client[]>([]);
  const [showForm, setShowForm] = useState(false);
  const [showArchived, setShowArchived] = useState(false);
  const [filterText, setFilterText] = useState('');
  const [loading, setLoading] = useState(true);

  const reload = () =>
    clients.list(showArchived).then((c) => { setList(c); setLoading(false); });

  useEffect(() => { reload(); }, [showArchived]);

  const handleArchive = async (client: Client) => {
    const action = client.archived ? 'obnovit' : 'archivovat';
    if (!confirm(`${client.archived ? 'Obnovit' : 'Archivovat'} klienta „${client.name}"?`)) return;
    await clients.archive(client.id);
    reload();
  };

  const filtered = list.filter((c) => {
    if (!filterText) return true;
    const t = filterText.toLowerCase();
    return c.name.toLowerCase().includes(t) || c.ico.includes(t) || (c.address ?? '').toLowerCase().includes(t);
  });

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold text-gray-900">Klienti</h1>
        <div className="flex gap-2 items-center">
          <label className="flex items-center gap-1.5 text-sm text-gray-500 cursor-pointer">
            <input
              type="checkbox"
              checked={showArchived}
              onChange={(e) => setShowArchived(e.target.checked)}
              className="rounded"
            />
            Zobrazit archivované
          </label>
          <button
            onClick={() => setShowForm(true)}
            className="bg-blue-600 text-white px-4 py-2 rounded-lg text-sm font-medium hover:bg-blue-700"
          >
            + Nový klient
          </button>
        </div>
      </div>

      {/* Search filter */}
      <div className="flex items-center gap-3 bg-white rounded-xl border border-gray-200 px-4 py-3">
        <input
          className="flex-1 text-sm border border-gray-200 rounded-lg px-3 py-1.5 focus:outline-none focus:ring-1 focus:ring-blue-400"
          placeholder="Hledat klienta, IČO, adresu…"
          value={filterText}
          onChange={(e) => setFilterText(e.target.value)}
        />
        {filterText && (
          <button onClick={() => setFilterText('')} className="text-xs text-gray-400 hover:text-gray-700">
            Zrušit
          </button>
        )}
        <span className="text-xs text-gray-400 whitespace-nowrap">{filtered.length} z {list.length}</span>
      </div>

      {showForm && (
        <ClientForm
          onSaved={() => { setShowForm(false); reload(); }}
          onCancel={() => setShowForm(false)}
        />
      )}

      {loading ? (
        <p className="text-gray-400">Načítání…</p>
      ) : filtered.length === 0 ? (
        <p className="text-gray-400">
          {filterText ? 'Žádní klienti neodpovídají hledání.' : showArchived ? 'Žádní archivovaní klienti.' : 'Žádní klienti. Přidejte prvního klienta výše.'}
        </p>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-gray-200 bg-white">
          <table className="min-w-full text-sm">
            <thead className="bg-gray-50 border-b border-gray-200">
              <tr>
                <th className="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase">Název</th>
                <th className="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase">IČO</th>
                <th className="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase">Plátce DPH</th>
                <th className="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase">Adresa</th>
                <th className="px-4 py-2"></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {filtered.map((c) => (
                <tr key={c.id} className={`hover:bg-gray-50 ${c.archived ? 'opacity-60' : ''}`}>
                  <td className="px-4 py-2 font-medium">
                    <Link to={`/clients/${c.id}`} className="text-blue-600 hover:underline">{c.name}</Link>
                    {!!c.archived && <span className="ml-2 text-xs text-gray-400 bg-gray-100 px-1.5 py-0.5 rounded">archiv</span>}
                  </td>
                  <td className="px-4 py-2 font-mono text-gray-500">{c.ico}</td>
                  <td className="px-4 py-2">{c.vat_payer ? 'Ano' : 'Ne'}</td>
                  <td className="px-4 py-2 text-gray-500 truncate max-w-xs">{c.address ?? '–'}</td>
                  <td className="px-4 py-2 flex gap-2 justify-end">
                    <Link to={`/clients/${c.id}`} className="text-xs text-blue-500 hover:underline">Detail</Link>
                    <button
                      onClick={() => handleArchive(c)}
                      className="text-xs text-gray-400 hover:text-gray-700"
                      title={c.archived ? 'Obnovit klienta' : 'Archivovat klienta'}
                    >
                      {c.archived ? 'Obnovit' : 'Archivovat'}
                    </button>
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

function ClientForm({ onSaved, onCancel, initial }: {
  onSaved: () => void;
  onCancel: () => void;
  initial?: Client;
}) {
  useEffect(() => {
    const handler = (e: KeyboardEvent) => { if (e.key === 'Escape') onCancel(); };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [onCancel]);

  const [form, setForm] = useState<ClientInput>({
    ico: initial?.ico ?? '',
    name: initial?.name ?? '',
    address: initial?.address ?? '',
    legal_form: initial?.legal_form ?? '',
    vat_payer: !!initial?.vat_payer,
    notes: initial?.notes ?? '',
    contact_salutation: initial?.contact_salutation ?? '',
    contact_name: initial?.contact_name ?? '',
    contact_email: initial?.contact_email ?? '',
    contact_phone: initial?.contact_phone ?? '',
  });
  const [aresLoading, setAresLoading] = useState(false);
  const [aresError, setAresError] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const lookupAres = async () => {
    if (!form.ico) return;
    setAresLoading(true);
    setAresError('');
    try {
      const subject = await ares.lookup(form.ico);
      setForm((f) => ({
        ...f,
        name: subject.name,
        address: subject.address,
        legal_form: subject.legalForm,
        vat_payer: subject.vatPayer,
      }));
    } catch (e: any) {
      setAresError(e.message);
    } finally {
      setAresLoading(false);
    }
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError('');
    try {
      if (initial) {
        await clients.update(initial.id, form);
      } else {
        await clients.create(form);
      }
      onSaved();
    } catch (e: any) {
      setError(e.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="rounded-xl border border-gray-200 bg-white p-6">
      <h2 className="text-lg font-semibold mb-4">{initial ? 'Upravit klienta' : 'Nový klient'}</h2>
      <form onSubmit={submit} className="space-y-4">
        <div className="flex gap-2 items-end">
          <Field label="IČO" required>
            <input
              className={input}
              value={form.ico}
              onChange={(e) => setForm({ ...form, ico: e.target.value })}
              placeholder="12345678"
              maxLength={8}
            />
          </Field>
          <button
            type="button"
            onClick={lookupAres}
            disabled={aresLoading || !form.ico}
            className="px-4 py-2 bg-gray-100 text-gray-700 rounded-lg text-sm hover:bg-gray-200 disabled:opacity-50 whitespace-nowrap"
          >
            {aresLoading ? 'Hledám…' : 'Načíst z ARES'}
          </button>
        </div>
        {aresError && <p className="text-red-600 text-sm">{aresError}</p>}

        <Field label="Název" required>
          <input className={input} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
        </Field>
        <Field label="Adresa">
          <input className={input} value={form.address ?? ''} onChange={(e) => setForm({ ...form, address: e.target.value })} />
        </Field>
        <Field label="Právní forma">
          <input className={input} value={form.legal_form ?? ''} onChange={(e) => setForm({ ...form, legal_form: e.target.value })} />
        </Field>
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={!!form.vat_payer}
            onChange={(e) => setForm({ ...form, vat_payer: e.target.checked })}
            className="rounded"
          />
          Plátce DPH
        </label>
        <Field label="Poznámky">
          <textarea className={input} rows={2} value={form.notes ?? ''} onChange={(e) => setForm({ ...form, notes: e.target.value })} />
        </Field>

        <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide pt-2">Kontaktní osoba</p>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Oslovení">
            <select className={input} value={form.contact_salutation ?? ''} onChange={(e) => setForm({ ...form, contact_salutation: e.target.value })}>
              <option value="">Nezvoleno</option>
              <option value="pan">Pan</option>
              <option value="pani">Paní</option>
              <option value="slecna">Slečna</option>
            </select>
          </Field>
          <Field label="Jméno">
            <input className={input} value={form.contact_name ?? ''} onChange={(e) => setForm({ ...form, contact_name: e.target.value })} />
          </Field>
          <Field label="E-mail">
            <input className={input} type="email" value={form.contact_email ?? ''} onChange={(e) => setForm({ ...form, contact_email: e.target.value })} />
          </Field>
          <Field label="Telefon">
            <input className={input} value={form.contact_phone ?? ''} onChange={(e) => setForm({ ...form, contact_phone: e.target.value })} />
          </Field>
        </div>

        {error && <p className="text-red-600 text-sm">{error}</p>}
        <div className="flex gap-2">
          <button type="submit" disabled={saving} className="bg-blue-600 text-white px-4 py-2 rounded-lg text-sm font-medium hover:bg-blue-700 disabled:opacity-50">
            {saving ? 'Ukládám…' : 'Uložit'}
          </button>
          <button type="button" onClick={onCancel} className="px-4 py-2 text-sm text-gray-600 hover:text-gray-900">
            Zrušit
          </button>
        </div>
      </form>
    </div>
  );
}

function Field({ label, required, children }: { label: string; required?: boolean; children: React.ReactNode }) {
  return (
    <div>
      <label className="block text-sm font-medium text-gray-700 mb-1">
        {label}{required && <span className="text-red-500 ml-0.5">*</span>}
      </label>
      {children}
    </div>
  );
}

const input = 'w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500';
