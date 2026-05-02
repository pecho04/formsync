import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { cases, aml, type Case, type EmailReminder, type AmlExpiring } from '../api';
import { StageBadge } from '../components/Badge';
import { deadlineUrgency } from '../utils/deadline';
import { useAppSettings } from '../context/AppSettingsContext';
import { useStages } from '../context/StagesContext';

const MONTH_NAMES = [
  'Leden', 'Únor', 'Březen', 'Duben', 'Květen', 'Červen',
  'Červenec', 'Srpen', 'Září', 'Říjen', 'Listopad', 'Prosinec',
];
const DAY_NAMES = ['Po', 'Út', 'St', 'Čt', 'Pá', 'So', 'Ne'];

export function Dashboard() {
  const [allCases, setAllCases] = useState<Case[]>([]);
  const [reminders, setReminders] = useState<EmailReminder[]>([]);
  const [expiringIds, setExpiringIds] = useState<AmlExpiring[]>([]);
  const [loading, setLoading] = useState(true);
  const appSettings = useAppSettings();
  const stages = useStages();
  const stuckDays = parseInt(appSettings.stuck_threshold_days || '7', 10);
  const navigate = useNavigate();

  const urgentRoles = new Set(['awaiting_client', 'completeness_check']);
  const urgentStageCodes = new Set(stages.filter((s) => s.role && urgentRoles.has(s.role)).map((s) => s.code));
  const activeStages = stages.filter((s) => s.role !== 'archived').map((s) => s.code);

  useEffect(() => {
    Promise.all([cases.list(), cases.getEmailReminders(), aml.getExpiring()]).then(([c, r, e]) => {
      setAllCases(c);
      setReminders(r);
      setExpiringIds(e);
      setLoading(false);
    });
  }, []);

  const urgent = allCases.filter((c) => urgentStageCodes.has(c.stage));
  const inProgress = allCases.filter((c) => !['ARCHIVED', 'DOCUMENTS_RECEIVED'].includes(c.stage));
  const overdue = allCases.filter((c) => c.deadline && c.stage !== 'ARCHIVED' && deadlineUrgency(c.deadline) === 'overdue');
  const stuck = allCases.filter((c) => {
    if (['ARCHIVED', 'DOCUMENTS_RECEIVED'].includes(c.stage)) return false;
    const days = Math.floor((Date.now() - new Date(c.updated_at).getTime()) / 86_400_000);
    return days >= stuckDays;
  });

  const withoutDeadline = allCases.filter((c) => !c.deadline && !['ARCHIVED'].includes(c.stage));
  const deadlineCases = allCases.filter((c) => c.deadline && c.stage !== 'ARCHIVED');

  if (loading) return <p className="text-gray-500">Načítání…</p>;

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold text-gray-900">Přehled</h1>

      {/* Stats */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        <StatCard label="Aktivní případy" value={inProgress.length} color="blue" onClick={() => navigate('/cases')} />
        <StatCard label="Čeká na akci" value={urgent.length} color="orange" onClick={() => navigate('/cases?urgent=1')} />
        <StatCard label="Po termínu" value={overdue.length} color="red" onClick={() => navigate('/cases?overdue=1')} />
        <StatCard label={`Uvízlé (>${stuckDays}d)`} value={stuck.length} color="yellow" onClick={() => navigate('/cases?stuck=1')} />
      </div>

      {/* Calendar */}
      <section className="bg-white rounded-xl border border-gray-200 p-5">
        <h2 className="text-sm font-semibold text-gray-700 uppercase tracking-wide mb-4">Kalendář termínů</h2>
        <DeadlineCalendar cases={deadlineCases} reminders={reminders} expiringIds={expiringIds} />
      </section>

      {/* Missing deadline warning */}
      {withoutDeadline.length > 0 && (
        <section className="bg-orange-50 border border-orange-200 rounded-xl p-4">
          <h2 className="text-sm font-semibold text-orange-700 mb-2">
            {withoutDeadline.length} {withoutDeadline.length === 1 ? 'případ bez termínu' : 'případů bez termínu'}
          </h2>
          <div className="space-y-1">
            {withoutDeadline.slice(0, 8).map((c) => (
              <Link
                key={c.id}
                to={`/cases/${c.id}`}
                className="flex items-center gap-3 text-sm hover:text-orange-800"
              >
                <span className="text-orange-400 font-mono text-xs w-20 shrink-0">{c.ico}</span>
                <span className="text-orange-800 font-medium">{c.client_name}</span>
                <span className="text-xs text-orange-500">{c.tax_type} · {c.period}</span>
                <StageBadge stage={c.stage} />
              </Link>
            ))}
            {withoutDeadline.length > 8 && (
              <p className="text-xs text-orange-500">…a dalších {withoutDeadline.length - 8}</p>
            )}
          </div>
        </section>
      )}

      {/* Stuck cases */}
      {stuck.length > 0 && (
        <section className="bg-yellow-50 border border-yellow-200 rounded-xl p-4">
          <h2 className="text-sm font-semibold text-yellow-800 mb-2">
            ⚠ {stuck.length} {stuck.length === 1 ? 'uvízlý případ' : 'uvízlé případy'} — beze změny více než {stuckDays} dní
          </h2>
          <div className="space-y-1">
            {stuck.slice(0, 6).map((c) => (
              <Link key={c.id} to={`/cases/${c.id}`} className="flex items-center gap-3 text-sm hover:text-yellow-900">
                <span className="text-yellow-500 font-mono text-xs w-20 shrink-0">{c.ico}</span>
                <span className="text-yellow-900 font-medium">{c.client_name}</span>
                <span className="text-xs text-yellow-600">{c.tax_type} · {c.period}</span>
                <StageBadge stage={c.stage} />
                <span className="text-xs text-yellow-500 ml-auto">
                  {Math.floor((Date.now() - new Date(c.updated_at).getTime()) / 86_400_000)}d
                </span>
              </Link>
            ))}
            {stuck.length > 6 && (
              <Link to="/cases?stuck=1" className="text-xs text-yellow-600 hover:underline">…a dalších {stuck.length - 6}</Link>
            )}
          </div>
        </section>
      )}

      {/* AML expiry alerts */}
      {(() => {
        const today = new Date();
        const expiredIds = expiringIds.filter((p) => p.id_expiry && new Date(p.id_expiry) < today);
        const soonIds = expiringIds.filter((p) => {
          if (!p.id_expiry) return false;
          const days = Math.ceil((new Date(p.id_expiry).getTime() - today.getTime()) / 86_400_000);
          return days >= 0 && days <= 90;
        });
        const alertItems = [...expiredIds, ...soonIds];
        if (alertItems.length === 0) return null;
        return (
          <section className="bg-red-50 border border-red-200 rounded-xl p-4">
            <h2 className="text-sm font-semibold text-red-700 mb-2">
              🪪 AML — doklady k prověření ({alertItems.length})
            </h2>
            <div className="space-y-1">
              {alertItems.slice(0, 8).map((p) => {
                const days = Math.ceil((new Date(p.id_expiry!).getTime() - today.getTime()) / 86_400_000);
                const isExpired = days < 0;
                return (
                  <Link
                    key={p.id}
                    to={`/clients/${p.client_id}`}
                    className="flex items-center gap-3 text-sm hover:text-red-900"
                  >
                    <span className="text-red-400 font-mono text-xs w-20 shrink-0">{p.ico}</span>
                    <span className="text-red-800 font-medium">{p.client_name}</span>
                    <span className="text-xs text-red-500">{p.name} · {p.id_type === 'OP' ? 'OP' : 'pas'}</span>
                    <span className={`text-xs px-2 py-0.5 rounded-full font-medium ml-auto ${isExpired ? 'bg-red-200 text-red-900' : days <= 30 ? 'bg-orange-100 text-orange-800' : 'bg-yellow-100 text-yellow-800'}`}>
                      {isExpired ? `Expirováno ${Math.abs(days)}d` : `Vyprší za ${days}d`}
                    </span>
                  </Link>
                );
              })}
              {alertItems.length > 8 && (
                <p className="text-xs text-red-400">…a dalších {alertItems.length - 8}</p>
              )}
            </div>
          </section>
        );
      })()}

      {/* Workload summary */}
      <section className="bg-white rounded-xl border border-gray-200 p-5">
        <h2 className="text-sm font-semibold text-gray-700 uppercase tracking-wide mb-4">Rozložení případů</h2>
        <div className="space-y-2">
          {activeStages.map((stage) => {
            const count = allCases.filter((c) => c.stage === stage).length;
            const max = Math.max(...activeStages.map((s) => allCases.filter((c) => c.stage === s).length), 1);
            const pct = Math.round((count / max) * 100);
            const stageLabel = stages.find((s) => s.code === stage)?.label ?? stage;
            return (
              <button
                key={stage}
                onClick={() => navigate(`/cases?stage=${stage}`)}
                className="w-full flex items-center gap-3 group hover:bg-gray-50 rounded px-2 py-1"
              >
                <span className="text-xs text-gray-500 w-40 text-left shrink-0 truncate">
                  {stageLabel}
                </span>
                <div className="flex-1 bg-gray-100 rounded-full h-2.5 overflow-hidden">
                  <div
                    className="h-full bg-blue-400 rounded-full transition-all"
                    style={{ width: `${pct}%` }}
                  />
                </div>
                <span className="text-xs font-semibold text-gray-700 w-6 text-right shrink-0">{count}</span>
              </button>
            );
          })}
        </div>
      </section>

      {/* Urgent */}
      {urgent.length > 0 && (
        <section>
          <h2 className="text-lg font-semibold text-orange-700 mb-2">Vyžaduje pozornost</h2>
          <CaseTable rows={urgent} />
        </section>
      )}

      {/* All active */}
      <section>
        <h2 className="text-lg font-semibold text-gray-700 mb-2">Všechny aktivní případy</h2>
        {inProgress.length === 0 ? (
          <p className="text-gray-400 text-sm">Žádné aktivní případy.</p>
        ) : (
          <CaseTable rows={inProgress} />
        )}
      </section>
    </div>
  );
}

