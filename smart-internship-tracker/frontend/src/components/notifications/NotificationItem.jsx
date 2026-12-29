import { Sparkles, Star, CalendarClock, ClipboardList, FileText, Video, RefreshCw, FileCheck2, Route, AlarmClock, X, Check } from 'lucide-react';
import { timeAgoShort } from '../../utils-format';
import { formatIstDateTime } from '../../utils-datetime';
import { EVENT_LABEL } from '../../utils-events';

// Event notifications carry meta (event type, company, role, scheduled time). Anything missing is simply left out.
export function eventDetail(meta) {
  if (!meta || typeof meta !== 'object') return null;
  const parts = [EVENT_LABEL[meta.eventType], formatIstDateTime(meta.eventAt), [meta.role, meta.company].filter(Boolean).join(' at ')].filter(Boolean);
  return parts.length ? parts.join(' · ') : null;
}

const ICONS = {
  NEW_MATCH: Sparkles, HIGH_MATCH: Star, DEADLINE: CalendarClock, OA_REMINDER: ClipboardList, ASSIGNMENT_REMINDER: FileText, INTERVIEW_REMINDER: Video,
  STATUS_UPDATE: RefreshCw, RESUME_ANALYZED: FileCheck2, ROADMAP_UPDATE: Route, REMINDER: AlarmClock,
};

// One notification row (used in the bell dropdown and on the full page). Unread ones are highlighted.
export default function NotificationItem({ item, onOpen, onRead, onDelete, compact = false }) {
  const Icon = ICONS[item.type] || Sparkles;
  const unread = !item.readAt;
  return (
    <li className={`group flex items-start gap-3 ${compact ? 'px-4 py-3' : 'rounded-xl border border-border px-4 py-3'} ${unread ? 'bg-brand-soft/40' : ''}`}>
      <span className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full ${unread ? 'bg-brand-soft text-brand' : 'bg-surface-2 text-muted'}`}><Icon className="h-4 w-4" /></span>
      <button type="button" onClick={() => onOpen(item)} className="min-w-0 flex-1 text-left">
        <span className={`block text-sm ${unread ? 'font-semibold text-text' : 'text-text'}`}>{item.title}</span>
        {item.message && <span className="mt-0.5 block text-xs text-muted">{item.message}</span>}
        {eventDetail(item.meta) && <span className="mt-0.5 block text-xs font-medium text-text">{eventDetail(item.meta)}</span>}
        <span className="mt-1 block text-xs text-muted">{timeAgoShort(item.createdAt)}</span>
      </button>
      <div className="flex shrink-0 items-center gap-1">
        {unread && <button type="button" onClick={() => onRead(item)} aria-label={`Mark as read: ${item.title}`} title="Mark as read" className="rounded p-1 text-muted hover:bg-surface-2 hover:text-text"><Check className="h-4 w-4" /></button>}
        <button type="button" onClick={() => onDelete(item)} aria-label={`Delete notification: ${item.title}`} title="Delete" className="rounded p-1 text-muted hover:bg-surface-2 hover:text-danger"><X className="h-4 w-4" /></button>
      </div>
    </li>
  );
}
