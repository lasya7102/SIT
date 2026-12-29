import { Link } from 'react-router-dom';

export default function StatTile({ icon: Icon, label, value, hint, to }) {
  const body = (
    <>
      <div className="flex items-center gap-2 text-xs font-medium text-muted"><Icon className="h-4 w-4 text-brand" />{label}</div>
      <p className="mt-2 text-2xl font-bold text-text">{value ?? '–'}</p>
      {hint && <p className="mt-0.5 text-xs text-muted">{hint}</p>}
    </>
  );
  return to
    ? <Link to={to} className="block rounded-xl border border-border bg-surface p-4 transition-colors hover:border-brand/50">{body}</Link>
    : <div className="rounded-xl border border-border bg-surface p-4">{body}</div>;
}
