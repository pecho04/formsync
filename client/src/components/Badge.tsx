import { useStages } from '../context/StagesContext';

export const COLOR_CLASS: Record<string, string> = {
  blue:   'bg-blue-100 text-blue-800',
  gray:   'bg-gray-100 text-gray-700',
  yellow: 'bg-yellow-100 text-yellow-800',
  orange: 'bg-orange-100 text-orange-800',
  purple: 'bg-purple-100 text-purple-800',
  indigo: 'bg-indigo-100 text-indigo-800',
  teal:   'bg-teal-100 text-teal-800',
  green:  'bg-green-100 text-green-800',
  red:    'bg-red-100 text-red-800',
  pink:   'bg-pink-100 text-pink-800',
};

export function StageBadge({ stage }: { stage: string }) {
  const stages = useStages();
  const meta = stages.find((s) => s.code === stage);
  const label = meta?.label ?? stage;
  const color = COLOR_CLASS[meta?.color ?? ''] ?? 'bg-gray-100 text-gray-700';
  return (
    <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ${color}`}>
      {label}
    </span>
  );
}

export function useStageLabels(): Record<string, string> {
  const stages = useStages();
  const result: Record<string, string> = {};
  for (const s of stages) result[s.code] = s.label;
  return result;
}

// Kept for any callers that haven't migrated to useStageLabels yet
export const STAGE_META_MAP: Record<string, { label: string; color: string }> = {};
