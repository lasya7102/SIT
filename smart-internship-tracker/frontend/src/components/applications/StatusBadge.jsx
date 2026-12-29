import { STATUS_META } from '../../utils-status';

export default function StatusBadge({ status, className = '' }) {
  const meta = STATUS_META[status];
  if (!meta) return null;
  return <span className={`inline-flex items-center rounded-full px-2.5 py-1 text-xs font-semibold ${meta.badge} ${className}`}>{meta.label}</span>;
}
