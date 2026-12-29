import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Sparkles, SearchX, AlertCircle, FileText, Briefcase, Info } from 'lucide-react';
import { recommendationApi, internshipApi } from '../api';
import InternshipCard from '../components/internships/InternshipCard';
import FilterPanel, { FILTER_KEYS } from '../components/internships/FilterPanel';
import Pagination from '../components/internships/Pagination';
import MobileSearch from '../components/internships/MobileSearch';
import EmptyState from '../components/ui/EmptyState';
import Skeleton from '../components/ui/Skeleton';
import Button from '../components/ui/Button';
import Card from '../components/ui/Card';
import { useResume } from '../context/ResumeContext';

const SORTS = [
  { value: 'match', label: 'Best match' },
  { value: 'recent', label: 'Recently posted' },
  { value: 'stipendHigh', label: 'Highest stipend' },
  { value: 'stipendLow', label: 'Lowest stipend' },
  { value: 'company', label: 'Company (A–Z)' },
  { value: 'deadline', label: 'Application deadline' },
];

// Match-threshold chips. `count` says how many internships are at or above that level.
function matchChips(d, total) {
  const n = (k) => d?.[k] || 0;
  return [
    { value: '', label: 'All', count: total },
    { value: '1', label: 'Any match', count: n('75-100') + n('50-74') + n('25-49') + n('1-24') },
    { value: '25', label: '25%+', count: n('75-100') + n('50-74') + n('25-49') },
    { value: '50', label: '50%+', count: n('75-100') + n('50-74') },
    { value: '75', label: '75%+', count: n('75-100') },
  ];
}

// Same URL-driven approach as All Internships: ?search=&sort=&minMatch=&page= plus the shared filters.
export default function Recommended() {
  const { active } = useResume();
  const [params, setParams] = useSearchParams();
  const [data, setData] = useState(null);
  const [meta, setMeta] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  const query = useMemo(() => Object.fromEntries(params.entries()), [params]);
  const filters = useMemo(() => Object.fromEntries(FILTER_KEYS.map((k) => [k, query[k] || ''])), [query]);
  const hasCriteria = Boolean(query.search || query.minMatch) || FILTER_KEYS.some((k) => query[k]);

  // The skill list is part of the dependency: edit your skills or upload a new resume and this reloads (recalculation).
  const skillsKey = active ? `${active._id}:${active.skills.join('|')}` : 'none';

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      setData(await recommendationApi.list({ ...query, sort: query.sort || 'match', limit: 12 }));
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query, skillsKey]);
  useEffect(() => { load(); }, [load]);
  useEffect(() => { internshipApi.meta().then(setMeta).catch(() => {}); }, []);

  const update = (changes) =>
    setParams((prev) => {
      const next = new URLSearchParams(prev);
      Object.entries(changes).forEach(([k, v]) => (v ? next.set(k, v) : next.delete(k)));
      if (!('page' in changes)) next.delete('page');
      return next;
    });
  const applyFilters = (values) => update(Object.fromEntries(FILTER_KEYS.map((k) => [k, values[k] || ''])));
  const clearAll = () => setParams({});

  const totalAll = data ? Object.values(data.distribution).reduce((a, b) => a + b, 0) : 0;
  const nothingSynced = meta && meta.total === 0;

  return (
    <div className="space-y-5">
      <MobileSearch value={query.search} onSearch={(v) => update({ search: v })} />

      {data?.hasResume && (
        <p className="flex items-start gap-2 text-sm text-muted">
          <Info className="mt-0.5 h-4 w-4 shrink-0" />
          <span>Matched against the {data.skillCount} skill{data.skillCount === 1 ? '' : 's'} on your active resume. <Link to="/" className="text-brand hover:underline">Edit skills</Link> and the results update.</span>
        </p>
      )}

      {data?.hasResume && data.skillCount === 0 && (
        <div className="rounded-xl border border-border bg-surface-2 p-3 text-sm text-text">Your resume has no skills yet, so every internship shows 0%. <Link to="/" className="font-medium text-brand hover:underline">Add your skills</Link>.</div>
      )}

      {(loading || data?.hasResume) && (
        <>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap gap-2" role="group" aria-label="Minimum match">
              {matchChips(data?.distribution, totalAll).map((c) => {
                const on = (query.minMatch || '') === c.value;
                return (
                  <button key={c.label} onClick={() => update({ minMatch: c.value })} aria-pressed={on} className={`rounded-full border px-3 py-1.5 text-sm transition-colors ${on ? 'border-brand bg-brand-soft font-medium text-brand' : 'border-border bg-surface text-muted hover:text-text'}`}>
                    {c.label}{data ? <span className="ml-1.5 text-xs opacity-80">{c.count}</span> : null}
                  </button>
                );
              })}
            </div>
            <label className="flex items-center gap-2 text-sm text-muted">
              Sort by
              <select value={query.sort || 'match'} onChange={(e) => update({ sort: e.target.value === 'match' ? '' : e.target.value })} className="rounded-lg border border-border bg-surface px-3 py-2 text-sm text-text focus:outline-none focus:ring-2 focus:ring-brand">
                {SORTS.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
              </select>
            </label>
          </div>
          <p className="text-sm text-muted" aria-live="polite">{data && !loading ? `${data.total} internship${data.total === 1 ? '' : 's'}` : '\u00A0'}{query.search && ` for “${query.search}”`}</p>
          <FilterPanel values={filters} meta={meta} onApply={applyFilters} onClear={clearAll} />
        </>
      )}

      {loading && <div className="grid gap-4 lg:grid-cols-2">{Array.from({ length: 6 }).map((_, i) => <Skeleton key={i} className="h-72" />)}</div>}

      {!loading && error && <Card><EmptyState icon={AlertCircle} title="Could not load recommendations" description={error} action={<Button onClick={load}>Try again</Button>} /></Card>}

      {!loading && !error && data && !data.hasResume && (
        <Card><EmptyState icon={FileText} title="Upload your resume to get recommendations" description="We compare the skills on your resume with what each internship asks for, and rank them by how well you match." action={<Link to="/"><Button>Go to dashboard to upload</Button></Link>} /></Card>
      )}

      {!loading && !error && data?.hasResume && data.items.length === 0 && (
        <Card>
          {nothingSynced ? (
            <EmptyState icon={Briefcase} title="No internships have been synchronized yet" description="Recommendations appear once internships are fetched from IndianAPI. An administrator can run a sync from the All Internships page." action={<Link to="/internships"><Button variant="secondary">Go to All Internships</Button></Link>} />
          ) : hasCriteria ? (
            <EmptyState icon={SearchX} title="No internships match these filters" description="Lower the match threshold or remove some filters to explore internships you only partly match." action={<Button variant="secondary" onClick={clearAll}>Clear search and filters</Button>} />
          ) : (
            <EmptyState icon={Sparkles} title="No active internships to match yet" description="Check back after the next synchronization." />
          )}
        </Card>
      )}

      {!loading && !error && data?.hasResume && data.items.length > 0 && (
        <>
          <div className="grid gap-4 lg:grid-cols-2">{data.items.map((item) => <InternshipCard key={item._id} item={item} match={item.match} />)}</div>
          <Pagination page={data.page} totalPages={data.totalPages} onChange={(p) => { update({ page: p > 1 ? String(p) : '' }); window.scrollTo({ top: 0 }); }} />
        </>
      )}
    </div>
  );
}
