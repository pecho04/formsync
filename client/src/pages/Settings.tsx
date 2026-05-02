import { useEffect, useRef, useState } from 'react';
import { settings, downloadBackup, restoreFromBackup, type AppSettings } from '../api';
import { useToast } from '../components/Toast';
import { useRefreshSettings } from '../context/AppSettingsContext';
import { SHORTCUTS } from '../components/ShortcutsModal';
import { StageManager } from '../components/StageManager';

const EMPTY: AppSettings = {
  advisor_name: '',
  advisor_email: '',
  firm_name: '',
  auto_recurring: '0',
  stuck_threshold_days: '7',
  hidden_stages: '',
  stage_label_overrides: '{}',
};

export function SettingsPage() {
  const { toast } = useToast();
  const refreshSettings = useRefreshSettings();
  const [form, setForm] = useState<AppSettings>(EMPTY);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [backingUp, setBackingUp] = useState(false);
  const [restoring, setRestoring] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    settings.get().then((s) => { setForm({ ...EMPTY, ...s }); setLoading(false); });
  }, []);

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    await settings.update(form);
    setSaving(false);
    refreshSettings();
    toast('Nastavení uloženo');
  };

  const backup = async () => {
    setBackingUp(true);
    try {
      await downloadBackup();
      toast('Záloha stažena');
    } catch (e: any) {
      toast(e.message, 'error');
    } finally {
      setBackingUp(false);
    }
  };

  const restore = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!confirm(`Obnovit databázi ze souboru „${file.name}"?\n\nAktuální data budou zálohovana a přepsána. Server se automaticky restartuje.`)) {
      if (fileInputRef.current) fileInputRef.current.value = '';
      return;
    }
    setRestoring(true);
    try {
      await restoreFromBackup(file);
      window.location.reload();
    } catch (e: any) {
      toast(e.message, 'error');
      setRestoring(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const inp = 'w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500';

  if (loading) return <p className="text-gray-400">Načítání…</p>;

  return (
    <div className="max-w-4xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-gray-900">Nastavení</h1>
        <p className="text-sm text-gray-500 mt-1">Profil poradkyně, chování aplikace a záloha dat.</p>
      </div>

      <form onSubmit={save} className="space-y-6">
        {/* Row 1: Profile + Workflow side by side */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Profile */}
          <section className="bg-white rounded-xl border border-gray-200 p-6 space-y-5">
            <h2 className="text-sm font-semibold text-gray-700 uppercase tracking-wide">Profil poradkyně</h2>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Jméno poradkyně / poradce</label>
              <input
                className={inp}
                value={form.advisor_name}
                onChange={(e) => setForm({ ...form, advisor_name: e.target.value })}
                placeholder="Ing. Jana Nováková"
              />
              <p className="text-xs text-gray-400 mt-1">Zobrazí se v podpisu generovaných e-mailů.</p>
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">E-mailová adresa</label>
              <input
                type="email"
                className={inp}
                value={form.advisor_email}
                onChange={(e) => setForm({ ...form, advisor_email: e.target.value })}
                placeholder="poradkyne@kancelar.cz"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Název kanceláře / firmy</label>
              <input
                className={inp}
                value={form.firm_name}
                onChange={(e) => setForm({ ...form, firm_name: e.target.value })}
                placeholder="Daňová kancelář Nováková s.r.o."
              />
            </div>
          </section>

          {/* Workflow settings */}
          <section className="bg-white rounded-xl border border-gray-200 p-6 space-y-5">
            <h2 className="text-sm font-semibold text-gray-700 uppercase tracking-wide">Chování aplikace</h2>

            <div className="flex items-start gap-3">
              <input
                type="checkbox"
                id="auto_recurring"
                checked={form.auto_recurring === '1'}
                onChange={(e) => setForm({ ...form, auto_recurring: e.target.checked ? '1' : '0' })}
                className="mt-0.5 rounded"
              />
              <div>
                <label htmlFor="auto_recurring" className="block text-sm font-medium text-gray-700 cursor-pointer">
                  Automaticky vytvořit případ pro další období po archivaci
                </label>
                <p className="text-xs text-gray-400 mt-0.5">
                  Když archivujete případ, automaticky se vytvoří nový případ pro následující období.
                  Případ se vytvoří jen pokud pro dané období ještě neexistuje.
                </p>
              </div>
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Prahová hodnota pro varování „uvízlý případ" (dny)
              </label>
              <input
                type="number"
                min="1"
                max="365"
                className={`${inp} w-32`}
                value={form.stuck_threshold_days}
                onChange={(e) => setForm({ ...form, stuck_threshold_days: e.target.value })}
              />
              <p className="text-xs text-gray-400 mt-1">
                Případ, který je ve stejném stavu déle než tento počet dní, bude označen jako uvízlý (⚠).
              </p>
            </div>
          </section>
        </div>

        <button
          type="submit"
          disabled={saving}
          className="bg-blue-600 text-white px-5 py-2 rounded-lg text-sm font-medium hover:bg-blue-700 disabled:opacity-50"
        >
          {saving ? 'Ukládám…' : 'Uložit nastavení'}
        </button>
      </form>

      {/* Stage manager — full width */}
      <StageManager />

      {/* Row 3: Backup + Shortcuts side by side */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Backup & Restore */}
        <section className="bg-white rounded-xl border border-gray-200 p-6 space-y-4">
          <h2 className="text-sm font-semibold text-gray-700 uppercase tracking-wide">Záloha a obnova dat</h2>

          <div className="space-y-2">
            <p className="text-sm text-gray-500">
              Stáhněte kompletní zálohu databáze jako soubor <code className="bg-gray-100 px-1 rounded">.db</code>.
            </p>
            <button
              onClick={backup}
              disabled={backingUp}
              className="bg-gray-800 text-white px-5 py-2 rounded-lg text-sm font-medium hover:bg-gray-700 disabled:opacity-50 flex items-center gap-2"
            >
              <span>↓</span>
              {backingUp ? 'Připravuji zálohu…' : 'Stáhnout zálohu databáze'}
            </button>
          </div>

          <div className="pt-4 border-t border-gray-100 space-y-2">
            <p className="text-sm text-gray-500">
              Obnovte data z dřívější zálohy. Před obnovením bude automaticky zálohována aktuální databáze.
              <strong className="text-orange-600 block mt-1">Aktuální data budou přepsána.</strong>
            </p>
            <label className={`inline-flex items-center gap-2 bg-orange-600 text-white px-5 py-2 rounded-lg text-sm font-medium hover:bg-orange-700 cursor-pointer ${restoring ? 'opacity-50 pointer-events-none' : ''}`}>
              <span>↑</span>
              {restoring ? 'Obnovuji…' : 'Nahrát zálohu pro obnovu'}
              <input
                ref={fileInputRef}
                type="file"
                accept=".db"
                className="sr-only"
                onChange={restore}
                disabled={restoring}
              />
            </label>
          </div>
        </section>

        {/* Keyboard shortcuts reference */}
        <section className="bg-white rounded-xl border border-gray-200 p-6 space-y-3">
          <h2 className="text-sm font-semibold text-gray-700 uppercase tracking-wide">Klávesové zkratky</h2>
          <table className="w-full text-sm">
            <tbody className="divide-y divide-gray-100">
              {SHORTCUTS.map((s) => (
                <tr key={s.keys}>
                  <td className="py-2 pr-4 w-24">
                    <kbd className="inline-flex items-center gap-1 px-2 py-0.5 bg-gray-100 border border-gray-300 rounded text-xs font-mono font-semibold text-gray-700">
                      {s.keys}
                    </kbd>
                  </td>
                  <td className="py-2 text-gray-600">{s.description}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="text-xs text-gray-400">Zkratky jsou neaktivní při psaní do polí. Stiskněte <kbd className="px-1.5 py-0.5 bg-gray-100 border border-gray-300 rounded text-xs">?</kbd> pro zobrazení nápovědy kdekoli v aplikaci.</p>
        </section>
      </div>
    </div>
  );
}
