import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ListChecks, AlertCircle } from 'lucide-react';
import { applicationApi } from '../../api';
import EmptyState from '../ui/EmptyState';
import Skeleton from '../ui/Skeleton';
import { useApplications } from '../../context/ApplicationsContext';
import { STATUS_META, TABS, TAB_LABEL } from '../../utils-status';

// Dashboard statistics (Phase 5). One shared loader so the overview and the "upcoming events" card show the same data.
export function useApplicationStats() {
  const { version } = useApplications();
  const [state, setState] = useState({ data: null, error: '', loading: true });
  useEffect(() => {
    let alive = true;
    applicationApi.stats()
      .then((data) => alive && setState({ data, error: '', loading: false }))
      .catch((e) => alive && setState({ data: null, error: e.message, loading: false }));
    return () => { alive = false; };
  }, [version]);
  return state;
}

export default function ApplicationOverview({ stats }) {
  const { data, error, loading } = stats;
  if (loading) return <Skeleton className="h-28" />;
  if (error) return <EmptyState compact icon={AlertCircle} title="Could not load your statistics" description={error} />;
  if (data.counts.ALL === 0) return <EmptyState compact icon={ListChecks} title="No applications yet" description="Once you save or apply to internships, your status counts will appear here." action={<Link to="/internships" className="text-sm font-medium text-brand hover:underline">Browse internships</Link>} />;

  return (
    <div>
      <p className="mb-3 text-sm text-muted"><strong className="text-text">{data.applied}</strong> applied · <strong className="text-text">{data.counts.SAVED}</strong> saved</p>
      <ul className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {TABS.filter((t) => t !== 'ALL').map((t) => (
          <li key={t}>
            <Link to={`/management?status=${t}`} className="block rounded-xl border border-border p-3 transition-colors hover:border-brand/50 hover:bg-surface-2">
              <span className="block text-2xl font-bold text-text">{data.counts[t]}</span>
              <span className={`mt-1 inline-block rounded-full px-2 py-0.5 text-xs font-semibold ${STATUS_META[t].badge}`}>{TAB_LABEL[t]}</span>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
