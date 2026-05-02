import { useEffect, useRef, useState } from 'react';
import { stagesApi, type StageRecord } from '../api';
import { useStages, useRefreshStages } from '../context/StagesContext';
import { useToast } from './Toast';

const COLORS = ['gray', 'blue', 'yellow', 'orange', 'purple', 'indigo', 'teal', 'green', 'red', 'pink'] as const;

const COLOR_DOT: Record<string, string> = {
  gray: 'bg-gray-400', blue: 'bg-blue-500', yellow: 'bg-yellow-400', orange: 'bg-orange-500',
  purple: 'bg-purple-500', indigo: 'bg-indigo-500', teal: 'bg-teal-500', green: 'bg-green-500',
  red: 'bg-red-500', pink: 'bg-pink-500',
};

const ROLE_META: Record<string, { label: string; cls: string; tip: string }> = {
  start:               { label: 'Výchozí stav',    cls: 'bg-sky-100 text-sky-700',    tip: 'Nové případy začínají v tomto stavu' },
  completeness_check:  { label: 'Urgentní filtr',  cls: 'bg-amber-100 text-amber-700', tip: 'Případy v tomto stavu se zobrazí v urgentním filtru' },
  awaiting_client:     { label: 'Urgentní + e-mail', cls: 'bg-amber-100 text-amber-700', tip: 'Urgentní filtr + tlačítko pro návrh e-mailu klientovi' },
  submitted:           { label: 'Doručení & .p7s', cls: 'bg-teal-100 text-teal-700',  tip: 'Zobrazí sekci doručení s políčkem pro referenci .p7s' },
  delivery_verified:   { label: 'Ověření doručení', cls: 'bg-green-100 text-green-700', tip: 'Sekce doručení zůstává viditelná' },
  archived:            { label: 'Konec případu',   cls: 'bg-gray-200 text-gray-600',  tip: 'Ukončuje případ; volitelně vytváří případ pro další období' },
};

function RoleBadge({ role }: { role: string | null }) {
  if (!role || !ROLE_META[role]) return null;
  const { label, cls, tip } = ROLE_META[role];
  return (
    <span className={`text-xs font-medium px-2 py-0.5 rounded-full cursor-help shrink-0 ${cls}`} title={tip}>
      {label}
    </span>
  );
}

function ColorPicker({ value, onChange }: { value: string; onChange: (c: string) => void }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const handler = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, [open]);

  return (
    <div className="relative" ref={ref}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className={`w-5 h-5 rounded-full border-2 border-white shadow ${COLOR_DOT[value] ?? 'bg-gray-400'}`}
        title="Změnit barvu"
      />
      {open && (
        <div className="absolute left-0 top-7 z-30 bg-white border border-gray-200 rounded-xl p-2 shadow-lg flex flex-wrap gap-1.5 w-36">
          {COLORS.map((c) => (
            <button
              key={c}
              type="button"
              onClick={() => { onChange(c); setOpen(false); }}
              className={`w-5 h-5 rounded-full ${COLOR_DOT[c]} ${value === c ? 'ring-2 ring-offset-1 ring-gray-500' : ''}`}
              title={c}
            />
          ))}
        </div>
      )}
    </div>
  );
}

