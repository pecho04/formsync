import { useEffect, useState } from 'react';
import { templates, taxTypes, emailTemplates, type DocumentTemplate, type TaxTypeRecord, type EmailTemplate } from '../api';
import { FORMULA_LABELS, computeDeadline } from '../utils/deadline';

// Example periods used for formula preview
const FORMULA_EXAMPLE_PERIOD: Record<string, string> = {
  NEXT_MONTH_25:    '2024-03',
  YEAR_PLUS1_01_31: '2024',
  YEAR_PLUS1_03_31: '2024',
  YEAR_PLUS1_06_30: '2024',
};

function formulaPreview(formula: string): string | null {
  const period = FORMULA_EXAMPLE_PERIOD[formula];
  if (!period) return null;
  const deadline = computeDeadline(formula, period);
  if (!deadline) return null;
  return `Příklad: období ${period} → termín ${deadline}`;
}

type Tab = 'documents' | 'email';

export function TemplatesPage() {
  const [allTemplates, setAllTemplates] = useState<DocumentTemplate[]>([]);
  const [allTypes, setAllTypes] = useState<TaxTypeRecord[]>([]);
  const [activeTab, setActiveTab] = useState<string>('');
  const [mainTab, setMainTab] = useState<Tab>('documents');
  const [loading, setLoading] = useState(true);

  const reload = () =>
    Promise.all([templates.list(), taxTypes.list()]).then(([t, ty]) => {
      setAllTemplates(t);
      setAllTypes(ty);
      if (!activeTab && ty.length > 0) setActiveTab(ty[0].code);
      setLoading(false);
    });

  useEffect(() => { reload(); }, []);

  useEffect(() => {
    if (allTypes.length > 0 && !allTypes.find((t) => t.code === activeTab)) {
      setActiveTab(allTypes[0].code);
    }
  }, [allTypes]);

  const forType = allTemplates.filter((t) => t.tax_type === activeTab);

  const handleDeleteTemplate = async (id: number, label: string) => {
    if (!confirm(`Odstranit šablonu "${label}"?\nExistující případy se nezmění.`)) return;
    await templates.delete(id);
    reload();
  };

  const handleToggleRequired = async (t: DocumentTemplate) => {
    await templates.update(t.id, { required: !t.required });
    reload();
  };

  if (loading) return <p className="text-gray-400">Načítání…</p>;

  return (
    <div className="space-y-8">
      {/* Main tab switcher */}
      <div className="flex gap-1 border-b border-gray-200 mb-6">
        <button
          onClick={() => setMainTab('documents')}
          className={`px-5 py-2.5 text-sm font-semibold border-b-2 transition-colors -mb-px ${
            mainTab === 'documents' ? 'border-blue-600 text-blue-600' : 'border-transparent text-gray-500 hover:text-gray-800'
          }`}
        >
          Šablony podkladů
        </button>
        <button
          onClick={() => setMainTab('email')}
          className={`px-5 py-2.5 text-sm font-semibold border-b-2 transition-colors -mb-px ${
            mainTab === 'email' ? 'border-blue-600 text-blue-600' : 'border-transparent text-gray-500 hover:text-gray-800'
          }`}
        >
          Šablony e-mailů
        </button>
      </div>

      {mainTab === 'documents' && (
        <>
          {/* ---- Document templates ---- */}
          <section className="space-y-4">
            <div>
              <h1 className="text-2xl font-bold text-gray-900">Šablony podkladů</h1>
              <p className="text-sm text-gray-500 mt-1">
                Podklady, které se automaticky přidají při vytvoření nového případu daného typu.
                Změny se projeví pouze u nově vytvořených případů.
              </p>
            </div>

            {allTypes.length === 0 ? (
              <p className="text-sm text-gray-400">Nejprve přidejte typ případu níže.</p>
            ) : (
              <>
                <div className="flex flex-wrap gap-1 border-b border-gray-200">
                  {allTypes.map((t) => (
                    <button
                      key={t.code}
                      onClick={() => setActiveTab(t.code)}
                      className={`px-4 py-2 text-sm font-medium border-b-2 transition-colors -mb-px ${
                        activeTab === t.code
                          ? 'border-blue-600 text-blue-600'
                          : 'border-transparent text-gray-500 hover:text-gray-800'
                      }`}
                    >
                      {t.code}
                    </button>
                  ))}
                </div>

                <div className="bg-white rounded-xl border border-gray-200">
                  {forType.length === 0 && (
                    <p className="px-4 py-6 text-sm text-gray-400 text-center">
                      Žádné šablony pro typ <strong>{activeTab}</strong>. Přidejte první níže.
                    </p>
                  )}
                  <ul className="divide-y divide-gray-100">
                    {forType.map((tmpl) => (
                      <TemplateRow
                        key={tmpl.id}
                        template={tmpl}
                        onDelete={() => handleDeleteTemplate(tmpl.id, tmpl.label)}
                        onToggleRequired={() => handleToggleRequired(tmpl)}
                        onSaved={reload}
                      />
                    ))}
                  </ul>
                  <div className="border-t border-dashed border-gray-200 px-4 py-3">
                    <AddTemplateRow taxTypeCode={activeTab} onAdded={reload} />
                  </div>
                </div>
              </>
            )}
          </section>

          {/* ---- Tax / case types ---- */}
          <section className="space-y-4">
            <div>
              <h2 className="text-xl font-bold text-gray-900">Typy případů</h2>
              <p className="text-sm text-gray-500 mt-1">
                Typy daňových přiznání nebo agend, které tato kancelář zpracovává.
                Kód je trvalý identifikátor (nelze ho změnit po vytvoření); název se zobrazuje v celé aplikaci.
              </p>
            </div>

            <div className="bg-white rounded-xl border border-gray-200">
              <ul className="divide-y divide-gray-100">
                {allTypes.map((tt) => (
                  <TaxTypeRow key={tt.id} taxType={tt} onChanged={reload} />
                ))}
              </ul>
              <div className="border-t border-dashed border-gray-200 px-4 py-3">
                <AddTaxTypeRow onAdded={reload} />
              </div>
            </div>
          </section>
        </>
      )}

      {mainTab === 'email' && (
        <EmailTemplatesSection taxTypes={allTypes} />
      )}
    </div>
  );
}

