import { useEffect, useRef, useState } from 'react';
import { Bookmark, BookmarkCheck, ChevronDown, Check, Trash2 } from 'lucide-react';
import { useApplications } from '../../context/ApplicationsContext';
import { STATUS_ACTIONS } from '../../utils-status';
import StatusBadge from './StatusBadge';

// Save button + direct status menu for one internship. Used on every card and on the detail page.
// Saving is separate from applying: the bookmark only saves; the menu moves it to any application stage.
export default function StatusMenu({ internshipId, align = 'right', direction = 'up' }) {
  const { map, busyId, save, setStatus, remove } = useApplications();
  const [open, setOpen] = useState(false);
  const box = useRef(null);
  const current = map[internshipId]; // undefined = not tracked yet
  const busy = busyId === internshipId;
  const isSaved = current?.status === 'SAVED';
  const isApplication = current && !isSaved;

  // close on outside click and Escape
  useEffect(() => {
    if (!open) return undefined;
    const onClick = (e) => { if (box.current && !box.current.contains(e.target)) setOpen(false); };
    const onKey = (e) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('mousedown', onClick);
    document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('mousedown', onClick); document.removeEventListener('keydown', onKey); };
  }, [open]);

  const choose = async (status) => { setOpen(false); await setStatus(internshipId, status); };
  const toggleSave = async () => {
    if (isSaved) await remove(current.id, internshipId);
    else if (!current) await save(internshipId);
  };
  const removeFromTracker = async () => {
    setOpen(false);
    if (window.confirm('Remove this internship from your tracker? Its status history, dates and notes will be deleted.')) await remove(current.id, internshipId);
  };

  return (
    <div ref={box} className="relative flex items-center gap-1.5">
      {/* bookmark: hidden once it is a real application (it is no longer "just saved") */}
      {!isApplication && (
        <button
          type="button" onClick={toggleSave} disabled={busy}
          aria-label={isSaved ? 'Remove from saved' : 'Save internship'} title={isSaved ? 'Saved. Click to remove' : 'Save internship'}
          className={`rounded-lg border border-border p-1.5 transition-colors hover:bg-surface-2 disabled:opacity-60 ${isSaved ? 'text-brand' : 'text-muted'}`}
        >
          {isSaved ? <BookmarkCheck className="h-4 w-4" /> : <Bookmark className="h-4 w-4" />}
        </button>
      )}
      <button
        type="button" onClick={() => setOpen((o) => !o)} disabled={busy}
        aria-haspopup="menu" aria-expanded={open} aria-label="Application status"
        className="inline-flex items-center gap-1 rounded-lg border border-border px-2 py-1 text-sm text-text transition-colors hover:bg-surface-2 disabled:opacity-60"
      >
        {isApplication ? <StatusBadge status={current.status} /> : <span>Status</span>}
        <ChevronDown className="h-3.5 w-3.5 text-muted" />
      </button>

      {open && (
        <div role="menu" className={`absolute z-20 w-56 ${direction === 'up' ? 'bottom-full mb-2' : 'top-full mt-2'} rounded-xl border border-border bg-surface p-1 shadow-lg ${align === 'right' ? 'right-0' : 'left-0'}`}>
          {!current && (
            <button role="menuitem" type="button" onClick={() => { setOpen(false); save(internshipId); }} className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm text-text hover:bg-surface-2">
              <Bookmark className="h-4 w-4 text-muted" /> Save internship
            </button>
          )}
          {STATUS_ACTIONS.map(({ status, label }) => (
            <button key={status} role="menuitem" type="button" onClick={() => choose(status)} className="flex w-full items-center justify-between gap-2 rounded-lg px-3 py-2 text-left text-sm text-text hover:bg-surface-2">
              {label}
              {current?.status === status && <Check className="h-4 w-4 text-brand" aria-label="current status" />}
            </button>
          ))}
          {current && (
            <button role="menuitem" type="button" onClick={isSaved ? () => { setOpen(false); toggleSave(); } : removeFromTracker} className="mt-1 flex w-full items-center gap-2 rounded-lg border-t border-border px-3 py-2 text-left text-sm text-danger hover:bg-surface-2">
              <Trash2 className="h-4 w-4" /> {isSaved ? 'Remove from saved' : 'Remove from tracker'}
            </button>
          )}
        </div>
      )}
    </div>
  );
}
