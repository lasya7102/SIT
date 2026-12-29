import { useState } from 'react';
import { ClipboardList, FileText, Video, Pencil, Trash2, CalendarPlus } from 'lucide-react';
import Button from '../ui/Button';
import { applicationApi } from '../../api';
import { useToast } from '../../context/ToastContext';
import { fromIstInput, toIstInputValue } from '../../utils-datetime';
import { EVENTS, describeEvent, savedMessage, clearedMessage } from '../../utils-events';

const ICONS = { ASSESSMENT: ClipboardList, ASSIGNMENT: FileText, INTERVIEW: Video };

// One row = one event. Each event is saved or cleared on its own request, so changing the interview can never
// disturb the assessment or the assignment.
function EventRow({ app, event, onChanged }) {
  const toast = useToast();
  const value = app[event.field] ?? null;
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState('');
  const [busy, setBusy] = useState(false);
  const Icon = ICONS[event.type];
  const inputId = `${event.field}-${app._id}`;

  const save = async (next, message) => {
    setBusy(true);
    try {
      await applicationApi.update(app._id, { [event.field]: next });
      toast.success(message);
      setEditing(false);
      onChanged();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setBusy(false);
    }
  };

  const submit = (e) => {
    e.preventDefault();
    const iso = fromIstInput(draft);
    if (!iso) { toast.error('Please choose a valid date and time.'); return; }
    save(iso, savedMessage(event, Boolean(value)));
  };

  return (
    <li className="flex flex-wrap items-center justify-between gap-2 py-2">
      <div className="flex min-w-0 items-start gap-2">
        <Icon className="mt-0.5 h-4 w-4 shrink-0 text-muted" />
        <div>
          <p className="text-xs text-muted">{event.label}</p>
          {editing ? null : <p className={`text-sm ${value ? 'font-medium text-text' : 'text-muted'}`}>{describeEvent(value)}</p>}
        </div>
      </div>

      {editing ? (
        <form onSubmit={submit} className="flex flex-wrap items-center gap-2">
          <label className="sr-only" htmlFor={inputId}>{event.label} date and time (India time)</label>
          <input id={inputId} type="datetime-local" value={draft} onChange={(e) => setDraft(e.target.value)} required
            className="rounded-lg border border-border bg-surface px-3 py-1.5 text-sm text-text focus:outline-none focus:ring-2 focus:ring-brand" />
          <Button type="submit" loading={busy}>Save</Button>
          <Button type="button" variant="secondary" onClick={() => setEditing(false)}>Cancel</Button>
        </form>
      ) : (
        <div className="flex items-center gap-1">
          <Button variant="ghost" onClick={() => { setDraft(toIstInputValue(value)); setEditing(true); }} aria-label={`${value ? 'Edit' : 'Add'} ${event.label}`}>
            {value ? <Pencil className="h-4 w-4" /> : <CalendarPlus className="h-4 w-4" />} {value ? 'Edit' : 'Add'}
          </Button>
          {value && <Button variant="ghost" loading={busy} onClick={() => save(null, clearedMessage(event))} aria-label={`Clear ${event.label}`}><Trash2 className="h-4 w-4" /> Clear</Button>}
        </div>
      )}
    </li>
  );
}

// All three events of one application. Times are entered and shown in India time (IST).
export default function EventScheduler({ app, onChanged }) {
  return (
    <section aria-label="Scheduled events" className="mt-4 rounded-xl bg-surface-2 px-3 py-1">
      <ul className="divide-y divide-border">
        {EVENTS.map((event) => <EventRow key={event.field} app={app} event={event} onChanged={onChanged} />)}
      </ul>
      <p className="pb-2 text-xs text-muted">Times are in India time (IST). You get a notification the day before and on the day.</p>
    </section>
  );
}