// ---- Email templates section ----

function EmailTemplatesSection({ taxTypes: types }: { taxTypes: TaxTypeRecord[] }) {
  const [byType, setByType] = useState<Record<string, EmailTemplate>>({});
  const [activeTab, setActiveTab] = useState(types[0]?.code ?? '');
  const [loading, setLoading] = useState(true);

  const reload = () =>
    emailTemplates.list().then((list) => {
      const map: Record<string, EmailTemplate> = {};
      list.forEach((t) => { map[t.tax_type] = t; });
      setByType(map);
      setLoading(false);
    });

  useEffect(() => { reload(); }, []);

  if (types.length === 0) {
    return <p className="text-sm text-gray-400">Nejprve přidejte typ případu na záložce Šablony podkladů.</p>;
  }

  return (
    <section className="space-y-4">
      <div>
        <h1 className="text-2xl font-bold text-gray-900">Šablony e-mailů</h1>
        <p className="text-sm text-gray-500 mt-1">
          Vlastní text pro e-mail klientovi. Proměnné:{' '}
          <code className="bg-gray-100 px-1 rounded text-xs">{'{{salutation}}'}</code>{' '}
          <code className="bg-gray-100 px-1 rounded text-xs">{'{{tax_label}}'}</code>{' '}
          <code className="bg-gray-100 px-1 rounded text-xs">{'{{period}}'}</code>{' '}
          <code className="bg-gray-100 px-1 rounded text-xs">{'{{missing_docs}}'}</code>{' '}
          <code className="bg-gray-100 px-1 rounded text-xs">{'{{advisor_name}}'}</code>{' '}
          <code className="bg-gray-100 px-1 rounded text-xs">{'{{client_name}}'}</code>
        </p>
      </div>

      <div className="flex flex-wrap gap-1 border-b border-gray-200">
        {types.map((t) => (
          <button
            key={t.code}
            onClick={() => setActiveTab(t.code)}
            className={`px-4 py-2 text-sm font-medium border-b-2 transition-colors -mb-px ${
              activeTab === t.code
                ? 'border-blue-600 text-blue-600'
                : 'border-transparent text-gray-500 hover:text-gray-800'
            }`}
          >
            {t.code}
            {byType[t.code] && <span className="ml-1 text-xs text-green-600">✓</span>}
          </button>
        ))}
      </div>

      {!loading && activeTab && (
        <EmailTemplateEditor
          taxType={activeTab}
          template={byType[activeTab]}
          onSaved={reload}
        />
      )}
    </section>
  );
}