function StageRow({
  stage,
  onLabelSave,
  onToggleHidden,
  onColorChange,
  onDelete,
  dragHandlers,
  isDragOver,
}: {
  stage: StageRecord;
  onLabelSave: (code: string, label: string) => void;
  onToggleHidden: (code: string, hidden: boolean) => void;
  onColorChange: (code: string, color: string) => void;
  onDelete: (code: string) => void;
  dragHandlers: {
    onDragStart: (e: React.DragEvent, code: string) => void;
    onDragOver: (e: React.DragEvent, code: string) => void;
    onDrop: (e: React.DragEvent) => void;
    onDragEnd: () => void;
  };
  isDragOver: boolean;
}) {
  const [editing, setEditing] = useState(false);
  const [label, setLabel] = useState(stage.label);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => { setLabel(stage.label); }, [stage.label]);
  useEffect(() => { if (editing) inputRef.current?.focus(); }, [editing]);

  const save = () => {
    setEditing(false);
    if (label.trim() && label.trim() !== stage.label) onLabelSave(stage.code, label.trim());
    else setLabel(stage.label);
  };

  return (
    <div
      draggable
      onDragStart={(e) => dragHandlers.onDragStart(e, stage.code)}
      onDragOver={(e) => dragHandlers.onDragOver(e, stage.code)}
      onDrop={dragHandlers.onDrop}
      onDragEnd={dragHandlers.onDragEnd}
      className={`flex items-center gap-3 px-4 py-3 rounded-xl border transition-colors ${
        isDragOver ? 'border-blue-400 bg-blue-50' : 'border-gray-200 bg-white'
      } ${stage.hidden ? 'opacity-50' : ''}`}
    >
      {/* Drag handle */}
      <span className="text-gray-300 cursor-grab active:cursor-grabbing select-none text-lg leading-none">⠿</span>

      {/* Color picker */}
      <ColorPicker
        value={stage.color}
        onChange={(c) => onColorChange(stage.code, c)}
      />

      {/* Label */}
      <div className="flex-1 min-w-0">
        {editing ? (
          <input
            ref={inputRef}
            value={label}
            onChange={(e) => setLabel(e.target.value)}
            onBlur={save}
            onKeyDown={(e) => { if (e.key === 'Enter') save(); if (e.key === 'Escape') { setLabel(stage.label); setEditing(false); } }}
            className="w-full text-sm font-medium border border-blue-400 rounded px-2 py-0.5 focus:outline-none focus:ring-1 focus:ring-blue-500"
          />
        ) : (
          <button
            type="button"
            onClick={() => setEditing(true)}
            className="text-sm font-medium text-gray-800 hover:text-blue-600 text-left w-full truncate"
            title="Kliknutím upravíte název"
          >
            {stage.label}
          </button>
        )}
        <p className="text-xs text-gray-400 font-mono mt-0.5">{stage.code}</p>
      </div>

      {/* Role badge */}
      <RoleBadge role={stage.role} />

      {/* Visibility toggle */}
      <button
        type="button"
        onClick={() => onToggleHidden(stage.code, !stage.hidden)}
        className={`text-xs px-2 py-1 rounded-lg border shrink-0 transition-colors ${
          stage.hidden
            ? 'border-gray-200 text-gray-400 hover:border-blue-300 hover:text-blue-600'
            : 'border-green-200 text-green-700 bg-green-50 hover:bg-green-100'
        }`}
        title={stage.hidden ? 'Skrytý – kliknutím zobrazíte' : 'Viditelný – kliknutím skryjete'}
      >
        {stage.hidden ? 'Skrytý' : 'Viditelný'}
      </button>

      {/* Delete */}
      {stage.is_system ? (
        <span className="text-gray-200 text-base shrink-0" title="Systémový stav nelze smazat">🔒</span>
      ) : (
        <button
          type="button"
          onClick={() => onDelete(stage.code)}
          className="text-gray-300 hover:text-red-500 text-base shrink-0"
          title="Smazat stav"
        >
          ✕
        </button>
      )}
    </div>
  );
}

