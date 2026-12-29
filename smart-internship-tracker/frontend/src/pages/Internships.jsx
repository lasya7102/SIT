import { useCallback, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Briefcase, SearchX, AlertCircle } from 'lucide-react';
import { internshipApi } from '../api';
import { useAuth } from '../context/AuthContext';
import InternshipCard from '../components/internships/InternshipCard';
import FilterPanel, { FILTER_KEYS } from '../components/internships/FilterPanel';
import SyncPanel from '../components/internships/SyncPanel';
import Pagination from '../components/internships/Pagination';
import MobileSearch from '../components/internships/MobileSearch';
import EmptyState from '../components/ui/EmptyState';
import Skeleton from '../components/ui/Skeleton';
import Button from '../components/ui/Button';
import Card from '../components/ui/Card';

const SORTS = [
  { value: 'recent', label: 'Recently posted' },
  { value: 'stipendHigh', label: 'Highest stipend' },
  { value: 'stipendLow', label: 'Lowest stipend' },
  { value: 'company', label: 'Company (A–Z)' },
  { value: 'deadline', label: 'Application deadline' },
];

// All state lives in the URL (?search=react&workMode=REMOTE&page=2), so refresh, back button and sharing links work.
export default function Internships() {
  const { user } = useAuth();
  const [params, setParams] = useSearchParams();
  const [data, setData] = useState(null);
  const [meta, setMeta] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  const query = useMemo(() => Object.fromEntries(params.entries()), [params]);
  const filters = useMemo(() => Object.fromEntries(FILTER_KEYS.map((k) => [k, query[k] || ''])), [query]);
  const hasCriteria = Boolean(query.search) || FILTER_KEYS.some((k) => query[k]);

  const loadMeta = useCallback(() => internshipApi.meta().then(setMeta).catch(() => {}), []);
  useEffect(() => { loadMeta(); }, [loadMeta]);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      setData(await internshipApi.list({ ...query, limit: 12 }));
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [query]);
  useEffect(() => { load(); }, [load]);

  const update = (changes) =>
    setParams((prev) => {
      const next = new URLSearchParams(prev);
      Object.entries(changes).forEach(([k, v]) => (v ? next.set(k, v) : next.delete(k)));
      if (!('page' in changes)) next.delete('page'); // any filter change goes back to page 1
      return next;
    });

  const applyFilters = (values) => update(Object.fromEntries(FILTER_KEYS.map((k) => [k, values[k] || ''])));
  const clearAll = () => setParams({});
  const refreshAfterSync = () => { load(); loadMeta(); };

  const nothingSyncedYet = meta && meta.total === 0;

  return (
    <div className="space-y-5">
      <SyncPanel lastSync={meta?.lastSync} lastSyncFailed={meta?.lastSyncFailed} onSynced={refreshAfterSync} />

      <MobileSearch value={query.search} onSearch={(v) => update({ search: v })} />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted" aria-live="polite">
          {data && !loading ? `${data.total} internship${data.total === 1 ? '' : 's'} found` : '\u00A0'}
          {query.search && ` for “${query.search}”`}
        </p>
        <label className="flex items-center gap-2 text-sm text-muted">
          Sort by
          <select value={query.sort || 'recent'} onChange={(e) => update({ sort: e.target.value === 'recent' ? '' : e.target.value })} className="rounded-lg border border-border bg-surface px-3 py-2 text-sm text-text focus:outline-none focus:ring-2 focus:ring-brand">
            {SORTS.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
          </select>
        </label>
      </div>
      {['stipendHigh', 'stipendLow'].includes(query.sort) && <p className="text-xs text-muted">Only listings that state a stipend are shown when sorting by stipend.</p>}
      {query.sort === 'deadline' && <p className="text-xs text-muted">Only listings that state an application deadline are shown when sorting by deadline.</p>}

      <FilterPanel values={filters} meta={meta} onApply={applyFilters} onClear={clearAll} />

      {loading && (
        <div className="grid gap-4 lg:grid-cols-2">{Array.from({ length: 6 }).map((_, i) => <Skeleton key={i} className="h-56" />)}</div>
      )}

      {!loading && error && (
        <Card>
          <EmptyState icon={AlertCircle} title="Could not load internships" description={error} action={<Button onClick={load}>Try again</Button>} />
        </Card>
      )}

      {!loading && !error && data && data.items.length === 0 && (
        <Card>
          {nothingSyncedYet && !hasCriteria ? (
            <EmptyState
              icon={Briefcase}
              title="No internships have been synchronized yet"
              description={user?.role === 'admin' ? 'Use “Sync now” above to fetch internships from IndianAPI. Make sure INDIANAPI_KEY is set in backend/.env.' : 'Listings are fetched automatically from IndianAPI. Please check back soon, or ask an administrator to run a sync.'}
            />
          ) : (
            <EmptyState icon={SearchX} title="No internships match your search" description="Try removing some filters or using different keywords." action={<Button variant="secondary" onClick={clearAll}>Clear search and filters</Button>} />
          )}
        </Card>
      )}

      {!loading && !error && data && data.items.length > 0 && (
        <>
          <div className="grid gap-4 lg:grid-cols-2">{data.items.map((item) => <InternshipCard key={item._id} item={item} />)}</div>
          <Pagination page={data.page} totalPages={data.totalPages} onChange={(p) => { update({ page: p > 1 ? String(p) : '' }); window.scrollTo({ top: 0 }); }} />
        </>
      )}
    </div>
  );
}