function EmailTemplateEditor({ taxType, template, onSaved }: {
  taxType: string;
  template: EmailTemplate | undefined;
  onSaved: () => void;
}) {
  const [subject, setSubject] = useState(template?.subject ?? '');
  const [body, setBody] = useState(template?.body_template ?? '');
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    setSubject(template?.subject ?? '');
    setBody(template?.body_template ?? '');
  }, [taxType, template?.subject, template?.body_template]);

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    await emailTemplates.upsert(taxType, { subject, body_template: body });
    setSaving(false);
    onSaved();
  };

  const remove = async () => {
    if (!confirm('Smazat šablonu? E-maily budou znovu generovány standardním způsobem.')) return;
    setDeleting(true);
    await emailTemplates.delete(taxType).catch(() => {});
    setDeleting(false);
    onSaved();
  };

  return (
    <form onSubmit={save} className="bg-white rounded-xl border border-gray-200 p-5 space-y-4">
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-semibold text-gray-700">Šablona pro: <span className="text-blue-600">{taxType}</span></h3>
        {template && (
          <button type="button" onClick={remove} disabled={deleting} className="text-xs text-red-400 hover:text-red-600 disabled:opacity-50">
            {deleting ? '…' : 'Smazat šablonu'}
          </button>
        )}
      </div>
      <div>
        <label className="block text-xs font-medium text-gray-600 mb-1">Předmět e-mailu (volitelný)</label>
        <input
          className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
          placeholder="např. Podklady pro {{tax_label}} {{period}}"
          value={subject}
          onChange={(e) => setSubject(e.target.value)}
        />
      </div>
      <div>
        <label className="block text-xs font-medium text-gray-600 mb-1">Text e-mailu</label>
        <textarea
          rows={14}
          className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-blue-500 resize-y"
          placeholder={`{{salutation}}\n\nobracím se na Vás v souvislosti se zpracováním {{tax_label}} za období {{period}}.\n\n{{missing_docs}}\n\nProsím o zaslání dokumentů co nejdříve.\n\nS pozdravem,\n{{advisor_name}}`}
          value={body}
          onChange={(e) => setBody(e.target.value)}
        />
      </div>
      <div className="flex gap-2">
        <button
          type="submit"
          disabled={saving || !body.trim()}
          className="bg-blue-600 text-white px-4 py-2 rounded-lg text-sm font-medium hover:bg-blue-700 disabled:opacity-50"
        >
          {saving ? 'Ukládám…' : 'Uložit šablonu'}
        </button>
        {!template && <p className="text-xs text-gray-400 self-center">Bez šablony se použije výchozí generátor.</p>}
      </div>
    </form>
  );
}

// ---- Template row ----

