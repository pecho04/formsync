import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { stats, type StatsData } from '../api';

export function StatsPage() {
  const [data, setData] = useState<StatsData | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    stats.get().then((d) => { setData(d); setLoading(false); });
  }, []);

  if (loading) return <p className="text-gray-400">Načítání…</p>;
  if (!data) return <p className="text-red-500">Chyba načítání statistik.</p>;

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-bold text-gray-900">Statistiky a průchodnost</h1>
        {data.avgTotalDays !== null && (
          <p className="text-gray-500 text-sm mt-1">
            Průměrná délka zpracování případu (od vytvoření po archivaci):{' '}
            <strong className="text-gray-800">{data.avgTotalDays} dní</strong>
          </p>
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Cases created per month */}
        <section className="bg-white rounded-xl border border-gray-200 p-5">
          <h2 className="text-sm font-semibold text-gray-700 uppercase tracking-wide mb-4">Nové případy / měsíc</h2>
          <MonthBars data={data.casesByMonth} color="bg-blue-400" />
        </section>

        {/* Cases archived per month */}
        <section className="bg-white rounded-xl border border-gray-200 p-5">
          <h2 className="text-sm font-semibold text-gray-700 uppercase tracking-wide mb-4">Archivované případy / měsíc</h2>
          <MonthBars data={data.archivedByMonth} color="bg-green-400" />
        </section>
      </div>

      {/* Avg days per stage */}
      <section className="bg-white rounded-xl border border-gray-200 p-5">
        <h2 className="text-sm font-semibold text-gray-700 uppercase tracking-wide mb-4">Průměrná délka v každém stavu (dny)</h2>
        {data.avgDaysPerStage.length === 0 ? (
          <p className="text-gray-400 text-sm">Nedostatek dat.</p>
        ) : (
          <div className="space-y-2">
            {data.avgDaysPerStage.map((row) => {
              const max = Math.max(...data.avgDaysPerStage.map((r) => r.avg_days), 1);
              const pct = Math.round((row.avg_days / max) * 100);
              const label = data.stageLabels[row.stage] ?? row.stage;
              return (
                <div key={row.stage} className="flex items-center gap-3">
                  <span className="text-xs text-gray-500 w-44 shrink-0 truncate">{label}</span>
                  <div className="flex-1 bg-gray-100 rounded-full h-3 overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all ${row.avg_days > 7 ? 'bg-orange-400' : 'bg-blue-400'}`}
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                  <span className="text-xs font-semibold text-gray-700 w-14 text-right shrink-0">
                    {row.avg_days}d
                  </span>
                </div>
              );
            })}
          </div>
        )}
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* By tax type */}
        <section className="bg-white rounded-xl border border-gray-200 p-5">
          <h2 className="text-sm font-semibold text-gray-700 uppercase tracking-wide mb-4">Případy podle typu daně</h2>
          {data.byTaxType.length === 0 ? (
            <p className="text-gray-400 text-sm">Žádná data.</p>
          ) : (
            <div className="space-y-2">
              {data.byTaxType.map((row) => {
                const max = Math.max(...data.byTaxType.map((r) => r.count), 1);
                const pct = Math.round((row.count / max) * 100);
                return (
                  <div key={row.tax_type} className="flex items-center gap-3">
                    <Link
                      to={`/cases?tax_type=${encodeURIComponent(row.tax_type)}`}
                      className="text-xs text-blue-600 hover:underline w-20 shrink-0 truncate"
                    >
                      {row.tax_type}
                    </Link>
                    <div className="flex-1 bg-gray-100 rounded-full h-3 overflow-hidden">
                      <div className="h-full bg-indigo-400 rounded-full" style={{ width: `${pct}%` }} />
                    </div>
                    <span className="text-xs font-semibold text-gray-700 w-8 text-right shrink-0">{row.count}</span>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* Top clients */}
        <section className="bg-white rounded-xl border border-gray-200 p-5">
          <h2 className="text-sm font-semibold text-gray-700 uppercase tracking-wide mb-4">Nejaktivnější klienti (počet případů)</h2>
          {data.topClients.length === 0 ? (
            <p className="text-gray-400 text-sm">Žádná data.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="min-w-full text-sm">
                <thead>
                  <tr className="border-b border-gray-100">
                    <th className="text-left text-xs font-medium text-gray-400 uppercase pb-2 pr-4">Klient</th>
                    <th className="text-left text-xs font-medium text-gray-400 uppercase pb-2 pr-4">IČO</th>
                    <th className="text-right text-xs font-medium text-gray-400 uppercase pb-2">Případů</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-50">
                  {data.topClients.map((c) => (
                    <tr key={c.ico} className="hover:bg-gray-50">
                      <td className="py-1.5 pr-4 font-medium text-gray-800 truncate max-w-xs">{c.name}</td>
                      <td className="py-1.5 pr-4 font-mono text-gray-400 text-xs">{c.ico}</td>
                      <td className="py-1.5 text-right font-semibold text-gray-700">{c.case_count}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}

function MonthBars({ data, color }: { data: { month: string; count: number }[]; color: string }) {
  if (data.length === 0) return <p className="text-gray-400 text-sm">Nedostatek dat.</p>;
  const max = Math.max(...data.map((d) => d.count), 1);
  return (
    <div className="space-y-1.5">
      {data.map((row) => {
        const pct = Math.round((row.count / max) * 100);
        return (
          <div key={row.month} className="flex items-center gap-3">
            <span className="text-xs text-gray-400 w-16 shrink-0 font-mono">{row.month}</span>
            <div className="flex-1 bg-gray-100 rounded-full h-4 overflow-hidden">
              <div className={`h-full rounded-full ${color}`} style={{ width: `${pct}%` }} />
            </div>
            <span className="text-xs font-semibold text-gray-700 w-6 text-right shrink-0">{row.count}</span>
          </div>
        );
      })}
    </div>
  );
}
