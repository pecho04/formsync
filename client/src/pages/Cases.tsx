import { useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { cases, clients, taxTypes, exportToFormStudio, exportFilteredCasesToCsv, type Case, type Client, type CaseInput, type TaxTypeRecord } from '../api';
import { StageBadge, useStageLabels } from '../components/Badge';
import { computeDeadline, deadlineUrgency } from '../utils/deadline';
import { useAppSettings } from '../context/AppSettingsContext';
import { useStages } from '../context/StagesContext';
import { useToast } from '../components/Toast';

export function CasesPage() {
  const [searchParams] = useSearchParams();
  const appSettings = useAppSettings();
  const stages = useStages();
  const stuckDays = parseInt(appSettings.stuck_threshold_days || '7', 10);
  const stageLabels = useStageLabels();
  const { toast } = useToast();

  const urgentRoles = new Set(['awaiting_client', 'completeness_check']);
  const urgentStageCodes = new Set(stages.filter((s) => s.role && urgentRoles.has(s.role)).map((s) => s.code));

  const [list, setList] = useState<Case[]>([]);
  const [clientList, setClientList] = useState<Client[]>([]);
  const [taxTypeList, setTaxTypeList] = useState<TaxTypeRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState<Set<number>>(new Set());
  const [exporting, setExporting] = useState(false);
  const [exportingCsv, setExportingCsv] = useState(false);
  const [showForm, setShowForm] = useState(false);
  const [showExportMenu, setShowExportMenu] = useState(false);
  const exportMenuRef = useRef<HTMLDivElement>(null);
  const [bulkStage, setBulkStage] = useState('');
  const [bulkMoving, setBulkMoving] = useState(false);

  const [filterText, setFilterText] = useState('');
  const [filterStage, setFilterStage] = useState(searchParams.get('stage') ?? '');
  const [filterType, setFilterType] = useState('');
  const [filterUrgent, setFilterUrgent] = useState(searchParams.get('urgent') === '1');
  const [filterOverdue, setFilterOverdue] = useState(searchParams.get('overdue') === '1');
  const [filterStuck, setFilterStuck] = useState(searchParams.get('stuck') === '1');

  // Keyboard shortcut: 'n' opens new case form
  const newCaseRef = useRef(showForm);
  newCaseRef.current = showForm;
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (['INPUT', 'TEXTAREA', 'SELECT'].includes(tag)) return;
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.key === 'n' && !newCaseRef.current) {
        e.preventDefault();
        setShowForm(true);
      }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, []);

  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (exportMenuRef.current && !exportMenuRef.current.contains(e.target as Node)) {
        setShowExportMenu(false);
      }
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, []);

  const reload = () =>
    Promise.all([cases.list(), clients.list(), taxTypes.list()]).then(([c, cl, tt]) => {
      setList(c);
      setClientList(cl);
      setTaxTypeList(tt);
      setLoading(false);
    });

  useEffect(() => { reload(); }, []);

  const today = new Date().toISOString().slice(0, 10);
  const filtered = list.filter((c) => {
    if (filterUrgent && !urgentStageCodes.has(c.stage)) return false;
    if (filterStage && c.stage !== filterStage) return false;
    if (filterType && c.tax_type !== filterType) return false;
    if (filterOverdue) {
      if (!c.deadline || c.stage === 'ARCHIVED' || c.deadline >= today) return false;
    }
    if (filterStuck) {
      if (['ARCHIVED', 'DOCUMENTS_RECEIVED'].includes(c.stage)) return false;
      const updatedAt = new Date(c.updated_at);
      const daysSince = Math.floor((Date.now() - updatedAt.getTime()) / 86_400_000);
      if (daysSince < stuckDays) return false;
    }
    if (filterText) {
      const t = filterText.toLowerCase();
      if (!c.client_name.toLowerCase().includes(t) && !c.ico.includes(t) && !c.period.includes(t)) return false;
    }
    return true;
  });

  const toggleSelect = (id: number) => {
    setSelected((prev) => {
      const next = new Set(prev);
      next.has(id) ? next.delete(id) : next.add(id);
      return next;
    });
  };

  const toggleAll = () => {
    const filteredIds = filtered.map((c) => c.id);
    const allSelected = filteredIds.every((id) => selected.has(id));
    if (allSelected) {
      setSelected((prev) => {
        const next = new Set(prev);
        filteredIds.forEach((id) => next.delete(id));
        return next;
      });
    } else {
      setSelected((prev) => new Set([...prev, ...filteredIds]));
    }
  };

  const handleExport = async () => {
    if (selected.size === 0) return;
    setExporting(true);
    try {
      await exportToFormStudio([...selected]);
    } catch (e: any) {
      toast(e.message, 'error');
    } finally {
      setExporting(false);
    }
  };

  const handleExportCsv = async () => {
    if (selected.size === 0) return;
    setExportingCsv(true);
    try {
      await exportFilteredCasesToCsv([...selected]);
      toast(`CSV exportováno (${selected.size} případů)`);
    } catch (e: any) {
      toast(e.message, 'error');
    } finally {
      setExportingCsv(false);
    }
  };

  const handleBulkStage = async () => {
    if (!bulkStage || selected.size === 0) return;
    setBulkMoving(true);
    try {
      const res = await cases.bulkSetStage([...selected], bulkStage);
      toast(`${res.updated} případů přesunuto do stavu: ${stageLabels[bulkStage]}`);
      setSelected(new Set());
      setBulkStage('');
      reload();
    } catch (e: any) {
      toast(e.message, 'error');
    } finally {
      setBulkMoving(false);
    }
  };

  const hasFilters = filterText || filterStage || filterType || filterUrgent || filterOverdue || filterStuck;
  const clearFilters = () => {
    setFilterText(''); setFilterStage(''); setFilterType('');
    setFilterUrgent(false); setFilterOverdue(false); setFilterStuck(false);
  };
  const allFilteredSelected = filtered.length > 0 && filtered.every((c) => selected.has(c.id));

  if (loading) return <p className="text-gray-400">Načítání…</p>;

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold text-gray-900">Případy</h1>
        <div className="flex gap-2">
          <button
            onClick={() => setShowForm(true)}
            className="bg-blue-600 text-white px-4 py-2 rounded-lg text-sm font-medium hover:bg-blue-700"
            title="Nový případ (n)"
          >
            + Nový případ
          </button>
          <div className="relative" ref={exportMenuRef}>
            <button
              onClick={() => setShowExportMenu((v) => !v)}
              disabled={exporting || exportingCsv}
              className="bg-gray-700 text-white px-4 py-2 rounded-lg text-sm font-medium hover:bg-gray-800 disabled:opacity-40 flex items-center gap-1.5"
            >
              {exporting || exportingCsv ? 'Exportuji…' : 'Stáhnout'}
              <span className="text-gray-300">▾</span>
            </button>
            {showExportMenu && (
              <div className="absolute right-0 mt-1 w-64 bg-white border border-gray-200 rounded-xl shadow-lg z-20 overflow-hidden">
                <button
                  onClick={() => { setShowExportMenu(false); handleExport(); }}
                  disabled={selected.size === 0}
                  className="w-full text-left px-4 py-3 text-sm hover:bg-gray-50 disabled:opacity-40 disabled:cursor-not-allowed border-b border-gray-100"
                >
                  <div className="font-medium text-gray-800">Form Studio</div>
                  <div className="text-xs text-gray-400 mt-0.5">
                    {selected.size > 0 ? `${selected.size} vybraných případů` : 'Vyberte případy zaškrtnutím'}
                  </div>
                </button>
                <button
                  onClick={() => { setShowExportMenu(false); handleExportCsv(); }}
                  disabled={selected.size === 0}
                  className="w-full text-left px-4 py-3 text-sm hover:bg-gray-50 disabled:opacity-40 disabled:cursor-not-allowed"
                >
                  <div className="font-medium text-gray-800">CSV</div>
                  <div className="text-xs text-gray-400 mt-0.5">
                    {selected.size > 0 ? `${selected.size} vybraných případů` : 'Vyberte případy zaškrtnutím'}
                  </div>
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Filter bar */}
      <div className="flex flex-wrap gap-2 items-center bg-white rounded-xl border border-gray-200 px-4 py-3">
        <input
          className="flex-1 min-w-40 text-sm border border-gray-200 rounded-lg px-3 py-1.5 focus:outline-none focus:ring-1 focus:ring-blue-400"
          placeholder="Hledat klienta, IČO, období…"
          value={filterText}
          onChange={(e) => setFilterText(e.target.value)}
        />
        <select
          className="text-sm border border-gray-200 rounded-lg px-3 py-1.5 focus:outline-none focus:ring-1 focus:ring-blue-400 bg-white"
          value={filterStage}
          onChange={(e) => setFilterStage(e.target.value)}
        >
          <option value="">Všechny stavy</option>
          {stages.map((s) => (
            <option key={s.code} value={s.code}>{s.label}</option>
          ))}
        </select>
        <select
          className="text-sm border border-gray-200 rounded-lg px-3 py-1.5 focus:outline-none focus:ring-1 focus:ring-blue-400 bg-white"
          value={filterType}
          onChange={(e) => setFilterType(e.target.value)}
        >
          <option value="">Všechny typy</option>
          {taxTypeList.map((t) => (
            <option key={t.code} value={t.code}>{t.code}</option>
          ))}
        </select>
        {filterUrgent && (
          <span className="inline-flex items-center gap-1 text-xs bg-orange-100 text-orange-700 rounded-full px-2 py-0.5">
            Čeká na akci
            <button onClick={() => setFilterUrgent(false)} className="hover:text-orange-900">×</button>
          </span>
        )}
        {filterOverdue && (
          <span className="inline-flex items-center gap-1 text-xs bg-red-100 text-red-700 rounded-full px-2 py-0.5">
            Po termínu
            <button onClick={() => setFilterOverdue(false)} className="hover:text-red-900">×</button>
          </span>
        )}
        {filterStuck && (
          <span className="inline-flex items-center gap-1 text-xs bg-yellow-100 text-yellow-700 rounded-full px-2 py-0.5">
            Uvízlé ⚠
            <button onClick={() => setFilterStuck(false)} className="hover:text-yellow-900">×</button>
          </span>
        )}
        {hasFilters && (
          <button onClick={clearFilters} className="text-xs text-gray-400 hover:text-gray-700 whitespace-nowrap">
            Zrušit filtry
          </button>
        )}
        <span className="text-xs text-gray-400 ml-auto whitespace-nowrap">
          {filtered.length} z {list.length} případů
        </span>
      </div>

      {/* Bulk actions */}
      {selected.size > 0 && (
        <div className="flex items-center gap-3 bg-blue-50 border border-blue-200 rounded-xl px-4 py-3">
          <span className="text-sm font-medium text-blue-700">{selected.size} vybráno</span>
          <select
            className="text-sm border border-blue-300 rounded-lg px-3 py-1.5 bg-white focus:outline-none focus:ring-1 focus:ring-blue-500"
            value={bulkStage}
            onChange={(e) => setBulkStage(e.target.value)}
          >
            <option value="">Vybrat stav…</option>
            {stages.map((s) => (
              <option key={s.code} value={s.code}>{s.label}</option>
            ))}
          </select>
          <button
            onClick={handleBulkStage}
            disabled={!bulkStage || bulkMoving}
            className="bg-blue-600 text-white px-3 py-1.5 rounded-lg text-sm font-medium hover:bg-blue-700 disabled:opacity-40"
          >
            {bulkMoving ? 'Přesouvám…' : 'Nastavit stav'}
          </button>
          <button
            onClick={() => setSelected(new Set())}
            className="ml-auto text-xs text-blue-400 hover:text-blue-700"
          >
            Zrušit výběr
          </button>
        </div>
      )}

      {showForm && (
        <NewCaseForm
          clientList={clientList}
          taxTypeList={taxTypeList}
          onSaved={() => { setShowForm(false); reload(); }}
          onCancel={() => setShowForm(false)}
        />
      )}

      {filtered.length === 0 && !showForm ? (
        <p className="text-gray-400 text-sm">
          {hasFilters ? 'Žádné případy neodpovídají filtrům.' : 'Žádné případy. Přidejte první případ výše.'}
        </p>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-gray-200 bg-white">
          <table className="min-w-full text-sm">
            <thead className="bg-gray-50 border-b border-gray-200">
              <tr>
                <th className="px-4 py-2">
                  <input
                    type="checkbox"
                    checked={allFilteredSelected}
                    onChange={toggleAll}
                    title={allFilteredSelected ? 'Zrušit výběr' : 'Vybrat vše'}
                  />
                </th>
                <th className="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase">Klient</th>
                <th className="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase">IČO</th>
                <th className="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase">Typ</th>
                <th className="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase">Období</th>
                <th className="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase">Stav</th>
                <th className="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase">Termín</th>
                <th className="px-4 py-2"></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {filtered.map((c) => (
                <tr key={c.id} className={`hover:bg-gray-50 ${selected.has(c.id) ? 'bg-blue-50' : ''}`}>
                  <td className="px-4 py-2 text-center">
                    <input type="checkbox" checked={selected.has(c.id)} onChange={() => toggleSelect(c.id)} />
                  </td>
                  <td className="px-4 py-2 font-medium">
                    <Link to={`/cases/${c.id}`} className="text-blue-600 hover:underline">{c.client_name}</Link>
                  </td>
                  <td className="px-4 py-2 font-mono text-gray-500">{c.ico}</td>
                  <td className="px-4 py-2">{c.tax_type}</td>
                  <td className="px-4 py-2">{c.period}</td>
                  <td className="px-4 py-2"><StageBadge stage={c.stage} /></td>
                  <td className={`px-4 py-2 ${deadlineUrgency(c.deadline) === 'overdue' && c.stage !== 'ARCHIVED' ? 'text-red-600 font-medium' : 'text-gray-500'}`}>
                    {c.deadline ?? '–'}
                  </td>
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

function NewCaseForm({ clientList, taxTypeList, onSaved, onCancel }: {
  clientList: Client[];
  taxTypeList: TaxTypeRecord[];
  onSaved: () => void;
  onCancel: () => void;
}) {
  useEffect(() => {
    const handler = (e: KeyboardEvent) => { if (e.key === 'Escape') onCancel(); };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [onCancel]);

  const [form, setForm] = useState<CaseInput>({
    client_id: clientList[0]?.id ?? 0,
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
    setError('');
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
      <h3 className="font-semibold mb-3 text-gray-900">Nový daňový případ</h3>
      <form onSubmit={submit} className="grid grid-cols-2 gap-4">
        <div className="col-span-2 sm:col-span-1">
          <label className="block text-xs font-medium text-gray-600 mb-1">Klient</label>
          <select
            className={inp}
            value={form.client_id}
            onChange={(e) => setForm({ ...form, client_id: Number(e.target.value) })}
            required
          >
            {clientList.length === 0 && <option value="">Nejprve přidejte klienta</option>}
            {clientList.map((c) => (
              <option key={c.id} value={c.id}>{c.name} ({c.ico})</option>
            ))}
          </select>
        </div>
        <div>
          <label className="block text-xs font-medium text-gray-600 mb-1">Typ případu</label>
          <select className={inp} value={form.tax_type} onChange={(e) => setForm({ ...form, tax_type: e.target.value })}>
            {taxTypeList.map((t) => <option key={t.code} value={t.code}>{t.code} — {t.label}</option>)}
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
          <input
            type="date"
            className={inp}
            value={form.deadline ?? ''}
            onChange={(e) => setForm({ ...form, deadline: e.target.value })}
          />
        </div>
        <div className="col-span-2">
          <label className="block text-xs font-medium text-gray-600 mb-1">Poznámky</label>
          <input className={inp} value={form.notes ?? ''} onChange={(e) => setForm({ ...form, notes: e.target.value })} />
        </div>
        {error && <p className="col-span-2 text-red-600 text-sm">{error}</p>}
        <div className="col-span-2 flex gap-2">
          <button type="submit" disabled={saving || clientList.length === 0} className="bg-blue-600 text-white px-4 py-2 rounded-lg text-sm font-medium hover:bg-blue-700 disabled:opacity-50">
            {saving ? 'Ukládám…' : 'Vytvořit případ'}
          </button>
          <button type="button" onClick={onCancel} className="text-sm text-gray-500 hover:text-gray-800 px-4">Zrušit</button>
        </div>
      </form>
    </div>
  );
}