// ---- Monthly calendar grid ----

const OVERDUE_PREVIEW = 5;

// Format a Date as YYYY-MM-DD in the browser's local timezone
const fmt = new Intl.DateTimeFormat('en-CA'); // en-CA always gives YYYY-MM-DD

function DeadlineCalendar({ cases: caseList, reminders, expiringIds }: { cases: Case[]; reminders: EmailReminder[]; expiringIds: AmlExpiring[] }) {
  const todayStr = fmt.format(new Date()); // local date, e.g. "2026-04-27"

  const todayDate = new Date();
  const [viewYear, setViewYear] = useState(todayDate.getFullYear());
  const [viewMonth, setViewMonth] = useState(todayDate.getMonth());
  const [overdueExpanded, setOverdueExpanded] = useState(false);

  const prevMonth = () => {
    if (viewMonth === 0) { setViewYear((y) => y - 1); setViewMonth(11); }
    else setViewMonth((m) => m - 1);
  };
  const nextMonth = () => {
    if (viewMonth === 11) { setViewYear((y) => y + 1); setViewMonth(0); }
    else setViewMonth((m) => m + 1);
  };
  const goToday = () => { setViewYear(todayDate.getFullYear()); setViewMonth(todayDate.getMonth()); };

  // Overdue banner: cases from before the start of this actual month.
  // Current-month past-due cases are visible as red cells in the grid — no need to duplicate them here.
  const thisMonthStart = fmt.format(new Date(todayDate.getFullYear(), todayDate.getMonth(), 1));
  const overdueFromPast = caseList
    .filter((c) => c.deadline && c.deadline < thisMonthStart)
    .sort((a, b) => (a.deadline! < b.deadline! ? -1 : 1));

  // Build date → cases map
  const byDate = new Map<string, Case[]>();
  for (const c of caseList) {
    if (!c.deadline) continue;
    if (!byDate.has(c.deadline)) byDate.set(c.deadline, []);
    byDate.get(c.deadline)!.push(c);
  }

  // Build date → reminders map
  const remindersByDate = new Map<string, EmailReminder[]>();
  for (const r of reminders) {
    if (!remindersByDate.has(r.follow_up_due)) remindersByDate.set(r.follow_up_due, []);
    remindersByDate.get(r.follow_up_due)!.push(r);
  }

  // Build date → expiring AML persons map
  const amlByDate = new Map<string, AmlExpiring[]>();
  for (const p of expiringIds) {
    if (!p.id_expiry) continue;
    if (!amlByDate.has(p.id_expiry)) amlByDate.set(p.id_expiry, []);
    amlByDate.get(p.id_expiry)!.push(p);
  }

  // Calendar cells — use Intl formatter for reliable local-timezone date strings
  const firstDow = (new Date(viewYear, viewMonth, 1).getDay() + 6) % 7; // Mon=0
  const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();

  const cells: Array<{ day: number; dateStr: string; cases: Case[]; reminders: EmailReminder[]; amlPersons: AmlExpiring[]; isToday: boolean; isPast: boolean } | null> = [];
  for (let i = 0; i < firstDow; i++) cells.push(null);
  for (let d = 1; d <= daysInMonth; d++) {
    const dateStr = fmt.format(new Date(viewYear, viewMonth, d));
    cells.push({
      day: d,
      dateStr,
      cases: byDate.get(dateStr) ?? [],
      reminders: remindersByDate.get(dateStr) ?? [],
      amlPersons: amlByDate.get(dateStr) ?? [],
      isToday: dateStr === todayStr,
      isPast: dateStr < todayStr,
    });
  }
  while (cells.length % 7 !== 0) cells.push(null);

  const isCurrentMonth = viewYear === todayDate.getFullYear() && viewMonth === todayDate.getMonth();

  return (
    <div>
      {/* Nav */}
      <div className="flex items-center justify-between mb-3">
        <button onClick={prevMonth} className="text-gray-400 hover:text-gray-700 px-2 py-1 rounded hover:bg-gray-100 text-lg leading-none">‹</button>
        <div className="flex items-center gap-3">
          <span className="font-semibold text-gray-800">{MONTH_NAMES[viewMonth]} {viewYear}</span>
          {!isCurrentMonth && (
            <button onClick={goToday} className="text-xs text-blue-500 hover:underline">Dnes</button>
          )}
        </div>
        <button onClick={nextMonth} className="text-gray-400 hover:text-gray-700 px-2 py-1 rounded hover:bg-gray-100 text-lg leading-none">›</button>
      </div>

      {/* Overdue from previous months */}
      {overdueFromPast.length > 0 && (
        <div className="mb-3 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
          <div className="flex items-center justify-between mb-1.5">
            <p className="text-xs font-semibold text-red-700">
              Překročené termíny z předchozích měsíců ({overdueFromPast.length})
            </p>
            {overdueFromPast.length > OVERDUE_PREVIEW && (
              <button
                onClick={() => setOverdueExpanded((e) => !e)}
                className="text-xs text-red-500 hover:text-red-700"
              >
                {overdueExpanded ? 'Zobrazit méně ↑' : `Zobrazit vše (${overdueFromPast.length}) ↓`}
              </button>
            )}
          </div>
          <div className="space-y-0.5">
            {(overdueExpanded ? overdueFromPast : overdueFromPast.slice(0, OVERDUE_PREVIEW)).map((c) => (
              <Link
                key={c.id}
                to={`/cases/${c.id}`}
                className="flex items-center gap-2 text-xs text-red-800 hover:text-red-900"
              >
                <span className="font-mono text-red-400 shrink-0">{c.deadline}</span>
                <span className="font-medium">{c.client_name}</span>
                <span className="text-red-400">{c.tax_type} · {c.period}</span>
                <StageBadge stage={c.stage} />
              </Link>
            ))}
            {!overdueExpanded && overdueFromPast.length > OVERDUE_PREVIEW && (
              <p className="text-xs text-red-400 pt-0.5">…a dalších {overdueFromPast.length - OVERDUE_PREVIEW}</p>
            )}
          </div>
        </div>
      )}

      {/* Grid */}
      <div className="grid grid-cols-7 gap-px bg-gray-200 rounded-xl overflow-hidden border border-gray-200">
        {/* Header row */}
        {DAY_NAMES.map((d) => (
          <div key={d} className="bg-gray-50 text-center text-xs font-semibold text-gray-500 py-2">{d}</div>
        ))}

        {cells.map((cell, i) => {
          if (!cell) return <div key={i} className="bg-white min-h-20 p-1" />;
          const { day, cases: dayCases, reminders: dayReminders, amlPersons: dayAml, isToday, isPast } = cell;
          const hasOverdue = isPast && dayCases.length > 0;
          const count = dayCases.length;
          const totalItems = count + dayReminders.length + dayAml.length;
          const heatBg = totalItems === 0 ? 'bg-white' :
                         isPast ? 'bg-white' :
                         count >= 5 ? 'bg-blue-100' :
                         count >= 3 ? 'bg-blue-50' : 'bg-white';
          return (
            <div
              key={i}
              className={`min-h-20 p-1.5 ${heatBg} ${isToday ? 'ring-2 ring-blue-500 ring-inset' : ''}`}
            >
              <div className={`text-xs font-semibold mb-1 w-5 h-5 flex items-center justify-center rounded-full ${
                isToday ? 'bg-blue-600 text-white' :
                hasOverdue ? 'text-red-600' :
                count > 0 ? 'text-blue-600' :
                dayReminders.length > 0 ? 'text-purple-600' :
                'text-gray-400'
              }`}>
                {day}
              </div>
              <div className="space-y-0.5">
                {dayCases.slice(0, 3).map((c) => (
                  <Link
                    key={c.id}
                    to={`/cases/${c.id}`}
                    className={`block text-xs px-1 py-0.5 rounded truncate hover:opacity-80 ${
                      isPast ? 'bg-red-100 text-red-800' : 'bg-blue-100 text-blue-800'
                    }`}
                    title={`${c.client_name} — ${c.tax_type} ${c.period}`}
                  >
                    <span className="font-semibold">{c.tax_type}</span> {c.client_name}
                  </Link>
                ))}
                {dayCases.length > 3 && (
                  <p className="text-xs text-gray-400 px-1">+{dayCases.length - 3} termínů</p>
                )}
                {dayReminders.slice(0, 2).map((r) => (
                  <Link
                    key={`r-${r.id}`}
                    to={`/cases/${r.case_id}`}
                    className="block text-xs px-1 py-0.5 rounded truncate hover:opacity-80 bg-purple-100 text-purple-800"
                    title={`Připomenutí: ${r.client_name} — ${r.tax_type} ${r.period}`}
                  >
                    ✉ {r.client_name}
                  </Link>
                ))}
                {dayReminders.length > 2 && (
                  <p className="text-xs text-gray-400 px-1">+{dayReminders.length - 2} připomenutí</p>
                )}
                {dayAml.slice(0, 2).map((p) => (
                  <Link
                    key={`aml-${p.id}`}
                    to={`/clients/${p.client_id}`}
                    className={`block text-xs px-1 py-0.5 rounded truncate hover:opacity-80 ${isPast ? 'bg-red-100 text-red-800' : 'bg-orange-100 text-orange-800'}`}
                    title={`AML: ${p.name} (${p.client_name}) — doklad vyprší`}
                  >
                    🪪 {p.name}
                  </Link>
                ))}
                {dayAml.length > 2 && (
                  <p className="text-xs text-gray-400 px-1">+{dayAml.length - 2} dokladů</p>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Legend */}
      <div className="flex items-center gap-4 mt-3 text-xs text-gray-400">
        <span className="flex items-center gap-1"><span className="inline-block w-3 h-3 rounded bg-blue-100"></span> Nadcházející termín</span>
        <span className="flex items-center gap-1"><span className="inline-block w-3 h-3 rounded bg-red-100"></span> Po termínu</span>
        <span className="flex items-center gap-1"><span className="inline-block w-3 h-3 rounded bg-purple-100"></span> Připomenutí e-mailu</span>
        <span className="flex items-center gap-1"><span className="inline-block w-3 h-3 rounded bg-orange-100"></span> Expirace dokladu (AML)</span>
      </div>
    </div>
  );
}

// ---- Helpers ----

function StatCard({ label, value, color, onClick }: { label: string; value: number; color: string; onClick?: () => void }) {
  const colorMap: Record<string, string> = {
    blue: 'border-blue-200 bg-blue-50 text-blue-700 hover:bg-blue-100',
    orange: 'border-orange-200 bg-orange-50 text-orange-700 hover:bg-orange-100',
    red: 'border-red-200 bg-red-50 text-red-700 hover:bg-red-100',
    yellow: 'border-yellow-200 bg-yellow-50 text-yellow-700 hover:bg-yellow-100',
  };
  return (
    <button
      onClick={onClick}
      className={`rounded-xl border p-5 text-left w-full transition-colors cursor-pointer ${colorMap[color]}`}
    >
      <div className="text-3xl font-bold">{value}</div>
      <div className="text-sm mt-1 font-medium">{label}</div>
    </button>
  );
}

function CaseTable({ rows }: { rows: Case[] }) {
  return (
    <div className="overflow-x-auto rounded-xl border border-gray-200 bg-white">
      <table className="min-w-full text-sm">
        <thead className="bg-gray-50 border-b border-gray-200">
          <tr>
            <th className="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase">Klient</th>
            <th className="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase">IČO</th>
            <th className="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase">Daň</th>
            <th className="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase">Období</th>
            <th className="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase">Stav</th>
            <th className="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase">Termín</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-gray-100">
          {rows.map((c) => (
            <tr key={c.id} className="hover:bg-gray-50">
              <td className="px-4 py-2 font-medium">
                <Link to={`/cases/${c.id}`} className="text-blue-600 hover:underline">{c.client_name}</Link>
              </td>
              <td className="px-4 py-2 text-gray-500 font-mono">{c.ico}</td>
              <td className="px-4 py-2">{c.tax_type}</td>
              <td className="px-4 py-2">{c.period}</td>
              <td className="px-4 py-2"><StageBadge stage={c.stage} /></td>
              <td className={`px-4 py-2 ${deadlineUrgency(c.deadline) === 'overdue' ? 'text-red-600 font-medium' : 'text-gray-500'}`}>
                {c.deadline ?? '–'}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