function TemplateRow({ template, onDelete, onToggleRequired, onSaved }: {
  template: DocumentTemplate;
  onDelete: () => void;
  onToggleRequired: () => void;
  onSaved: () => void;
}) {
  const [editing, setEditing] = useState(false);
  const [label, setLabel] = useState(template.label);

  useEffect(() => { setLabel(template.label); }, [template.label]);

  const save = async () => {
    setEditing(false);
    if (!label.trim() || label === template.label) { setLabel(template.label); return; }
    await templates.update(template.id, { label: label.trim() });
    onSaved();
  };

  const toggleVatOnly = async () => {
    await templates.update(template.id, { vat_payer_only: !template.vat_payer_only });
    onSaved();
  };

  return (
    <li className="flex items-center gap-3 px-4 py-2.5 group hover:bg-gray-50">
      <button
        onClick={onToggleRequired}
        title={template.required ? 'Povinné — kliknutím nastavit nepovinné' : 'Nepovinné — kliknutím nastavit povinné'}
        className={`shrink-0 text-xs px-2 py-0.5 rounded-full border font-medium ${
          template.required
            ? 'bg-red-50 text-red-600 border-red-200 hover:bg-red-100'
            : 'bg-gray-50 text-gray-400 border-gray-200 hover:bg-gray-100'
        }`}
      >
        {template.required ? 'povinné' : 'nepovinné'}
      </button>

      <button
        onClick={toggleVatOnly}
        title={template.vat_payer_only ? 'Jen pro plátce DPH — kliknutím zrušit' : 'Pro všechny klienty — kliknutím omezit na plátce DPH'}
        className={`shrink-0 text-xs px-2 py-0.5 rounded-full border font-medium ${
          template.vat_payer_only
            ? 'bg-blue-50 text-blue-600 border-blue-200 hover:bg-blue-100'
            : 'bg-gray-50 text-gray-300 border-gray-100 hover:bg-gray-100 hover:text-gray-500'
        }`}
      >
        DPH
      </button>

      {editing ? (
        <input
          autoFocus
          className="flex-1 text-sm border border-gray-300 rounded px-2 py-0.5 focus:outline-none focus:ring-2 focus:ring-blue-500"
          value={label}
          onChange={(e) => setLabel(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter') save(); if (e.key === 'Escape') { setLabel(template.label); setEditing(false); } }}
          onBlur={save}
        />
      ) : (
        <span
          className="flex-1 text-sm text-gray-800 cursor-pointer hover:text-blue-600"
          onDoubleClick={() => setEditing(true)}
          title="Poklikáním upravit název"
        >
          {template.label}
        </span>
      )}

      <div className="flex gap-2 opacity-0 group-hover:opacity-100 transition-opacity shrink-0">
        {!editing && (
          <button onClick={() => setEditing(true)} className="text-xs text-blue-400 hover:text-blue-600">
            upravit
          </button>
        )}
        <button onClick={onDelete} className="text-xs text-red-400 hover:text-red-600">smazat</button>
      </div>
    </li>
  );
}

function AddTemplateRow({ taxTypeCode, onAdded }: { taxTypeCode: string; onAdded: () => void }) {
  const [label, setLabel] = useState('');
  const [required, setRequired] = useState(true);
  const [vatPayerOnly, setVatPayerOnly] = useState(false);
  const [saving, setSaving] = useState(false);

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!label.trim()) return;
    setSaving(true);
    await templates.create({ tax_type: taxTypeCode, label: label.trim(), required, vat_payer_only: vatPayerOnly });
    setLabel('');
    setRequired(true);
    setVatPayerOnly(false);
    setSaving(false);
    onAdded();
  };

  return (
    <form onSubmit={save} className="flex gap-2 items-center flex-wrap">
      <input
        className="flex-1 min-w-40 text-sm border border-gray-300 rounded-lg px-3 py-1.5 focus:outline-none focus:ring-2 focus:ring-blue-500"
        placeholder="Název nového podkladu…"
        value={label}
        onChange={(e) => setLabel(e.target.value)}
      />
      <label className="flex items-center gap-1 text-xs text-gray-600 whitespace-nowrap">
        <input type="checkbox" checked={required} onChange={(e) => setRequired(e.target.checked)} />
        povinné
      </label>
      <label className="flex items-center gap-1 text-xs text-gray-600 whitespace-nowrap">
        <input type="checkbox" checked={vatPayerOnly} onChange={(e) => setVatPayerOnly(e.target.checked)} />
        jen DPH plátci
      </label>
      <button
        type="submit"
        disabled={saving || !label.trim()}
        className="bg-blue-600 text-white px-3 py-1.5 rounded-lg text-sm font-medium hover:bg-blue-700 disabled:opacity-50 whitespace-nowrap"
      >
        {saving ? '…' : '+ Přidat'}
      </button>
    </form>
  );
}

// ---- Tax type rows ----

