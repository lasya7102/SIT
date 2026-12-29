import { useEffect, useState } from 'react';
import { SlidersHorizontal } from 'lucide-react';
import Button from '../ui/Button';
import FormField from '../ui/FormField';

// Filters that are edited in the panel and applied with the button.
export const FILTER_KEYS = ['role', 'company', 'location', 'workMode', 'minStipend', 'maxStipend', 'skills', 'maxDuration', 'paid', 'postedWithin', 'includeStale'];

export default function FilterPanel({ values, meta, onApply, onClear }) {
  const [draft, setDraft] = useState(values);
  useEffect(() => setDraft(values), [values]); // follows the URL (back button, clear)

  const set = (e) => {
    const { name, type, checked, value } = e.target;
    setDraft((d) => ({ ...d, [name]: type === 'checkbox' ? (checked ? 'true' : '') : value }));
  };
  const submit = (e) => {
    e.preventDefault();
    onApply(draft);
  };
  const activeCount = FILTER_KEYS.filter((k) => values[k]).length;

  return (
    <form onSubmit={submit} className="rounded-2xl border border-border bg-surface p-5 shadow-card">
      <div className="mb-4 flex items-center gap-2 text-sm font-semibold text-text">
        <SlidersHorizontal className="h-4 w-4" /> Filters {activeCount > 0 && <span className="rounded-full bg-brand-soft px-2 text-xs text-brand">{activeCount}</span>}
      </div>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <FormField label="Role" name="role" value={draft.role || ''} onChange={set} placeholder="e.g. Backend" />
        <FormField label="Company" name="company" value={draft.company || ''} onChange={set} list="company-options" placeholder="Any company" />
        <FormField label="Location" name="location" value={draft.location || ''} onChange={set} list="location-options" placeholder="Any location" />
        <FormField label="Work mode" name="workMode" as="select" value={draft.workMode || ''} onChange={set}>
          <option value="">Any</option><option value="REMOTE">Remote</option><option value="HYBRID">Hybrid</option><option value="ONSITE">On-site</option>
        </FormField>
        <FormField label="Min stipend (₹/month)" name="minStipend" type="number" min="0" value={draft.minStipend || ''} onChange={set} />
        <FormField label="Max stipend (₹/month)" name="maxStipend" type="number" min="0" value={draft.maxStipend || ''} onChange={set} />
        <FormField label="Required skills" name="skills" value={draft.skills || ''} onChange={set} placeholder="React, Node.js" hint="Comma separated; must include all" />
        <FormField label="Max duration (months)" name="maxDuration" type="number" min="1" value={draft.maxDuration || ''} onChange={set} />
        <FormField label="Paid / unpaid" name="paid" as="select" value={draft.paid || ''} onChange={set}>
          <option value="">Any</option><option value="true">Paid</option><option value="false">Unpaid</option>
        </FormField>
        <FormField label="Posted" name="postedWithin" as="select" value={draft.postedWithin || ''} onChange={set}>
          <option value="">Any time</option><option value="1">Last 24 hours</option><option value="7">Last 7 days</option><option value="30">Last 30 days</option>
        </FormField>
        <label className="flex items-center gap-2 self-end pb-2 text-sm text-text lg:col-span-2">
          <input type="checkbox" name="includeStale" checked={draft.includeStale === 'true'} onChange={set} className="h-4 w-4 accent-[var(--brand)]" />
          Include listings that may be closed
        </label>
      </div>
      <datalist id="company-options">{meta?.companies?.map((c) => <option key={c} value={c} />)}</datalist>
      <datalist id="location-options">{meta?.locations?.map((l) => <option key={l} value={l} />)}</datalist>
      <div className="mt-5 flex justify-end gap-2">
        <Button type="button" variant="ghost" onClick={onClear}>Clear all</Button>
        <Button type="submit">Apply filters</Button>
      </div>
    </form>
  );
}