export function StageManager() {
  const contextStages = useStages();
  const refresh = useRefreshStages();
  const { toast } = useToast();

  const [localStages, setLocalStages] = useState<StageRecord[]>([]);
  const [dragOverCode, setDragOverCode] = useState<string | null>(null);
  const draggedCode = useRef<string | null>(null);

  const [addLabel, setAddLabel] = useState('');
  const [addColor, setAddColor] = useState('gray');
  const [adding, setAdding] = useState(false);

  useEffect(() => { setLocalStages(contextStages); }, [contextStages]);

  const handleDragStart = (_e: React.DragEvent, code: string) => {
    draggedCode.current = code;
  };

  const handleDragOver = (e: React.DragEvent, code: string) => {
    e.preventDefault();
    setDragOverCode(code);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    const from = draggedCode.current;
    const to = dragOverCode;
    if (!from || !to || from === to) return;

    const next = [...localStages];
    const fromIdx = next.findIndex((s) => s.code === from);
    const toIdx = next.findIndex((s) => s.code === to);
    const [moved] = next.splice(fromIdx, 1);
    next.splice(toIdx, 0, moved);
    setLocalStages(next);

    stagesApi.reorder(next.map((s) => s.code))
      .then(() => refresh())
      .catch(() => toast('Pořadí se nepodařilo uložit', 'error'));
  };

  const handleDragEnd = () => {
    draggedCode.current = null;
    setDragOverCode(null);
  };

  const handleLabelSave = async (code: string, label: string) => {
    try {
      await stagesApi.update(code, { label });
      refresh();
    } catch (e: any) {
      toast(e.message, 'error');
    }
  };

  const handleToggleHidden = async (code: string, hidden: boolean) => {
    try {
      setLocalStages((prev) => prev.map((s) => s.code === code ? { ...s, hidden: hidden ? 1 : 0 } : s));
      await stagesApi.update(code, { hidden });
      refresh();
    } catch (e: any) {
      toast(e.message, 'error');
    }
  };

  const handleColorChange = async (code: string, color: string) => {
    try {
      setLocalStages((prev) => prev.map((s) => s.code === code ? { ...s, color } : s));
      await stagesApi.update(code, { color });
      refresh();
    } catch (e: any) {
      toast(e.message, 'error');
    }
  };

  const handleDelete = async (code: string) => {
    if (!confirm(`Smazat stav "${localStages.find((s) => s.code === code)?.label ?? code}"?`)) return;
    try {
      await stagesApi.delete(code);
      refresh();
      toast('Stav smazán');
    } catch (e: any) {
      toast(e.message, 'error');
    }
  };

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!addLabel.trim()) return;
    setAdding(true);
    try {
      await stagesApi.create({ label: addLabel.trim(), color: addColor });
      setAddLabel('');
      setAddColor('gray');
      refresh();
      toast('Stav přidán');
    } catch (e: any) {
      toast(e.message, 'error');
    } finally {
      setAdding(false);
    }
  };

  const dragHandlers = { onDragStart: handleDragStart, onDragOver: handleDragOver, onDrop: handleDrop, onDragEnd: handleDragEnd };

  return (
    <section className="bg-white rounded-xl border border-gray-200 p-6 space-y-4">
      <div className="flex items-start justify-between">
        <div>
          <h2 className="text-sm font-semibold text-gray-700 uppercase tracking-wide">Správa stavů případů</h2>
          <p className="text-xs text-gray-400 mt-1">
            Přetažením změňte pořadí průběhu. Klikněte na název pro úpravu. Stavy se speciální funkcí jsou označeny.
          </p>
        </div>
      </div>

      {/* Legend */}
      <div className="flex flex-wrap gap-2 pb-2 border-b border-gray-100">
        {Object.entries(ROLE_META).map(([role, { label, cls, tip }]) => (
          <span key={role} className={`text-xs font-medium px-2 py-0.5 rounded-full cursor-help ${cls}`} title={tip}>
            {label}
          </span>
        ))}
      </div>

      {/* Stage rows */}
      <div className="space-y-2">
        {localStages.map((stage) => (
          <StageRow
            key={stage.code}
            stage={stage}
            onLabelSave={handleLabelSave}
            onToggleHidden={handleToggleHidden}
            onColorChange={handleColorChange}
            onDelete={handleDelete}
            dragHandlers={dragHandlers}
            isDragOver={dragOverCode === stage.code && draggedCode.current !== stage.code}
          />
        ))}
      </div>

      {/* Add custom stage */}
      <form onSubmit={handleAdd} className="flex items-center gap-2 pt-2 border-t border-gray-100">
        <div className="flex items-center gap-2 shrink-0">
          {COLORS.map((c) => (
            <button
              key={c}
              type="button"
              onClick={() => setAddColor(c)}
              className={`w-4 h-4 rounded-full ${COLOR_DOT[c]} ${addColor === c ? 'ring-2 ring-offset-1 ring-gray-500' : ''}`}
            />
          ))}
        </div>
        <input
          className="flex-1 text-sm border border-gray-300 rounded-lg px-3 py-1.5 focus:outline-none focus:ring-2 focus:ring-blue-500"
          placeholder="Název nového stavu…"
          value={addLabel}
          onChange={(e) => setAddLabel(e.target.value)}
        />
        <button
          type="submit"
          disabled={adding || !addLabel.trim()}
          className="bg-blue-600 text-white px-4 py-1.5 rounded-lg text-sm font-medium hover:bg-blue-700 disabled:opacity-40 whitespace-nowrap"
        >
          {adding ? '…' : '+ Přidat stav'}
        </button>
      </form>
    </section>
  );
}