function TaxTypeRow({ taxType, onChanged }: { taxType: TaxTypeRecord; onChanged: () => void }) {
  const [editing, setEditing] = useState(false);
  const [label, setLabel] = useState(taxType.label);
  const [formula, setFormula] = useState(taxType.deadline_formula ?? '');
  const [error, setError] = useState('');

  useEffect(() => {
    setLabel(taxType.label);
    setFormula(taxType.deadline_formula ?? '');
  }, [taxType.label, taxType.deadline_formula]);

  const saveLabel = async () => {
    setEditing(false);
    setError('');
    if (!label.trim() || label === taxType.label) { setLabel(taxType.label); return; }
    await taxTypes.update(taxType.id, { label: label.trim() });
    onChanged();
  };

  const saveFormula = async (val: string) => {
    setFormula(val);
    await taxTypes.update(taxType.id, { deadline_formula: val || null });
    onChanged();
  };

  const handleDelete = async () => {
    setError('');
    try {
      await taxTypes.delete(taxType.id);
      onChanged();
    } catch (e: any) {
      setError(e.message);
    }
  };

  return (
    <li className="px-4 py-3 group hover:bg-gray-50">
      <div className="flex items-center gap-3">
        <span className="shrink-0 font-mono text-xs font-semibold bg-gray-100 text-gray-700 px-2 py-1 rounded">
          {taxType.code}
        </span>

        {editing ? (
          <input
            autoFocus
            className="flex-1 text-sm border border-gray-300 rounded px-2 py-0.5 focus:outline-none focus:ring-2 focus:ring-blue-500"
            value={label}
            onChange={(e) => setLabel(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter') saveLabel(); if (e.key === 'Escape') { setLabel(taxType.label); setEditing(false); } }}
            onBlur={saveLabel}
          />
        ) : (
          <span
            className="flex-1 text-sm text-gray-700 cursor-pointer hover:text-blue-600"
            onDoubleClick={() => setEditing(true)}
            title="Poklikáním upravit název"
          >
            {taxType.label}
          </span>
        )}

        <div className="flex gap-2 opacity-0 group-hover:opacity-100 transition-opacity shrink-0">
          {!editing && (
            <button onClick={() => setEditing(true)} className="text-xs text-blue-400 hover:text-blue-600">
              přejmenovat
            </button>
          )}
          <button
            onClick={handleDelete}
            className="text-xs text-red-400 hover:text-red-600"
            title="Smazat typ (jen pokud není použit v žádném případě)"
          >
            smazat
          </button>
        </div>
      </div>

      <div className="mt-1.5 flex flex-wrap items-center gap-2 pl-14">
        <span className="text-xs text-gray-400 shrink-0">Vzorec termínu:</span>
        <select
          value={formula}
          onChange={(e) => saveFormula(e.target.value)}
          className="text-xs border border-gray-200 rounded px-2 py-0.5 text-gray-600 focus:outline-none focus:ring-1 focus:ring-blue-400 bg-white"
        >
          <option value="">— bez vzorce —</option>
          {(Object.entries(FORMULA_LABELS) as [string, string][]).map(([k, v]) => (
            <option key={k} value={k}>{v}</option>
          ))}
        </select>
        {formula && formulaPreview(formula) && (
          <span className="text-xs text-blue-500 italic">{formulaPreview(formula)}</span>
        )}
      </div>

      {error && <p className="mt-1 text-xs text-red-600">{error}</p>}
    </li>
  );
}

function AddTaxTypeRow({ onAdded }: { onAdded: () => void }) {
  const [code, setCode] = useState('');
  const [label, setLabel] = useState('');
  const [formula, setFormula] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!code.trim() || !label.trim()) return;
    setSaving(true);
    setError('');
    try {
      await taxTypes.create({ code: code.trim().toUpperCase(), label: label.trim(), deadline_formula: formula || null });
      setCode('');
      setLabel('');
      setFormula('');
      onAdded();
    } catch (err: any) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={save} className="space-y-2">
      <div className="flex gap-2 items-center flex-wrap">
        <input
          className="w-28 text-sm font-mono border border-gray-300 rounded-lg px-3 py-1.5 focus:outline-none focus:ring-2 focus:ring-blue-500 uppercase"
          placeholder="KÓD"
          value={code}
          maxLength={20}
          onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9_]/g, ''))}
          title="Krátký kód — jen velká písmena, číslice a podtržítko"
        />
        <input
          className="flex-1 min-w-40 text-sm border border-gray-300 rounded-lg px-3 py-1.5 focus:outline-none focus:ring-2 focus:ring-blue-500"
          placeholder="Plný název (např. Přiznání k dani darovací)"
          value={label}
          onChange={(e) => setLabel(e.target.value)}
        />
        <select
          value={formula}
          onChange={(e) => setFormula(e.target.value)}
          className="text-sm border border-gray-300 rounded-lg px-3 py-1.5 focus:outline-none focus:ring-2 focus:ring-blue-500 bg-white"
        >
          <option value="">— bez vzorce termínu —</option>
          {(Object.entries(FORMULA_LABELS) as [string, string][]).map(([k, v]) => (
            <option key={k} value={k}>{v}</option>
          ))}
        </select>
        <button
          type="submit"
          disabled={saving || !code.trim() || !label.trim()}
          className="bg-blue-600 text-white px-3 py-1.5 rounded-lg text-sm font-medium hover:bg-blue-700 disabled:opacity-50 whitespace-nowrap"
        >
          {saving ? '…' : '+ Přidat typ'}
        </button>
      </div>
      {formula && formulaPreview(formula) && (
        <p className="text-xs text-blue-500 italic">{formulaPreview(formula)}</p>
      )}
      {error && <p className="text-xs text-red-600">{error}</p>}
      <p className="text-xs text-gray-400">
        Kód je trvalý identifikátor (např. <code className="bg-gray-100 px-1 rounded">DAN_DED</code>). Název a vzorec termínu lze kdykoliv změnit.
      </p>
    </form>
  );
}
