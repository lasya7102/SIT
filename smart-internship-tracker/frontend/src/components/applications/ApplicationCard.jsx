import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Building2, MapPin, Wallet, CalendarCheck, Hourglass, CalendarX, ExternalLink, History, Pencil, StickyNote, AlertTriangle } from 'lucide-react';
import EventScheduler from './EventScheduler';
import StatusMenu from './StatusMenu';
import StatusBadge from './StatusBadge';
import Button from '../ui/Button';
import { applicationApi } from '../../api';
import { useToast } from '../../context/ToastContext';
import { formatStipend, formatDate, formatDuration, MISSING } from '../../utils-format';
import { formatIstDateTime, toIstDateInputValue, fromIstInput } from '../../utils-datetime';
import { STATUS_META } from '../../utils-status';

const AVAILABILITY_NOTE = { EXPIRED: 'Listing expired', INACTIVE: 'Listing closed', STALE: 'Listing may be closed' };

const dateTime = (v) => formatIstDateTime(v);

function Fact({ icon: Icon, label, children }) {
  return (
    <div className="flex items-start gap-2">
      <Icon className="mt-0.5 h-4 w-4 shrink-0 text-muted" />
      <div><dt className="text-xs text-muted">{label}</dt><dd className="text-sm text-text">{children}</dd></div>
    </div>
  );
}

// Applied date and notes. (The three event dates are edited one by one in EventScheduler.)
function EditForm({ app, onSaved, onCancel }) {
  const toast = useToast();
  const [form, setForm] = useState({ appliedAt: toIstDateInputValue(app.appliedAt), notes: app.notes || '' });
  const [saving, setSaving] = useState(false);
  const set = (e) => setForm((f) => ({ ...f, [e.target.name]: e.target.value }));

  const submit = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      await applicationApi.update(app._id, {
        ...(app.status !== 'SAVED' && form.appliedAt ? { appliedAt: fromIstInput(form.appliedAt) } : {}),
        notes: form.notes,
      });
      toast.success('Details saved');
      onSaved();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setSaving(false);
    }
  };
  const input = 'w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-text focus:outline-none focus:ring-2 focus:ring-brand';
  const label = 'mb-1 block text-xs font-medium text-muted';
  return (
    <form onSubmit={submit} className="mt-4 grid gap-3 border-t border-border pt-4 sm:grid-cols-3">
      {app.status !== 'SAVED' && <div><label className={label} htmlFor={`applied-${app._id}`}>Application date</label><input id={`applied-${app._id}`} type="date" name="appliedAt" value={form.appliedAt} onChange={set} className={input} /></div>}
      <div className="sm:col-span-3">
        <label className={label} htmlFor={`notes-${app._id}`}>Notes <span className="font-normal">({form.notes.length}/2000)</span></label>
        <textarea id={`notes-${app._id}`} name="notes" rows={3} maxLength={2000} value={form.notes} onChange={set} placeholder="Recruiter name, referral, preparation topics..." className={input} />
      </div>
      <div className="flex justify-end gap-2 sm:col-span-3">
        <Button type="button" variant="secondary" onClick={onCancel}>Cancel</Button>
        <Button type="submit" loading={saving}>Save details</Button>
      </div>
    </form>
  );
}

// One row of the Internship Management page.
export default function ApplicationCard({ app, onChanged }) {
  const [editing, setEditing] = useState(false);
  const [showHistory, setShowHistory] = useState(false);
  const l = app.listing;
  const availabilityNote = l && AVAILABILITY_NOTE[l.availability];

  return (
    <article className="rounded-2xl border border-border bg-surface p-5 shadow-card">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="flex items-center gap-1.5 text-sm text-muted"><Building2 className="h-4 w-4 shrink-0" /><span className="truncate">{l?.company || 'Listing no longer available'}</span></p>
          <h3 className="mt-1 text-base font-semibold text-text">
            {l ? <Link to={`/internships/${l._id}`} className="hover:text-brand hover:underline">{l.title}</Link> : 'Unknown role'}
          </h3>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <StatusBadge status={app.status} />
          {availabilityNote && <span title="The listing's own availability, separate from your application" className="inline-flex items-center gap-1 rounded-full bg-surface-2 px-2 py-1 text-xs font-medium text-warning"><AlertTriangle className="h-3 w-3" />{availabilityNote}</span>}
        </div>
      </div>

      <dl className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <Fact icon={MapPin} label="Location">{l ? (l.location || MISSING.location) : '—'}</Fact>
        <Fact icon={Wallet} label="Stipend">{l ? formatStipend(l) : '—'}</Fact>
        <Fact icon={CalendarCheck} label={app.status === 'SAVED' ? 'Saved on' : 'Applied on'}>{formatDate(app.status === 'SAVED' ? app.history?.[0]?.at : app.appliedAt) || '—'}</Fact>
        <Fact icon={Hourglass} label="Duration">{l ? formatDuration(l.durationMonths) : '—'}</Fact>
        <Fact icon={CalendarX} label="Application deadline">{l ? (formatDate(l.deadline) || MISSING.deadline) : '—'}</Fact>
        <Fact icon={ExternalLink} label="Application link">
          {l?.applyLink ? <a href={l.applyLink} target="_blank" rel="noopener noreferrer" className="text-brand hover:underline">Open company page</a> : 'No link'}
        </Fact>
      </dl>

      {Array.isArray(l?.skills) && l.skills.length > 0 && (
        <ul className="mt-3 flex flex-wrap gap-1.5" aria-label="Required skills">
          {l.skills.map((skill) => <li key={skill} className="rounded-full bg-surface-2 px-2 py-0.5 text-xs text-muted">{skill}</li>)}
        </ul>
      )}

      <EventScheduler app={app} onChanged={onChanged} />

      {app.notes && <p className="mt-4 flex items-start gap-2 whitespace-pre-line break-words rounded-lg bg-surface-2 p-3 text-sm text-text"><StickyNote className="mt-0.5 h-4 w-4 shrink-0 text-muted" />{app.notes}</p>}

      <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4">
        <div className="flex gap-2">
          <Button variant="secondary" onClick={() => setEditing((v) => !v)} aria-expanded={editing}><Pencil className="h-4 w-4" /> {editing ? 'Close' : 'Edit applied date & notes'}</Button>
          <Button variant="ghost" onClick={() => setShowHistory((v) => !v)} aria-expanded={showHistory}><History className="h-4 w-4" /> History ({app.history?.length || 0})</Button>
        </div>
        <StatusMenu internshipId={app.internship} direction="down" />
      </div>

      {editing && <EditForm app={app} onSaved={() => { setEditing(false); onChanged(); }} onCancel={() => setEditing(false)} />}

      {showHistory && (
        <ol className="mt-4 space-y-2 border-t border-border pt-4" aria-label="Status history">
          {[...(app.history || [])].reverse().map((h, i) => (
            <li key={i} className="flex flex-wrap items-center gap-2 text-sm text-text">
              <span className="w-44 text-xs text-muted">{dateTime(h.at)}</span>
              {h.from ? <>{STATUS_META[h.from]?.label} <span className="text-muted">→</span> <strong>{STATUS_META[h.to]?.label}</strong></> : <>Added as <strong>{STATUS_META[h.to]?.label}</strong></>}
            </li>
          ))}
        </ol>
      )}
    </article>
  );
}
