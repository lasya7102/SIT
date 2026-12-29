import { useCallback, useEffect, useState } from 'react';
import { AlarmClock, Plus, Pencil, Trash2, AlertCircle } from 'lucide-react';
import { reminderApi } from '../../api';
import Button from '../ui/Button';
import EmptyState from '../ui/EmptyState';
import Skeleton from '../ui/Skeleton';
import { useToast } from '../../context/ToastContext';
import { formatDateTime } from '../../utils-format';

const TYPES = [['OA', 'Online assessment'], ['INTERVIEW', 'Interview'], ['DEADLINE', 'Application deadline'], ['FOLLOW_UP', 'Follow-up email'], ['PREPARATION', 'Preparation']];
const TYPE_LABEL = Object.fromEntries(TYPES);
const FILTERS = [['upcoming', 'Upcoming'], ['overdue', 'Overdue'], ['completed', 'Completed'], ['all', 'All']];

const toLocalInput = (v) => {
  const d = new Date(v); const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
};
const blank = () => ({ title: '', type: 'PREPARATION', dueAt: '', notes: '' });
const input = 'w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-text focus:outline-none focus:ring-2 focus:ring-brand';

function ReminderForm({ initial, onSaved, onCancel }) {
  const toast = useToast();
  const [form, setForm] = useState(initial ? { title: initial.title, type: initial.type, dueAt: toLocalInput(initial.dueAt), notes: initial.notes || '' } : blank());
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);
  const set = (e) => setForm((f) => ({ ...f, [e.target.name]: e.target.value }));

  const submit = async (e) => {
    e.preventDefault();
    const next = {};
    if (!form.title.trim()) next.title = 'Give the reminder a title';
    if (!form.dueAt) next.dueAt = 'Choose a date and time';
    setErrors(next);
    if (Object.keys(next).length) return;
    setSaving(true);
    try {
      const payload = { title: form.title.trim(), type: form.type, dueAt: new Date(form.dueAt).toISOString(), notes: form.notes };
      if (initial) await reminderApi.update(initial._id, payload); else await reminderApi.create(payload);
      toast.success(initial ? 'Reminder updated' : 'Reminder created');
      onSaved();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={submit} className="grid gap-3 rounded-xl border border-border bg-surface-2 p-4 sm:grid-cols-2" noValidate>
      <div className="sm:col-span-2">
        <label htmlFor="rem-title" className="mb-1 block text-xs font-medium text-muted">Title</label>
        <input id="rem-title" name="title" value={form.title} onChange={set} maxLength={120} placeholder="e.g. Email recruiter at Acme" aria-invalid={errors.title ? 'true' : undefined} className={input} />
        {errors.title && <p className="mt-1 text-xs text-danger">{errors.title}</p>}
      </div>
      <div>
        <label htmlFor="rem-type" className="mb-1 block text-xs font-medium text-muted">Kind</label>
        <select id="rem-type" name="type" value={form.type} onChange={set} className={input}>{TYPES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
      </div>
      <div>
        <label htmlFor="rem-due" className="mb-1 block text-xs font-medium text-muted">Remind me at</label>
        <input id="rem-due" name="dueAt" type="datetime-local" value={form.dueAt} onChange={set} aria-invalid={errors.dueAt ? 'true' : undefined} className={input} />
        {errors.dueAt && <p className="mt-1 text-xs text-danger">{errors.dueAt}</p>}
      </div>
      <div className="sm:col-span-2">
        <label htmlFor="rem-notes" className="mb-1 block text-xs font-medium text-muted">Notes (optional)</label>
        <textarea id="rem-notes" name="notes" rows={2} maxLength={500} value={form.notes} onChange={set} className={input} />
      </div>
      <div className="flex justify-end gap-2 sm:col-span-2">
        <Button type="button" variant="secondary" onClick={onCancel}>Cancel</Button>
        <Button type="submit" loading={saving}>{initial ? 'Save changes' : 'Add reminder'}</Button>
      </div>
    </form>
  );
}

export default function RemindersPanel() {
  const toast = useToast();
  const [filter, setFilter] = useState('upcoming');
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [form, setForm] = useState(null); // null = hidden, {} = new, reminder = editing

  const load = useCallback(async () => {
    setError('');
    try { setData(await reminderApi.list({ status: filter })); } catch (e) { setError(e.message); }
  }, [filter]);
  useEffect(() => { load(); }, [load]);

  const toggle = async (r) => { try { await reminderApi.update(r._id, { completed: !r.completed }); load(); } catch (e) { toast.error(e.message); } };
  const remove = async (r) => {
    if (!window.confirm(`Delete the reminder "${r.title}"?`)) return;
    try { await reminderApi.remove(r._id); load(); } catch (e) { toast.error(e.message); }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2" role="group" aria-label="Reminder filter">
          {FILTERS.map(([v, l]) => (
            <button key={v} type="button" onClick={() => setFilter(v)} aria-pressed={filter === v} className={`rounded-full border px-3 py-1.5 text-sm ${filter === v ? 'border-brand bg-brand-soft font-medium text-brand' : 'border-border bg-surface text-muted hover:text-text'}`}>
              {l}{data ? <span className="ml-1.5 text-xs opacity-80">{data.counts[v]}</span> : null}
            </button>
          ))}
        </div>
        {!form && <Button onClick={() => setForm({})}><Plus className="h-4 w-4" /> New reminder</Button>}
      </div>

      {form && <ReminderForm initial={form._id ? form : null} onCancel={() => setForm(null)} onSaved={() => { setForm(null); load(); }} />}

      {error ? <EmptyState compact icon={AlertCircle} title="Could not load reminders" description={error} action={<Button variant="secondary" onClick={load}>Try again</Button>} />
        : !data ? <Skeleton className="h-32" />
        : data.items.length === 0 ? <EmptyState compact icon={AlarmClock} title={filter === 'all' ? 'No reminders yet' : `No ${filter} reminders`} description="Add reminders for assessments, interviews, deadlines, follow-up emails or preparation. You will get a notification when they are due." />
        : (
          <ul className="space-y-2">
            {data.items.map((r) => (
              <li key={r._id} className="flex items-start gap-3 rounded-xl border border-border px-4 py-3">
                <input type="checkbox" checked={r.completed} onChange={() => toggle(r)} aria-label={`${r.completed ? 'Mark not completed' : 'Mark completed'}: ${r.title}`} className="mt-1 h-4 w-4 accent-[var(--brand)]" />
                <div className="min-w-0 flex-1">
                  <p className={`text-sm font-medium ${r.completed ? 'text-muted line-through' : 'text-text'}`}>{r.title}</p>
                  <p className="mt-0.5 text-xs text-muted">
                    <span className="mr-2 rounded bg-surface-2 px-1.5 py-0.5">{TYPE_LABEL[r.type]}</span>
                    <span className={r.state === 'overdue' ? 'font-medium text-danger' : ''}>{formatDateTime(r.dueAt)}{r.state === 'overdue' ? ' · overdue' : ''}</span>
                  </p>
                  {r.notes && <p className="mt-1 whitespace-pre-line break-words text-xs text-muted">{r.notes}</p>}
                </div>
                <button type="button" onClick={() => setForm(r)} aria-label={`Edit reminder: ${r.title}`} className="rounded p-1 text-muted hover:bg-surface-2 hover:text-text"><Pencil className="h-4 w-4" /></button>
                <button type="button" onClick={() => remove(r)} aria-label={`Delete reminder: ${r.title}`} className="rounded p-1 text-muted hover:bg-surface-2 hover:text-danger"><Trash2 className="h-4 w-4" /></button>
              </li>
            ))}
          </ul>
        )}
    </div>
  );
}
