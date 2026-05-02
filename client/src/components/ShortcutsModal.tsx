export const SHORTCUTS = [
  { keys: '?', description: 'Zobrazit tuto nápovědu' },
  { keys: 'g d', description: 'Přejít na přehled (Dashboard)' },
  { keys: 'g c', description: 'Přejít na případy' },
  { keys: 'g k', description: 'Přejít na klienty' },
  { keys: 'n', description: 'Nový případ (na stránce Případy)' },
  { keys: 'e', description: 'Posunout do dalšího stavu (na stránce případu)' },
];

export function ShortcutsModal({ onClose }: { onClose: () => void }) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center px-4" onClick={onClose}>
      <div className="absolute inset-0 bg-black/40" />
      <div
        className="relative bg-white rounded-xl shadow-2xl w-full max-w-md p-6 space-y-4"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-semibold text-gray-900">Klávesové zkratky</h2>
          <button onClick={onClose} className="text-gray-400 hover:text-gray-600 text-xl leading-none">×</button>
        </div>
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
        <p className="text-xs text-gray-400">Zkratky jsou neaktivní při psaní do polí.</p>
      </div>
    </div>
  );
}
