import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { KanbanSquare, SearchX, AlertCircle, Search } from 'lucide-react';
import { applicationApi } from '../api';
import ApplicationCard from '../components/applications/ApplicationCard';
import Pagination from '../components/internships/Pagination';
import EmptyState from '../components/ui/EmptyState';
import Skeleton from '../components/ui/Skeleton';
import Button from '../components/ui/Button';
import { useApplications } from '../context/ApplicationsContext';
import { TABS, TAB_LABEL } from '../utils-status';

const SORTS = [
  { value: 'recent', label: 'Latest update' },
  { value: 'oldest', label: 'Oldest update' },
  { value: 'applied', label: 'Application date' },
  { value: 'company', label: 'Company (A–Z)' },
];

const EMPTY_TAB_TEXT = {
  ALL: 'Save an internship or choose a status on any internship card and it will show up here.',
  SAVED: 'Use the bookmark on an internship to keep it here without applying.',
};

// State lives in the URL (?status=&search=&company=&role=&sort=&page=) like the other list pages.
export default function InternshipManagement() {
  const { version } = useApplications(); // goes up after every save/status change: reload the list
  const [params, setParams] = useSearchParams();
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [searchText, setSearchText] = useState(params.get('search') || '');
  const [roleText, setRoleText] = useState(params.get('role') || '');

  const query = useMemo(() => Object.fromEntries(params.entries()), [params]);
  const tab = TABS.includes(query.status) ? query.status : 'ALL';
  const hasFilters = Boolean(query.search || query.company || query.role);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      setData(await applicationApi.list({ ...query, status: tab === 'ALL' ? undefined : tab }));
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [query, tab]);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { load(); }, [load, version]);

  const update = (changes) =>
    setParams((prev) => {
      const next = new URLSearchParams(prev);
      Object.entries(changes).forEach(([k, v]) => (v && v !== 'ALL' ? next.set(k, v) : next.delete(k)));
      if (!('page' in changes)) next.delete('page');
      return next;
    });
  const submitText = (e) => { e.preventDefault(); update({ search: searchText.trim(), role: roleText.trim() }); };
  const clearFilters = () => { setSearchText(''); setRoleText(''); setParams(tab === 'ALL' ? {} : { status: tab }); };

  const input = 'rounded-lg border border-border bg-surface px-3 py-2 text-sm text-text placeholder:text-muted focus:outline-none focus:ring-2 focus:ring-brand';

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-2xl font-bold text-text">Internship Management</h2>
        <p className="mt-1 text-sm text-muted">Everything you saved or applied to, in one place. Saved is only a bookmark; the other tabs are real applications.</p>
      </div>

      <div className="flex gap-2 overflow-x-auto pb-1" role="tablist" aria-label="Application status">
        {TABS.map((t) => {
          const on = t === tab;
          return (
            <button key={t} role="tab" aria-selected={on} onClick={() => update({ status: t })} className={`shrink-0 rounded-full border px-3 py-1.5 text-sm transition-colors ${on ? 'border-brand bg-brand-soft font-medium text-brand' : 'border-border bg-surface text-muted hover:text-text'}`}>
              {TAB_LABEL[t]}<span className="ml-1.5 text-xs opacity-80">{data ? data.counts[t] : ''}</span>
            </button>
          );
        })}
      </div>

      <form onSubmit={submitText} className="flex flex-wrap items-end gap-3 rounded-2xl border border-border bg-surface p-4 shadow-card">
        <label className="min-w-[10rem] flex-1 text-xs font-medium text-muted">Search
          <span className="relative mt-1 block"><Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-muted" /><input aria-label="Search applications" value={searchText} onChange={(e) => setSearchText(e.target.value)} placeholder="Company, role, location, notes" className={`${input} w-full pl-9`} /></span>
        </label>
        <label className="min-w-[8rem] text-xs font-medium text-muted">Role
          <input aria-label="Filter by role" value={roleText} onChange={(e) => setRoleText(e.target.value)} placeholder="e.g. Backend" className={`${input} mt-1 block w-full`} />
        </label>
        <label className="min-w-[8rem] text-xs font-medium text-muted">Company
          <select aria-label="Filter by company" value={query.company || ''} onChange={(e) => update({ company: e.target.value })} className={`${input} mt-1 block w-full`}>
            <option value="">All companies</option>
            {data?.companies.map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
        </label>
        <label className="min-w-[8rem] text-xs font-medium text-muted">Sort by
          <select aria-label="Sort by" value={query.sort || 'recent'} onChange={(e) => update({ sort: e.target.value === 'recent' ? '' : e.target.value })} className={`${input} mt-1 block w-full`}>
            {SORTS.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
          </select>
        </label>
        <Button type="submit">Search</Button>
        {hasFilters && <Button type="button" variant="ghost" onClick={clearFilters}>Clear</Button>}
      </form>

      {error ? (
        <div className="rounded-2xl border border-border bg-surface shadow-card"><EmptyState icon={AlertCircle} title="Could not load your applications" description={error} action={<Button variant="secondary" onClick={load}>Try again</Button>} /></div>
      ) : loading && !data ? (
        <div className="space-y-4">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-44" />)}</div>
      ) : data.items.length === 0 ? (
        <div className="rounded-2xl border border-border bg-surface shadow-card">
          {hasFilters
            ? <EmptyState icon={SearchX} title="Nothing matches your search" description="Try different words or clear the filters." action={<Button variant="secondary" onClick={clearFilters}>Clear filters</Button>} />
            : <EmptyState icon={KanbanSquare} title={tab === 'ALL' ? 'Nothing tracked yet' : `No ${TAB_LABEL[tab]} internships`} description={EMPTY_TAB_TEXT[tab] || `Internships you move to “${TAB_LABEL[tab]}” will appear here.`} action={<Link to="/internships"><Button>Browse internships</Button></Link>} />}
        </div>
      ) : (
        <>
          <p className="text-sm text-muted" aria-live="polite">{data.total} {data.total === 1 ? 'item' : 'items'}</p>
          <div className="space-y-4">{data.items.map((a) => <ApplicationCard key={a._id} app={a} onChanged={load} />)}</div>
          <Pagination page={data.page} totalPages={data.totalPages} onChange={(p) => update({ page: String(p) })} />
        </>
      )}
    </div>
  );
}
