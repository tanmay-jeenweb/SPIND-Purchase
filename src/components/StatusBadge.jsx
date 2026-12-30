import { STATUS_LABELS, STATUS_STYLES } from '../utils/formatters';

export default function StatusBadge({ status, label }) {
  const key = status || 'draft';
  const cls = STATUS_STYLES[key] || 'bg-slate-100 text-slate-700 border-slate-200';
  const text = label || STATUS_LABELS[key] || key;
  return (
    <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold border whitespace-nowrap ${cls}`}>
      {text}
    </span>
  );
}
