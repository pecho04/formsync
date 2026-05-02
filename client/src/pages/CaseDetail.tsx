import { useEffect, useRef, useState, useCallback } from 'react';
import { useParams, Link, useNavigate } from 'react-router-dom';
import { cases, clients, taxTypes, type Case, type Client, type Document, type DocStatus, type EmailLogEntry, type PhoneLogEntry, type TaxTypeRecord, type StageLogEntry } from '../api';
import { StageBadge, useStageLabels } from '../components/Badge';
import { computeNextPeriod, computeDeadline, deadlineUrgency } from '../utils/deadline';
import { useToast } from '../components/Toast';
import { useAppSettings } from '../context/AppSettingsContext';
import { useStages } from '../context/StagesContext';

export function CaseDetail() {
  const { id } = useParams<{ id: string }>();
  const caseId = Number(id);
  const navigate = useNavigate();
  const { toast } = useToast();
  const appSettings = useAppSettings();
  const stages = useStages();
  const stuckDays = parseInt(appSettings.stuck_threshold_days || '7', 10);

  // Derived from stages context — no longer from appSettings
  const stageOrder = stages.map((s) => s.code);
  const hiddenStages = new Set(stages.filter((s) => s.hidden).map((s) => s.code));
  const deliveryRoles = new Set(['submitted', 'delivery_verified', 'archived']);
  const deliveryStages = new Set(stages.filter((s) => s.role && deliveryRoles.has(s.role)).map((s) => s.code));
  const stageLabels = useStageLabels();

  const [kase, setKase] = useState<Case | null>(null);
  const [client, setClient] = useState<Client | null>(null);
  const [taxTypeList, setTaxTypeList] = useState<TaxTypeRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [stageNote, setStageNote] = useState('');
  const [advancing, setAdvancing] = useState(false);
  const [emailDraft, setEmailDraft] = useState<string | null>(null);
  const [draftLoading, setDraftLoading] = useState(false);
  const [copied, setCopied] = useState(false);
  const [emailLog, setEmailLog] = useState<EmailLogEntry[]>([]);
  const [phoneLog, setPhoneLog] = useState<PhoneLogEntry[]>([]);
  const [logging, setLogging] = useState(false);
  const [expandedLogId, setExpandedLogId] = useState<number | null>(null);
  const [followUpDue, setFollowUpDue] = useState('');
  const [delivery, setDelivery] = useState({ delivery_ref: '', delivery_date: '', delivery_note: '' });
  const [deliverySaving, setDeliverySaving] = useState(false);
  const [p7sVerifying, setP7sVerifying] = useState(false);
  const [p7sUploading, setP7sUploading] = useState(false);
  const [showClone, setShowClone] = useState(false);
  const p7sInputRef = useRef<HTMLInputElement>(null);

  const reload = () =>
    cases.get(caseId).then((c) => { setKase(c); setLoading(false); });

  const reloadEmailLog = () =>
    cases.getEmailLog(caseId).then(setEmailLog);

  const reloadPhoneLog = () =>
    cases.getPhoneLog(caseId).then(setPhoneLog);

  // Keyboard shortcut: 'e' advances to next stage
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (['INPUT', 'TEXTAREA', 'SELECT'].includes(tag)) return;
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.key === 'e') {
        e.preventDefault();
        advanceStage();
      }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, []);

  useEffect(() => {
    Promise.all([cases.get(caseId), taxTypes.list(), cases.getEmailLog(caseId), cases.getPhoneLog(caseId)]).then(([c, tt, log, plog]) => {
      setKase(c);
      setTaxTypeList(tt);
      setEmailLog(log);
      setPhoneLog(plog);
      setLoading(false);
      clients.get(c.client_id).then(setClient);
    });
  }, [caseId]);

  useEffect(() => {
    if (kase) {
      setDelivery({
        delivery_ref: kase.delivery_ref ?? '',
        delivery_date: kase.delivery_date ?? '',
        delivery_note: kase.delivery_note ?? '',
      });
    }
  }, [kase?.delivery_ref, kase?.delivery_date, kase?.delivery_note, kase?.p7s_verified, kase?.p7s_verified_at]);

  const advanceStage = async () => {
    if (!kase) return;
    const idx = stageOrder.indexOf(kase.stage);
    if (idx === stageOrder.length - 1) return;
    setAdvancing(true);
    await cases.setStage(caseId, stageOrder[idx + 1], stageNote || undefined);
    setStageNote('');
    await reload();
    setAdvancing(false);
  };

  const setStage = async (stage: Stage) => {
    setAdvancing(true);
    await cases.setStage(caseId, stage);
    await reload();
    setAdvancing(false);
  };

  const loadDraft = async () => {
    setDraftLoading(true);
    const res = await cases.getEmailDraft(caseId);
    setEmailDraft(res.draft ?? res.message ?? null);
    setDraftLoading(false);
  };

  const copyDraft = () => {
    if (!emailDraft) return;
    navigator.clipboard.writeText(emailDraft);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const markEmailSent = async () => {
    setLogging(true);
    await cases.logEmail(caseId, emailDraft ?? '', followUpDue || null);
    setFollowUpDue('');
    await reloadEmailLog();
    setLogging(false);
    toast('E-mail označen jako odeslaný');
  };

  const mergeKase = (updated: Case) =>
    setKase((prev) => prev ? { ...updated, documents: prev.documents, stageLog: prev.stageLog } : updated);

  const saveDelivery = async (e: React.FormEvent) => {
    e.preventDefault();
    setDeliverySaving(true);
    const updated = await cases.updateDelivery(caseId, {
      delivery_ref: delivery.delivery_ref || undefined,
      delivery_date: delivery.delivery_date || undefined,
      delivery_note: delivery.delivery_note || undefined,
    });
    mergeKase(updated);
    setDeliverySaving(false);
    toast('Informace o doručení uloženy');
  };

  const toggleP7s = async () => {
    if (!kase) return;
    setP7sVerifying(true);
    const updated = await cases.updateDelivery(caseId, { p7s_verified: !kase.p7s_verified });
    mergeKase(updated);
    setP7sVerifying(false);
    toast(updated.p7s_verified ? 'P7S označeno jako ověřeno' : 'P7S ověření zrušeno');
  };

  const handleP7sUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setP7sUploading(true);
    try {
      const updated = await cases.uploadP7s(caseId, file);
      mergeKase(updated);
      toast('P7S soubor nahrán');
    } catch (err: unknown) {
      toast(err instanceof Error ? err.message : 'Nahrání selhalo', 'error');
    } finally {
      setP7sUploading(false);
      if (p7sInputRef.current) p7sInputRef.current.value = '';
    }
  };

  const removeP7s = async () => {
    if (!confirm('Odstranit nahraný P7S soubor?')) return;
    setP7sUploading(true);
    try {
      const updated = await cases.deleteP7s(caseId);
      mergeKase(updated);
      toast('P7S soubor odstraněn');
    } catch (err: unknown) {
      toast(err instanceof Error ? err.message : 'Odstranění selhalo', 'error');
    } finally {
      setP7sUploading(false);
    }
  };

  if (loading) return <p className="text-gray-400">Načítání…</p>;
  if (!kase) return <p className="text-red-500">Případ nenalezen.</p>;

  const docs = kase.documents ?? [];
  const standardDocs = docs.filter((d) => !d.is_custom);
  const customDocs = docs.filter((d) => d.is_custom);
  const missingRequired = docs.filter((d) => d.required && d.status !== 'received');
  const stageIdx = stageOrder.indexOf(kase.stage);
  const canAdvance = stageIdx < stageOrder.length - 1;

  // Stage time tracking
  const stageLog = kase.stageLog ?? [];
  const lastEntry = [...stageLog].reverse().find((e) => e.to_stage === kase.stage);
  const daysInStage = lastEntry
    ? Math.floor((Date.now() - new Date(lastEntry.created_at).getTime()) / 86400000)
    : null;
  const isStuck = daysInStage !== null && daysInStage >= stuckDays && kase.stage !== 'ARCHIVED';

  // Clone case (next period)
  const taxTypeRecord = taxTypeList.find((t) => t.code === kase.tax_type);
  const nextPeriod = computeNextPeriod(kase.period, taxTypeRecord?.deadline_formula);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-start justify-between no-print">
        <div>
          <Link to={`/clients/${kase.client_id}`} className="text-sm text-blue-500 hover:underline">
            ← {kase.client_name}
          </Link>
          <h1 className="text-2xl font-bold text-gray-900 mt-1">
            {kase.tax_type} — {kase.period}
          </h1>
          <div className="flex items-center gap-3 mt-2">
            <StageBadge stage={kase.stage} />
            {kase.deadline && (
              <span className={`text-sm ${deadlineUrgency(kase.deadline) === 'overdue' && kase.stage !== 'ARCHIVED' ? 'text-red-600 font-medium' : 'text-gray-500'}`}>
                Termín: {kase.deadline}
              </span>
            )}
            {daysInStage !== null && daysInStage > 0 && (
              <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${
                isStuck ? 'bg-red-100 text-red-700' : 'bg-gray-100 text-gray-500'
              }`}>
                {daysInStage} {daysInStage === 1 ? 'den' : 'dní'} v tomto stavu{isStuck && ' ⚠'}
              </span>
            )}
          </div>
        </div>
        <div className="flex gap-2 items-center">
          {nextPeriod && (
            <button
              onClick={() => setShowClone(true)}
              className="text-sm text-gray-500 border border-gray-200 rounded-lg px-3 py-1.5 hover:bg-gray-50 hover:text-gray-800"
              title={`Vytvořit případ pro ${nextPeriod}`}
            >
              + Další období ({nextPeriod})
            </button>
          )}
          <button
            onClick={() => window.print()}
            className="no-print text-sm text-gray-400 hover:text-gray-700 border border-gray-200 rounded-lg px-3 py-1.5 hover:bg-gray-50"
            title="Vytisknout souhrn případu"
          >
            Tisk
          </button>
        </div>
      </div>

      {/* Clone modal */}
      {showClone && nextPeriod && (
        <CloneCaseModal
          kase={kase}
          nextPeriod={nextPeriod}
          formula={taxTypeRecord?.deadline_formula}
          onDone={(newId) => { setShowClone(false); if (newId) navigate(`/cases/${newId}`); }}
        />
      )}

      {/* Inline case notes */}
      <CaseNotesEditor kase={kase} onSaved={setKase} />

      {/* Stage pipeline */}
      <div className="bg-white rounded-xl border border-gray-200 p-5 no-print">
        <h2 className="text-sm font-semibold text-gray-700 mb-3 uppercase tracking-wide">Průběh zpracování</h2>
        <div className="flex flex-wrap gap-1 mb-4">
          {stageOrder.filter((s) => !hiddenStages.has(s) || s === kase.stage).map((s) => {
            const i = stageOrder.indexOf(s);
            const isCurrent = s === kase.stage;
            const isDone = i < stageIdx;
            return (
              <button
                key={s}
                onClick={() => !isCurrent && setStage(s)}
                title={stageLabels[s]}
                className={`flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-medium transition-colors border no-print
                  ${isCurrent ? 'bg-blue-600 text-white border-blue-600' :
                    isDone ? 'bg-green-100 text-green-700 border-green-200 hover:bg-green-200' :
                    'bg-gray-50 text-gray-400 border-gray-200 hover:bg-gray-100'}`}
              >
                {isDone && <span>✓</span>}
                {stageLabels[s] ?? s}
              </button>
            );
          })}
        </div>
        {canAdvance && (
          <div className="flex gap-2 items-center no-print">
            <input
              className="border border-gray-300 rounded-lg px-3 py-1.5 text-sm flex-1 focus:outline-none focus:ring-2 focus:ring-blue-500"
              placeholder="Poznámka ke kroku (volitelné)"
              value={stageNote}
              onChange={(e) => setStageNote(e.target.value)}
            />
            <button
              onClick={advanceStage}
              disabled={advancing}
              className="bg-blue-600 text-white px-4 py-1.5 rounded-lg text-sm font-medium hover:bg-blue-700 disabled:opacity-50 whitespace-nowrap"
              title="Posunout do dalšího stavu (e)"
            >
              {advancing ? '…' : `Posunout → ${stageLabels[stageOrder[stageIdx + 1]] ?? stageOrder[stageIdx + 1]}`}
            </button>
          </div>
        )}
      </div>

      {/* Documents */}
      <div className="bg-white rounded-xl border border-gray-200 p-5 space-y-5 no-print">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold text-gray-700 uppercase tracking-wide">Podklady</h2>
          {missingRequired.length > 0 ? (
            <span className="text-xs text-orange-600 font-medium">
              {missingRequired.length} povinných podkladů chybí nebo je neúplných
            </span>
          ) : (
            <span className="text-xs text-green-600 font-medium">✓ Vše kompletní</span>
          )}
        </div>

        {standardDocs.length > 0 && (
          <div className="space-y-1">
            <p className="text-xs font-medium text-gray-400 uppercase tracking-wide mb-2">Standardní podklady</p>
            {standardDocs.map((doc) => (
              <DocRow key={doc.id} doc={doc} caseId={caseId} onChanged={reload} canDelete={false} />
            ))}
          </div>
        )}

        <div className="space-y-1">
          <div className="flex items-center justify-between mb-2">
            <p className="text-xs font-medium text-gray-400 uppercase tracking-wide">Vlastní podklady</p>
          </div>
          {customDocs.map((doc) => (
            <DocRow key={doc.id} doc={doc} caseId={caseId} onChanged={reload} canDelete />
          ))}
          <AddDocRow caseId={caseId} onAdded={reload} />
        </div>
      </div>

      {/* Email draft + sent log */}
      <div className="bg-white rounded-xl border border-gray-200 p-5 no-print">
        <div className="flex items-center justify-between mb-3">
          <h2 className="text-sm font-semibold text-gray-700 uppercase tracking-wide">E-mail klientovi</h2>
          <button
            onClick={loadDraft}
            disabled={draftLoading}
            className="text-sm text-blue-600 hover:underline disabled:opacity-50"
          >
            {draftLoading ? 'Generuji…' : 'Vygenerovat e-mail'}
          </button>
        </div>
        {!client?.contact_email && (
          <p className="text-xs text-gray-400 mb-3">
            Kontaktní e-mail klienta není nastaven.{' '}
            <Link to={`/clients/${kase.client_id}`} className="text-blue-500 hover:underline">Nastavit v profilu klienta</Link>
          </p>
        )}
        {emailDraft && (
          <div className="relative">
            <pre className="bg-gray-50 border border-gray-200 rounded-lg p-4 text-sm whitespace-pre-wrap font-sans leading-relaxed text-gray-800">
              {emailDraft}
            </pre>
            <button
              onClick={copyDraft}
              className="absolute top-2 right-2 text-xs bg-white border border-gray-200 rounded px-2 py-1 hover:bg-gray-50"
            >
              {copied ? 'Zkopírováno!' : 'Kopírovat'}
            </button>
          </div>
        )}
        {client?.contact_email && (
          <div className="mt-3">
            <a
              href={`mailto:${client.contact_email}?subject=${encodeURIComponent(`${kase.tax_type} ${kase.period} – podklady`)}${emailDraft ? `&body=${encodeURIComponent(emailDraft)}` : ''}`}
              className="inline-flex items-center gap-2 bg-blue-50 hover:bg-blue-100 text-blue-700 text-sm font-medium px-3 py-1.5 rounded-lg transition-colors"
              title={`Otevřít v e-mailovém klientovi: ${client.contact_email}`}
            >
              ✉ Napsat na {client.contact_email}
            </a>
          </div>
        )}

        <div className="mt-4 pt-4 border-t border-gray-100">
          <div className="flex items-center gap-3 mb-3 flex-wrap">
            <p className="text-xs text-gray-500 flex-1 min-w-48">
              Tlačítko níže zaznamená čas odeslání.{' '}
              <strong>E-mail se automaticky neodešle</strong> — slouží pouze pro evidenci.
            </p>
            <div className="flex items-center gap-2 shrink-0">
              <label className="text-xs text-gray-500 whitespace-nowrap">Připomenutí:</label>
              <input
                type="date"
                className="text-xs border border-gray-300 rounded px-2 py-1 focus:outline-none focus:ring-1 focus:ring-blue-400"
                value={followUpDue}
                onChange={(e) => setFollowUpDue(e.target.value)}
                title="Datum připomenutí odpovědi klienta"
              />
            </div>
            <button
              onClick={markEmailSent}
              disabled={logging}
              className="shrink-0 bg-green-600 text-white px-4 py-1.5 rounded-lg text-sm font-medium hover:bg-green-700 disabled:opacity-50 whitespace-nowrap"
            >
              {logging ? '…' : 'Označit jako odesláno'}
            </button>
          </div>
          {emailLog.length > 0 && (
            <ol className="space-y-1">
              {emailLog.map((entry) => {
                const dueDate = entry.follow_up_due;
                const isOverdue = dueDate && dueDate < new Date().toISOString().slice(0, 10);
                return (
                  <li key={entry.id}>
                    <button
                      className="w-full text-left flex gap-3 text-xs text-gray-500 hover:bg-gray-50 rounded px-1 py-0.5"
                      onClick={() => setExpandedLogId(expandedLogId === entry.id ? null : entry.id)}
                    >
                      <span className="text-gray-400 whitespace-nowrap shrink-0">
                        {entry.sent_at.slice(0, 16).replace('T', ' ')}
                      </span>
                      <span className="text-green-600 font-medium shrink-0">Odesláno</span>
                      {dueDate && (
                        <span className={`shrink-0 font-medium ${isOverdue ? 'text-red-600' : 'text-orange-500'}`}>
                          ⏰ {dueDate}
                        </span>
                      )}
                      {entry.draft_text && expandedLogId !== entry.id && (
                        <span className="text-gray-400 truncate">
                          — {entry.draft_text.slice(0, 80)}…
                        </span>
                      )}
                      {entry.draft_text && (
                        <span className="ml-auto text-gray-300 shrink-0">{expandedLogId === entry.id ? '▲' : '▼'}</span>
                      )}
                    </button>
                    {expandedLogId === entry.id && entry.draft_text && (
                      <pre className="mt-1 ml-4 text-xs text-gray-600 bg-gray-50 border border-gray-100 rounded p-3 whitespace-pre-wrap font-sans">
                        {entry.draft_text}
                      </pre>
                    )}
                  </li>
                );
              })}
            </ol>
          )}
        </div>
      </div>

      {/* Phone log */}
      <PhoneLogSection caseId={caseId} phoneLog={phoneLog} onLogged={reloadPhoneLog} />

      {/* Delivery info — visible from SUBMITTED onward */}
      {deliveryStages.has(kase.stage) && (
        <div className="bg-white rounded-xl border border-gray-200 p-5 no-print">
          <h2 className="text-sm font-semibold text-gray-700 uppercase tracking-wide mb-4">Doručení (P7S / datová schránka)</h2>
          <form onSubmit={saveDelivery} className="space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-gray-600 mb-1">Referenční číslo</label>
                <input
                  className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                  placeholder="např. DS-2024-001"
                  value={delivery.delivery_ref}
                  onChange={(e) => setDelivery({ ...delivery, delivery_ref: e.target.value })}
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-600 mb-1">Datum doručení</label>
                <input
                  type="date"
                  className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                  value={delivery.delivery_date}
                  onChange={(e) => setDelivery({ ...delivery, delivery_date: e.target.value })}
                />
              </div>
            </div>
            <div>
              <label className="block text-xs font-medium text-gray-600 mb-1">Poznámka k doručení</label>
              <input
                className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                placeholder="Volitelná poznámka…"
                value={delivery.delivery_note}
                onChange={(e) => setDelivery({ ...delivery, delivery_note: e.target.value })}
              />
            </div>
            <div className="flex items-center gap-3 flex-wrap">
              <button
                type="submit"
                disabled={deliverySaving}
                className="no-print bg-blue-600 text-white px-4 py-2 rounded-lg text-sm font-medium hover:bg-blue-700 disabled:opacity-50"
              >
                {deliverySaving ? 'Ukládám…' : 'Uložit doručení'}
              </button>
              <button
                type="button"
                onClick={toggleP7s}
                disabled={p7sVerifying || p7sUploading}
                className={`no-print flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium border transition-colors disabled:opacity-50 ${
                  kase.p7s_verified
                    ? 'bg-green-50 border-green-300 text-green-700 hover:bg-green-100'
                    : 'bg-gray-50 border-gray-300 text-gray-500 hover:bg-gray-100'
                }`}
              >
                {kase.p7s_verified ? '✓ P7S ověřeno' : 'Neověřeno'}
              </button>
              {!!kase.p7s_verified && kase.p7s_verified_at && (
                <span className="text-xs text-gray-400">
                  {kase.p7s_verified_at.slice(0, 16).replace('T', ' ')}
                </span>
              )}
            </div>
            {/* P7S file */}
            <div className="flex items-center gap-3 flex-wrap pt-1">
              {kase.p7s_file_name ? (
                <>
                  <span className="text-xs text-gray-500">
                    📎 <button
                      type="button"
                      onClick={() => cases.downloadP7s(caseId)}
                      className="text-blue-600 hover:underline"
                    >
                      {kase.p7s_file_name}
                    </button>
                  </span>
                  <button
                    type="button"
                    onClick={removeP7s}
                    disabled={p7sUploading}
                    className="text-xs text-red-400 hover:text-red-600 disabled:opacity-50"
                  >
                    Odstranit soubor
                  </button>
                </>
              ) : (
                <>
                  <input
                    ref={p7sInputRef}
                    type="file"
                    accept=".p7s,.p7m"
                    className="hidden"
                    onChange={handleP7sUpload}
                  />
                  <button
                    type="button"
                    onClick={() => p7sInputRef.current?.click()}
                    disabled={p7sUploading}
                    className="text-xs text-gray-500 hover:text-gray-800 border border-dashed border-gray-300 rounded-lg px-3 py-1.5 hover:border-gray-400 disabled:opacity-50"
                  >
                    {p7sUploading ? 'Nahrávám…' : '+ Nahrát P7S soubor'}
                  </button>
                </>
              )}
            </div>
          </form>
        </div>
      )}

      {/* Stage history + email + phone events merged */}
      {(stageLog.length > 0 || emailLog.length > 0 || phoneLog.length > 0) && (() => {
        type HistoryItem =
          | { kind: 'stage'; date: string; entry: typeof stageLog[number] }
          | { kind: 'email'; date: string; entry: typeof emailLog[number] }
          | { kind: 'phone'; date: string; entry: typeof phoneLog[number] };

        const items: HistoryItem[] = [
          ...stageLog.map((e) => ({ kind: 'stage' as const, date: e.created_at, entry: e })),
          ...emailLog.map((e) => ({ kind: 'email' as const, date: e.sent_at, entry: e })),
          ...phoneLog.map((e) => ({ kind: 'phone' as const, date: e.called_at, entry: e })),
        ].sort((a, b) => a.date.localeCompare(b.date));

        const deleteEntry = async (item: HistoryItem) => {
          if (!confirm('Smazat tento záznam?')) return;
          try {
            if (item.kind === 'stage') { await cases.deleteStageLog(caseId, item.entry.id); await reload(); }
            else if (item.kind === 'email') { await cases.deleteEmailLog(caseId, item.entry.id); await reloadEmailLog(); }
            else { await cases.deletePhoneLog(caseId, item.entry.id); await reloadPhoneLog(); }
            toast('Záznam smazán');
          } catch (e: unknown) {
            toast(e instanceof Error ? e.message : 'Smazání se nezdařilo', 'error');
          }
        };

        return (
          <div className="bg-white rounded-xl border border-gray-200 p-5 print-card no-print">
            <h2 className="text-sm font-semibold text-gray-700 uppercase tracking-wide mb-3">Historie kroků</h2>
            <ol className="space-y-1 text-sm">
              {items.map((item) => (
                <li key={`${item.kind[0]}-${item.entry.id}`} className="group flex items-start gap-3 rounded px-1 py-1 hover:bg-gray-50">
                  <span className="text-gray-400 whitespace-nowrap shrink-0 pt-px">{item.date.slice(0, 16).replace('T', ' ')}</span>
                  <span className="flex-1">
                    {item.kind === 'stage' ? (
                      <span className="text-gray-700">
                        {item.entry.from_stage && <>{stageLabels[item.entry.from_stage] ?? item.entry.from_stage} → </>}
                        <strong className="text-gray-900">{stageLabels[item.entry.to_stage] ?? item.entry.to_stage}</strong>
                        {item.entry.note && <span className="text-gray-400"> — {item.entry.note}</span>}
                      </span>
                    ) : item.kind === 'email' ? (
                      <span className="text-purple-700">
                        ✉ <strong>E-mail odeslán</strong>
                        {item.entry.follow_up_due && <span className="text-gray-400"> — připomenutí {item.entry.follow_up_due}</span>}
                      </span>
                    ) : (
                      <span className="text-green-700">
                        📞 <strong>Telefonní hovor</strong>
                        {item.entry.note && <span className="text-gray-500"> — {item.entry.note}</span>}
                      </span>
                    )}
                  </span>
                  <button
                    onClick={() => deleteEntry(item)}
                    className="opacity-0 group-hover:opacity-100 text-gray-400 hover:text-red-600 transition-opacity shrink-0 text-xs"
                  >
                    Vymazat
                  </button>
                </li>
              ))}
            </ol>
          </div>
        );
      })()}

      {/* Print-only report — hidden on screen, rendered on print */}
      <PrintView kase={kase} client={client} stageLog={stageLog} emailLog={emailLog} phoneLog={phoneLog} appSettings={appSettings} />
    </div>
  );
}

// ---- Case notes inline editor ----

function CaseNotesEditor({ kase, onSaved }: { kase: Case; onSaved: (c: Case) => void }) {
  const { toast } = useToast();
  const [editing, setEditing] = useState(false);
  const [notes, setNotes] = useState(kase.notes ?? '');
  const [saving, setSaving] = useState(false);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => { setNotes(kase.notes ?? ''); }, [kase.notes]);

  const save = async () => {
    setSaving(true);
    try {
      const updated = await cases.updateNotes(kase.id, notes);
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
        className="text-xs text-gray-400 hover:text-gray-600 hover:underline no-print"
      >
        + Přidat poznámku k případu
      </button>
    );
  }

  if (!editing) {
    return (
      <div
        className="rounded-lg bg-yellow-50 border border-yellow-200 px-4 py-3 text-sm text-yellow-800 cursor-pointer hover:border-yellow-400 transition-colors no-print"
        onClick={() => { setEditing(true); setTimeout(() => textareaRef.current?.focus(), 50); }}
        title="Kliknutím upravit"
      >
        <p className="whitespace-pre-wrap">{notes}</p>
        <p className="text-xs text-yellow-500 mt-1">Kliknutím upravit</p>
      </div>
    );
  }

  return (
    <div className="rounded-lg border border-blue-300 bg-white p-3 space-y-2 no-print">
      <textarea
        ref={textareaRef}
        rows={3}
        className="w-full text-sm border border-gray-200 rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-blue-500 resize-none"
        placeholder="Poznámky k případu…"
        value={notes}
        onChange={(e) => setNotes(e.target.value)}
      />
      <div className="flex gap-2">
        <button onClick={save} disabled={saving} className="text-xs bg-blue-600 text-white px-3 py-1.5 rounded-lg hover:bg-blue-700 disabled:opacity-50">
          {saving ? 'Ukládám…' : 'Uložit'}
        </button>
        <button onClick={() => { setNotes(kase.notes ?? ''); setEditing(false); }} className="text-xs text-gray-400 hover:text-gray-700">
          Zrušit
        </button>
      </div>
    </div>
  );
}

// ---- Clone case modal ----

function CloneCaseModal({ kase, nextPeriod, formula, onDone }: {
  kase: Case;
  nextPeriod: string;
  formula: string | null | undefined;
  onDone: (newId?: number) => void;
}) {
  const nextDeadline = computeDeadline(formula, nextPeriod) ?? '';
  const [deadline, setDeadline] = useState(nextDeadline);
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState('');

  const create = async () => {
    setCreating(true);
    setError('');
    try {
      const res = await cases.create({
        client_id: kase.client_id,
        tax_type: kase.tax_type,
        period: nextPeriod,
        deadline: deadline || undefined,
      });
      onDone(res.id);
    } catch (e: any) {
      setError(e.message);
      setCreating(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center px-4" onClick={() => onDone()}>
      <div className="absolute inset-0 bg-black/40" />
      <div className="relative bg-white rounded-xl shadow-2xl w-full max-w-md p-6 space-y-4" onClick={(e) => e.stopPropagation()}>
        <h3 className="text-lg font-semibold text-gray-900">Vytvořit případ pro další období</h3>
        <div className="text-sm text-gray-600 space-y-1">
          <p><span className="text-gray-400">Klient:</span> {kase.client_name}</p>
          <p><span className="text-gray-400">Typ:</span> {kase.tax_type}</p>
          <p><span className="text-gray-400">Nové období:</span> <strong>{nextPeriod}</strong></p>
        </div>
        <div>
          <label className="block text-xs font-medium text-gray-600 mb-1">Termín podání</label>
          <input
            type="date"
            className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
            value={deadline}
            onChange={(e) => setDeadline(e.target.value)}
          />
          {nextDeadline && <p className="text-xs text-blue-500 mt-0.5">Automaticky vypočítáno — lze přepsat</p>}
        </div>
        {error && <p className="text-sm text-red-600">{error}</p>}
        <div className="flex gap-2 pt-1">
          <button
            onClick={create}
            disabled={creating}
            className="bg-blue-600 text-white px-5 py-2 rounded-lg text-sm font-medium hover:bg-blue-700 disabled:opacity-50"
          >
            {creating ? 'Vytvářím…' : 'Vytvořit případ'}
          </button>
          <button onClick={() => onDone()} className="text-sm text-gray-500 hover:text-gray-800 px-4">Zrušit</button>
        </div>
      </div>
    </div>
  );
}

// ---- Print view ----

function PrintView({ kase, client, stageLog, emailLog, phoneLog, appSettings }: {
  kase: Case;
  client: Client | null;
  stageLog: StageLogEntry[];
  emailLog: EmailLogEntry[];
  phoneLog: PhoneLogEntry[];
  appSettings: AppSettings;
}) {
  const stageLabels = useStageLabels();
  const docs = kase.documents ?? [];
  const printDate = new Date().toLocaleDateString('cs-CZ', { day: '2-digit', month: '2-digit', year: 'numeric' });
  const stageLabel = stageLabels[kase.stage] ?? kase.stage;

  return (
    <div className="print-only" style={{ fontFamily: 'Georgia, serif', color: '#111', fontSize: '11pt', lineHeight: '1.5' }}>
      {/* Letterhead */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '24px', paddingBottom: '12px', borderBottom: '2px solid #111' }}>
        <div>
          <div style={{ fontSize: '16pt', fontWeight: 'bold' }}>{appSettings.firm_name || 'Daňová kancelář'}</div>
          {appSettings.advisor_name && <div style={{ fontSize: '10pt', color: '#555' }}>{appSettings.advisor_name}</div>}
          {appSettings.advisor_email && <div style={{ fontSize: '10pt', color: '#555' }}>{appSettings.advisor_email}</div>}
        </div>
        <div style={{ textAlign: 'right', fontSize: '10pt', color: '#555' }}>
          <div>Vytisknuto: {printDate}</div>
          <div>Případ č. {kase.id}</div>
        </div>
      </div>

      {/* Title */}
      <div style={{ textAlign: 'center', margin: '20px 0 24px' }}>
        <div style={{ fontSize: '14pt', fontWeight: 'bold', letterSpacing: '0.05em', textTransform: 'uppercase' }}>
          Spis případu
        </div>
        <div style={{ fontSize: '13pt', marginTop: '4px' }}>
          {kase.tax_type} — {kase.period}
        </div>
      </div>

      {/* Client + Case info grid */}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '16px', marginBottom: '20px' }}>
        <InfoBox title="Klient">
          <InfoRow label="Název" value={kase.client_name} />
          <InfoRow label="IČO" value={kase.ico} />
          {client?.address && <InfoRow label="Adresa" value={client.address} />}
          {client?.legal_form && <InfoRow label="Právní forma" value={client.legal_form} />}
          <InfoRow label="Plátce DPH" value={client?.vat_payer ? 'Ano' : 'Ne'} />
        </InfoBox>
        <InfoBox title="Daňový případ">
          <InfoRow label="Typ" value={kase.tax_type} />
          <InfoRow label="Období" value={kase.period} />
          <InfoRow label="Termín podání" value={kase.deadline ?? '—'} />
          <InfoRow label="Aktuální stav" value={stageLabel} />
          <InfoRow label="Vytvořeno" value={kase.created_at.slice(0, 10)} />
        </InfoBox>
      </div>

      {/* Notes */}
      {kase.notes && (
        <Section title="Poznámky">
          <div style={{ whiteSpace: 'pre-wrap', padding: '8px', background: '#fffbeb', border: '1px solid #fde68a', borderRadius: '4px', fontSize: '10pt' }}>
            {kase.notes}
          </div>
        </Section>
      )}

      {/* Documents */}
      <Section title="Podklady">
        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '10pt' }}>
          <thead>
            <tr style={{ background: '#f3f4f6' }}>
              <th style={{ textAlign: 'left', padding: '5px 8px', border: '1px solid #d1d5db' }}>Podklad</th>
              <th style={{ textAlign: 'center', padding: '5px 8px', border: '1px solid #d1d5db', width: '90px' }}>Povinný</th>
              <th style={{ textAlign: 'center', padding: '5px 8px', border: '1px solid #d1d5db', width: '100px' }}>Stav</th>
              <th style={{ textAlign: 'left', padding: '5px 8px', border: '1px solid #d1d5db' }}>Poznámka</th>
            </tr>
          </thead>
          <tbody>
            {docs.map((doc) => (
              <tr key={doc.id} style={{ background: doc.status === 'received' ? '#f0fdf4' : doc.status === 'partial' ? '#fffbeb' : '#fff' }}>
                <td style={{ padding: '5px 8px', border: '1px solid #d1d5db' }}>{doc.label}</td>
                <td style={{ textAlign: 'center', padding: '5px 8px', border: '1px solid #d1d5db' }}>{doc.required ? 'Ano' : 'Ne'}</td>
                <td style={{ textAlign: 'center', padding: '5px 8px', border: '1px solid #d1d5db', fontWeight: 'bold' }}>
                  {doc.status === 'received' ? '✓ OK' : doc.status === 'partial' ? '◑ Neúplné' : '○ Chybí'}
                </td>
                <td style={{ padding: '5px 8px', border: '1px solid #d1d5db', color: '#555', fontSize: '9pt' }}>
                  {doc.partial_note ?? ''}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        <div style={{ marginTop: '6px', fontSize: '9pt', color: '#555' }}>
          Celkem: {docs.filter((d) => d.status === 'received').length} / {docs.length} přijato
          {docs.filter((d) => d.required && d.status !== 'received').length > 0 && (
            <span style={{ color: '#b91c1c', marginLeft: '12px' }}>
              ⚠ {docs.filter((d) => d.required && d.status !== 'received').length} povinných podkladů chybí
            </span>
          )}
        </div>
      </Section>

      {/* Delivery */}
      {(kase.delivery_ref || kase.delivery_date || kase.delivery_note || !!kase.p7s_verified) && (
        <Section title="Doručení (P7S / datová schránka)">
          {kase.delivery_ref && <InfoRow label="Referenční číslo" value={kase.delivery_ref} />}
          {kase.delivery_date && <InfoRow label="Datum doručení" value={kase.delivery_date} />}
          {kase.delivery_note && <InfoRow label="Poznámka" value={kase.delivery_note} />}
          {!!kase.p7s_verified && (
            <InfoRow label="P7S ověřeno" value={`Ano (${kase.p7s_verified_at?.slice(0, 16).replace('T', ' ') ?? ''})`} />
          )}
          {kase.p7s_file_name && (
            <InfoRow label="P7S soubor" value={kase.p7s_file_name} />
          )}
        </Section>
      )}

      {/* Stage history + email + phone events */}
      {(stageLog.length > 0 || emailLog.length > 0 || phoneLog.length > 0) && (() => {
        type PrintItem =
          | { kind: 'stage'; date: string; entry: StageLogEntry }
          | { kind: 'email'; date: string; entry: EmailLogEntry }
          | { kind: 'phone'; date: string; entry: PhoneLogEntry };
        const items: PrintItem[] = [
          ...stageLog.map((e) => ({ kind: 'stage' as const, date: e.created_at, entry: e })),
          ...emailLog.map((e) => ({ kind: 'email' as const, date: e.sent_at, entry: e })),
          ...phoneLog.map((e) => ({ kind: 'phone' as const, date: e.called_at, entry: e })),
        ].sort((a, b) => a.date.localeCompare(b.date));
        return (
          <Section title="Historie zpracování">
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '10pt' }}>
              <thead>
                <tr style={{ background: '#f3f4f6' }}>
                  <th style={{ textAlign: 'left', padding: '4px 8px', border: '1px solid #d1d5db', width: '140px' }}>Datum a čas</th>
                  <th style={{ textAlign: 'left', padding: '4px 8px', border: '1px solid #d1d5db' }}>Událost</th>
                  <th style={{ textAlign: 'left', padding: '4px 8px', border: '1px solid #d1d5db' }}>Poznámka</th>
                </tr>
              </thead>
              <tbody>
                {items.map((item) => item.kind === 'stage' ? (
                  <tr key={`s-${item.entry.id}`}>
                    <td style={{ padding: '4px 8px', border: '1px solid #d1d5db', color: '#555' }}>
                      {item.date.slice(0, 16).replace('T', ' ')}
                    </td>
                    <td style={{ padding: '4px 8px', border: '1px solid #d1d5db' }}>
                      {item.entry.from_stage
                        ? `${stageLabels[item.entry.from_stage] ?? item.entry.from_stage} → ${stageLabels[item.entry.to_stage] ?? item.entry.to_stage}`
                        : stageLabels[item.entry.to_stage] ?? item.entry.to_stage}
                    </td>
                    <td style={{ padding: '4px 8px', border: '1px solid #d1d5db', color: '#555', fontSize: '9pt' }}>
                      {item.entry.note ?? ''}
                    </td>
                  </tr>
                ) : item.kind === 'email' ? (
                  <tr key={`e-${item.entry.id}`} style={{ background: '#faf5ff' }}>
                    <td style={{ padding: '4px 8px', border: '1px solid #d1d5db', color: '#555' }}>
                      {item.date.slice(0, 16).replace('T', ' ')}
                    </td>
                    <td style={{ padding: '4px 8px', border: '1px solid #d1d5db', color: '#6b21a8' }}>
                      ✉ E-mail odeslán
                    </td>
                    <td style={{ padding: '4px 8px', border: '1px solid #d1d5db', color: '#555', fontSize: '9pt' }}>
                      {item.entry.follow_up_due ? `připomenutí ${item.entry.follow_up_due}` : ''}
                    </td>
                  </tr>
                ) : (
                  <tr key={`p-${item.entry.id}`} style={{ background: '#f0fdf4' }}>
                    <td style={{ padding: '4px 8px', border: '1px solid #d1d5db', color: '#555' }}>
                      {item.date.slice(0, 16).replace('T', ' ')}
                    </td>
                    <td style={{ padding: '4px 8px', border: '1px solid #d1d5db', color: '#15803d' }}>
                      📞 Telefonní hovor
                    </td>
                    <td style={{ padding: '4px 8px', border: '1px solid #d1d5db', color: '#555', fontSize: '9pt' }}>
                      {item.entry.note ?? ''}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Section>
        );
      })()}

      {/* Signature block */}
      <div style={{ marginTop: '100px', display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '40px' }}>
        <div>
          <div style={{ borderTop: '1px solid #111', paddingTop: '6px', fontSize: '10pt', color: '#555' }}>
            Podpis poradce / poradkyně
          </div>
        </div>
        <div>
          <div style={{ borderTop: '1px solid #111', paddingTop: '6px', fontSize: '10pt', color: '#555' }}>
            Datum a razítko
          </div>
        </div>
      </div>
    </div>
  );
}

function InfoBox({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div style={{ border: '1px solid #d1d5db', borderRadius: '4px', overflow: 'hidden' }}>
      <div style={{ background: '#f3f4f6', padding: '5px 10px', fontWeight: 'bold', fontSize: '9pt', textTransform: 'uppercase', letterSpacing: '0.05em', borderBottom: '1px solid #d1d5db' }}>
        {title}
      </div>
      <div style={{ padding: '8px 10px' }}>{children}</div>
    </div>
  );
}

function InfoRow({ label, value }: { label: string; value: string }) {
  return (
    <div style={{ display: 'flex', gap: '8px', marginBottom: '3px', fontSize: '10pt' }}>
      <span style={{ color: '#555', width: '110px', flexShrink: 0 }}>{label}:</span>
      <span style={{ fontWeight: value === 'Ano' || value === 'Ne' ? 'normal' : undefined }}>{value}</span>
    </div>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div style={{ marginBottom: '20px', breakInside: 'avoid' }}>
      <div style={{ fontWeight: 'bold', fontSize: '10pt', textTransform: 'uppercase', letterSpacing: '0.05em', borderBottom: '1px solid #d1d5db', paddingBottom: '4px', marginBottom: '8px' }}>
        {title}
      </div>
      {children}
    </div>
  );
}

// ---- Phone log ----

function PhoneLogSection({ caseId, phoneLog, onLogged }: {
  caseId: number;
  phoneLog: PhoneLogEntry[];
  onLogged: () => void;
}) {
  const { toast } = useToast();
  const [open, setOpen] = useState(false);
  const [note, setNote] = useState('');
  const [calledAt, setCalledAt] = useState('');
  const [saving, setSaving] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    await cases.logPhone(caseId, note || undefined, calledAt || undefined);
    setNote('');
    setCalledAt('');
    setOpen(false);
    setSaving(false);
    await onLogged();
    toast('Hovor zaznamenán');
  };

  return (
    <div className="bg-white rounded-xl border border-gray-200 p-5 no-print">
      <div className="flex items-center justify-between mb-3">
        <h2 className="text-sm font-semibold text-gray-700 uppercase tracking-wide">Telefonní kontakty</h2>
        <button
          onClick={() => setOpen((v) => !v)}
          className="text-sm text-green-600 hover:underline"
        >
          + Zaznamenat hovor
        </button>
      </div>

      {open && (
        <form onSubmit={submit} className="mb-3 flex flex-wrap gap-2 items-end bg-green-50 border border-green-200 rounded-lg px-3 py-2">
          <div>
            <label className="block text-xs font-medium text-gray-600 mb-1">Datum a čas</label>
            <input
              type="datetime-local"
              className="border border-gray-300 rounded-lg px-3 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-green-500"
              value={calledAt}
              onChange={(e) => setCalledAt(e.target.value)}
              placeholder="Nyní"
            />
          </div>
          <div className="flex-1 min-w-48">
            <label className="block text-xs font-medium text-gray-600 mb-1">Poznámka</label>
            <input
              className="w-full border border-gray-300 rounded-lg px-3 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-green-500"
              placeholder="O čem byl hovor…"
              value={note}
              onChange={(e) => setNote(e.target.value)}
            />
          </div>
          <button
            type="submit"
            disabled={saving}
            className="bg-green-600 text-white px-4 py-1.5 rounded-lg text-sm font-medium hover:bg-green-700 disabled:opacity-50 whitespace-nowrap"
          >
            {saving ? '…' : 'Uložit'}
          </button>
          <button type="button" onClick={() => setOpen(false)} className="text-sm text-gray-400 hover:text-gray-700">Zrušit</button>
        </form>
      )}

      {phoneLog.length === 0 ? (
        <p className="text-xs text-gray-400 italic">Žádné zaznamenané hovory.</p>
      ) : (
        <ol className="space-y-1">
          {phoneLog.map((entry) => (
            <li key={entry.id} className="flex gap-3 text-xs text-gray-500">
              <span className="text-gray-400 whitespace-nowrap shrink-0">
                {entry.called_at.slice(0, 16).replace('T', ' ')}
              </span>
              <span className="text-green-700 font-medium shrink-0">📞 Hovor</span>
              {entry.note && <span className="text-gray-600">{entry.note}</span>}
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}

// ---- DocRow ----

const STATUS_CYCLE: DocStatus[] = ['missing', 'partial', 'received'];

const STATUS_UI: Record<DocStatus, { icon: string; label: string; pill: string; row: string }> = {
  missing:  { icon: '○', label: 'Chybí',   pill: 'bg-red-100 text-red-700 border-red-200',           row: 'border-gray-100 bg-white' },
  partial:  { icon: '◑', label: 'Neúplné', pill: 'bg-yellow-100 text-yellow-700 border-yellow-200',  row: 'border-yellow-100 bg-yellow-50/40' },
  received: { icon: '●', label: 'OK',       pill: 'bg-green-100 text-green-700 border-green-200',    row: 'border-green-100 bg-green-50/40' },
};

type NoteState = 'idle' | 'saving' | 'saved';

function DocRow({ doc, caseId, onChanged, canDelete }: {
  doc: Document;
  caseId: number;
  onChanged: () => void;
  canDelete: boolean;
}) {
  const [cycling, setCycling] = useState(false);
  const [note, setNote] = useState(doc.partial_note ?? '');
  const [noteState, setNoteState] = useState<NoteState>('idle');
  const [focused, setFocused] = useState(false);
  const noteRef = useRef<HTMLInputElement>(null);
  const savedTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (!focused) setNote(doc.partial_note ?? '');
  }, [doc.partial_note, focused]);

  const cycleStatus = async () => {
    const next = STATUS_CYCLE[(STATUS_CYCLE.indexOf(doc.status) + 1) % STATUS_CYCLE.length];
    setCycling(true);
    await cases.updateDocument(caseId, doc.id, next, next === 'partial' ? (note || null) : null);
    await onChanged();
    setCycling(false);
    if (next === 'partial') setTimeout(() => noteRef.current?.focus(), 50);
  };

  const saveNote = useCallback(async () => {
    if (doc.status !== 'partial') return;
    const current = note;
    const saved = doc.partial_note ?? '';
    if (current === saved) return;
    if (savedTimer.current) clearTimeout(savedTimer.current);
    setNoteState('saving');
    await cases.updateDocument(caseId, doc.id, 'partial', current || null);
    await onChanged();
    setNoteState('saved');
    savedTimer.current = setTimeout(() => setNoteState('idle'), 2000);
  }, [caseId, doc.id, doc.status, doc.partial_note, note, onChanged]);

  const handleDelete = async () => {
    if (!confirm(`Odstranit podklad "${doc.label}"?`)) return;
    await cases.deleteDocument(caseId, doc.id);
    onChanged();
  };

  const ui = STATUS_UI[doc.status];

  return (
    <div className={`rounded-lg border px-3 py-2 transition-colors ${ui.row}`}>
      <div className="flex items-center gap-2">
        <button
          onClick={cycleStatus}
          disabled={cycling}
          title={`Stav: ${ui.label} — kliknutím změnit`}
          className={`shrink-0 inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium border transition-colors hover:opacity-80 disabled:opacity-40 ${ui.pill}`}
        >
          <span>{ui.icon}</span>
          <span>{ui.label}</span>
        </button>

        <span className={`flex-1 text-sm ${doc.status === 'received' ? 'line-through text-gray-400' : 'text-gray-800'}`}>
          {doc.label}
        </span>

        <div className="flex items-center gap-1.5 shrink-0">
          {!doc.required && <span className="text-xs text-gray-400">(nepovinné)</span>}
          {canDelete && (
            <button onClick={handleDelete} className="text-xs text-red-400 hover:text-red-600 ml-1" title="Odstranit">✕</button>
          )}
        </div>
      </div>

      {doc.status === 'partial' && (
        <div className="mt-2 flex gap-2 items-center">
          <input
            ref={noteRef}
            className={`flex-1 text-xs rounded px-2 py-1.5 focus:outline-none focus:ring-1 bg-white transition-colors border ${
              noteState === 'saved' ? 'border-green-400 focus:ring-green-400' : 'border-yellow-300 focus:ring-yellow-400'
            }`}
            placeholder="Co konkrétně chybí? (např. faktury postrádají IČO dodavatele)"
            value={note}
            onChange={(e) => { setNote(e.target.value); setNoteState('idle'); }}
            onFocus={() => setFocused(true)}
            onBlur={() => { setFocused(false); saveNote(); }}
            onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); saveNote(); noteRef.current?.blur(); } }}
          />
          <span className={`text-xs whitespace-nowrap transition-opacity ${
            noteState === 'saving' ? 'text-gray-400 opacity-100' :
            noteState === 'saved'  ? 'text-green-600 opacity-100' : 'opacity-0'
          }`}>
            {noteState === 'saving' ? 'Ukládám…' : '✓ Uloženo'}
          </span>
        </div>
      )}
    </div>
  );
}

// ---- AddDocRow ----

function AddDocRow({ caseId, onAdded }: { caseId: number; onAdded: () => void }) {
  const [open, setOpen] = useState(false);
  const [label, setLabel] = useState('');
  const [required, setRequired] = useState(true);
  const [saving, setSaving] = useState(false);

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!label.trim()) return;
    setSaving(true);
    await cases.addDocument(caseId, label.trim(), required);
    setLabel('');
    setRequired(true);
    setOpen(false);
    setSaving(false);
    onAdded();
  };

  if (!open) {
    return (
      <button onClick={() => setOpen(true)} className="mt-1 text-xs text-blue-500 hover:text-blue-700 hover:underline no-print">
        + Přidat vlastní podklad
      </button>
    );
  }

  return (
    <form onSubmit={save} className="mt-2 flex gap-2 items-center rounded-lg border border-dashed border-blue-300 bg-blue-50/40 px-3 py-2">
      <input
        autoFocus
        className="flex-1 text-sm border border-gray-300 rounded px-2 py-1 focus:outline-none focus:ring-2 focus:ring-blue-500"
        placeholder="Název podkladu…"
        value={label}
        onChange={(e) => setLabel(e.target.value)}
      />
      <label className="flex items-center gap-1 text-xs text-gray-600 whitespace-nowrap">
        <input type="checkbox" checked={required} onChange={(e) => setRequired(e.target.checked)} />
        povinné
      </label>
      <button type="submit" disabled={saving || !label.trim()} className="text-xs bg-blue-600 text-white px-3 py-1 rounded hover:bg-blue-700 disabled:opacity-50 whitespace-nowrap">
        {saving ? '…' : 'Přidat'}
      </button>
      <button type="button" onClick={() => setOpen(false)} className="text-xs text-gray-400 hover:text-gray-600">Zrušit</button>
    </form>
  );
}
