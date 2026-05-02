import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { search, type SearchResults } from '../api';

export function SearchTrigger() {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === 'k') {
        e.preventDefault();
        setOpen(true);
      }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, []);

  return (
    <>
      <button
        onClick={() => setOpen(true)}
        className="flex items-center gap-2 text-sm text-gray-400 bg-gray-100 hover:bg-gray-200 rounded-lg px-3 py-1.5 transition-colors"
      >
        <span>Hledat…</span>
        <kbd className="hidden sm:inline text-xs bg-white border border-gray-300 rounded px-1.5 py-0.5 text-gray-500">⌘K</kbd>
      </button>
      {open && <SearchModal onClose={() => setOpen(false)} />}
    </>
  );
}

function SearchModal({ onClose }: { onClose: () => void }) {
  const [q, setQ] = useState('');
  const [results, setResults] = useState<SearchResults | null>(null);
  const [loading, setLoading] = useState(false);
  const [selectedIdx, setSelectedIdx] = useState(-1);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const navigate = useNavigate();

  useEffect(() => { inputRef.current?.focus(); }, []);

  useEffect(() => {
    setSelectedIdx(-1);
    if (q.length < 2) { setResults(null); return; }
    const timer = setTimeout(async () => {
      setLoading(true);
      const res = await search.query(q);
      setResults(res);
      setLoading(false);
    }, 200);
    return () => clearTimeout(timer);
  }, [q]);

  // Flatten results into a list of { path, element } for keyboard nav
  const flatItems: Array<{ path: string }> = [
    ...(results?.clients.map((c) => ({ path: `/clients/${c.id}` })) ?? []),
    ...(results?.cases.map((c) => ({ path: `/cases/${c.id}` })) ?? []),
  ];

  const go = (path: string) => { navigate(path); onClose(); };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') { onClose(); return; }
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setSelectedIdx((i) => Math.min(i + 1, flatItems.length - 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setSelectedIdx((i) => Math.max(i - 1, -1));
    } else if (e.key === 'Enter' && selectedIdx >= 0 && flatItems[selectedIdx]) {
      e.preventDefault();
      go(flatItems[selectedIdx].path);
    }
  };

  // Scroll selected item into view
  useEffect(() => {
    if (selectedIdx < 0 || !listRef.current) return;
    const el = listRef.current.querySelectorAll('[data-result]')[selectedIdx] as HTMLElement | null;
    el?.scrollIntoView({ block: 'nearest' });
  }, [selectedIdx]);

  const total = flatItems.length;
  const clientCount = results?.clients.length ?? 0;

  const rowClass = (idx: number) =>
    `w-full text-left px-4 py-2.5 flex items-center gap-3 transition-colors ${
      idx === selectedIdx ? 'bg-blue-50 outline-none' : 'hover:bg-gray-50'
    }`;

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center pt-20 px-4" onClick={onClose}>
      <div className="absolute inset-0 bg-black/40" />
      <div
        className="relative bg-white rounded-xl shadow-2xl w-full max-w-lg overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Input */}
        <div className="flex items-center gap-3 px-4 py-3 border-b border-gray-200">
          <svg className="w-4 h-4 text-gray-400 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
          </svg>
          <input
            ref={inputRef}
            className="flex-1 text-sm outline-none"
            placeholder="Hledat klienta, IČO, případ…"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            onKeyDown={handleKeyDown}
          />
          {loading && <span className="text-xs text-gray-400">…</span>}
        </div>

        {/* Results */}
        <div ref={listRef} className="max-h-80 overflow-y-auto">
          {q.length < 2 && (
            <p className="px-4 py-6 text-sm text-gray-400 text-center">Zadejte alespoň 2 znaky</p>
          )}

          {q.length >= 2 && !loading && total === 0 && (
            <p className="px-4 py-6 text-sm text-gray-400 text-center">Nic nenalezeno</p>
          )}

          {clientCount > 0 && (
            <div>
              <p className="px-4 pt-3 pb-1 text-xs font-semibold text-gray-400 uppercase tracking-wide">Klienti</p>
              {results!.clients.map((c, i) => (
                <button
                  key={c.id}
                  data-result
                  onClick={() => go(`/clients/${c.id}`)}
                  className={rowClass(i)}
                >
                  <span className="font-mono text-xs text-gray-400 w-20 shrink-0">{c.ico}</span>
                  <span className="text-sm font-medium text-gray-900">{c.name}</span>
                  {c.vat_payer ? <span className="text-xs text-blue-500 ml-auto">DPH</span> : null}
                </button>
              ))}
            </div>
          )}

          {(results?.cases.length ?? 0) > 0 && (
            <div>
              <p className="px-4 pt-3 pb-1 text-xs font-semibold text-gray-400 uppercase tracking-wide">Případy</p>
              {results!.cases.map((c, i) => (
                <button
                  key={c.id}
                  data-result
                  onClick={() => go(`/cases/${c.id}`)}
                  className={rowClass(clientCount + i)}
                >
                  <span className="text-xs font-mono text-gray-400 w-20 shrink-0">{c.ico}</span>
                  <span className="text-sm text-gray-900 font-medium">{c.client_name}</span>
                  <span className="text-xs text-gray-500">{c.tax_type} · {c.period}</span>
                  {c.deadline && (
                    <span className="text-xs text-gray-400 ml-auto">{c.deadline}</span>
                  )}
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="px-4 py-2 border-t border-gray-100 flex items-center gap-4 text-xs text-gray-400">
          <span>↑↓ Navigace</span>
          <span>↵ Otevřít</span>
          <span>Esc Zavřít</span>
        </div>
      </div>
    </div>
  );
}
