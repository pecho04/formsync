import { useEffect, useState } from 'react';
import { clients, cases, taxTypes, type Client, type TaxTypeRecord } from '../api';
import { computeDeadline } from '../utils/deadline';

export function BulkCreatePage() {
  const [allClients, setAllClients] = useState<Client[]>([]);
  const [allTypes, setAllTypes] = useState<TaxTypeRecord[]>([]);
  const [loading, setLoading] = useState(true);

  const [taxType, setTaxType] = useState('');
  const [period, setPeriod] = useState('');
  const [deadline, setDeadline] = useState('');
  const [selectedIds, setSelectedIds] = useState<Set<number>>(new Set());
  const [filter, setFilter] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [result, setResult] = useState<{ created: number; skipped: number } | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    Promise.all([clients.list(), taxTypes.list()]).then(([cl, ty]) => {
      setAllClients(cl);
      setAllTypes(ty);
      if (ty.length > 0) setTaxType(ty[0].code);
      setLoading(false);
    });
  }, []);

  useEffect(() => {
    const tt = allTypes.find((t) => t.code === taxType);
    const computed = computeDeadline(tt?.deadline_formula, period);
    setDeadline(computed ?? '');
  }, [taxType, period, allTypes]);

  const selectedType = allTypes.find((t) => t.code === taxType);
  const filteredClients = allClients.filter(
    (c) => !filter || c.name.toLowerCase().includes(filter.toLowerCase()) || c.ico.includes(filter)
  );

  const toggleAll = () => {
    if (filteredClients.every((c) => selectedIds.has(c.id))) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(filteredClients.map((c) => c.id)));
    }
  };

  const toggle = (id: number) => {
    const next = new Set(selectedIds);
    if (next.has(id)) next.delete(id); else next.add(id);
    setSelectedIds(next);
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!taxType || !period || selectedIds.size === 0) return;
    setSubmitting(true);
    setError('');
    setResult(null);
    try {
      const res = await cases.bulkCreate({
        tax_type: taxType,
        period,
        deadline: deadline || undefined,
        client_ids: Array.from(selectedIds),
      });
      setResult({ created: res.created, skipped: res.skipped });
      setSelectedIds(new Set());
    } catch (err: any) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  const inp = 'border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500';

  if (loading) return <p className="text-gray-400">Načítání…</p>;

  const allFilteredSelected =
    filteredClients.length > 0 && filteredClients.every((c) => selectedIds.has(c.id));

  return (
    <div className="max-w-2xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-gray-900">Hromadné vytváření případů</h1>
        <p className="text-sm text-gray-500 mt-1">
          Vytvoří jeden případ vybraného typu pro každého označeného klienta. Duplicity jsou automaticky přeskočeny.
        </p>
      </div>

      <form onSubmit={submit} className="space-y-5">
        <div className="bg-white rounded-xl border border-gray-200 p-5 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Typ případu</label>
              <select
                className={`w-full ${inp} bg-white`}
                value={taxType}
                onChange={(e) => setTaxType(e.target.value)}
              >
                {allTypes.map((t) => (
                  <option key={t.code} value={t.code}>{t.code} — {t.label}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Období</label>
              <input
                className={`w-full ${inp}`}
                placeholder={selectedType?.deadline_formula === 'NEXT_MONTH_25' ? 'RRRR-MM' : 'RRRR'}
                value={period}
                onChange={(e) => setPeriod(e.target.value)}
              />
              <p className="text-xs text-gray-400 mt-0.5">
                {selectedType?.deadline_formula === 'NEXT_MONTH_25' ? 'Formát: 2024-03' : 'Formát: 2024'}
              </p>
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Termín</label>
            <input
              type="date"
              className={`w-full ${inp}`}
              value={deadline}
              onChange={(e) => setDeadline(e.target.value)}
            />
            {selectedType?.deadline_formula && period && deadline && (
              <p className="text-xs text-blue-600 mt-0.5">Automaticky vypočítáno z vzorce — lze přepsat.</p>
            )}
          </div>
        </div>

        <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
          <div className="px-4 py-3 border-b border-gray-100 flex items-center gap-3">
            <input
              className="flex-1 text-sm border border-gray-200 rounded-lg px-3 py-1.5 focus:outline-none focus:ring-1 focus:ring-blue-400"
              placeholder="Filtrovat klienty…"
              value={filter}
              onChange={(e) => setFilter(e.target.value)}
            />
            <button
              type="button"
              onClick={toggleAll}
              className="text-xs text-blue-600 hover:underline whitespace-nowrap"
            >
              {allFilteredSelected ? 'Zrušit výběr' : 'Vybrat vše'}
            </button>
            <span className="text-xs text-gray-400 whitespace-nowrap">{selectedIds.size} vybráno</span>
          </div>

          <div className="max-h-72 overflow-y-auto divide-y divide-gray-50">
            {filteredClients.length === 0 && (
              <p className="px-4 py-6 text-sm text-gray-400 text-center">Žádní klienti.</p>
            )}
            {filteredClients.map((c) => (
              <label
                key={c.id}
                className="flex items-center gap-3 px-4 py-2.5 hover:bg-gray-50 cursor-pointer"
              >
                <input
                  type="checkbox"
                  checked={selectedIds.has(c.id)}
                  onChange={() => toggle(c.id)}
                  className="rounded"
                />
                <span className="font-mono text-xs text-gray-400 w-20 shrink-0">{c.ico}</span>
                <span className="text-sm text-gray-800">{c.name}</span>
                {c.vat_payer ? <span className="text-xs text-blue-500 ml-auto">DPH</span> : null}
              </label>
            ))}
          </div>
        </div>

        {error && <p className="text-sm text-red-600">{error}</p>}

        {result && (
          <div className="rounded-lg bg-green-50 border border-green-200 px-4 py-3 text-sm text-green-800">
            <strong>Hotovo.</strong> Vytvořeno: {result.created} případů,
            přeskočeno (duplicity): {result.skipped}.
          </div>
        )}

        <button
          type="submit"
          disabled={submitting || !taxType || period.trim() === '' || selectedIds.size === 0}
          className="bg-blue-600 text-white px-6 py-2.5 rounded-lg text-sm font-medium hover:bg-blue-700 disabled:opacity-50"
        >
          {submitting ? 'Vytvářím…' : `Vytvořit ${selectedIds.size} případů`}
        </button>
      </form>
    </div>
  );
}
