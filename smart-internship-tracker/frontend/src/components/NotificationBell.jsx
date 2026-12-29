import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Bell, BellOff } from 'lucide-react';
import EmptyState from './ui/EmptyState';
import NotificationItem from './notifications/NotificationItem';
import { notificationApi } from '../api';
import { useNotifications } from '../context/NotificationContext';
import { useToast } from '../context/ToastContext';

// Bell with the unread badge, the 8 most recent notifications, mark as read / mark all as read / delete / View all.
export default function NotificationBell() {
  const { unreadCount, changed, version } = useNotifications();
  const toast = useToast();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState(null);
  const ref = useRef(null);

  const load = useCallback(() => notificationApi.list({ limit: 8 }).then((d) => setItems(d.items)).catch(() => setItems([])), []);
  useEffect(() => { if (open) load(); }, [open, version, load]);

  useEffect(() => {
    const close = (e) => ref.current && !ref.current.contains(e.target) && setOpen(false);
    const esc = (e) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('mousedown', close);
    document.addEventListener('keydown', esc);
    return () => { document.removeEventListener('mousedown', close); document.removeEventListener('keydown', esc); };
  }, []);

  const attempt = async (fn) => { try { await fn(); changed(); } catch (e) { toast.error(e.message); } };
  const read = (n) => attempt(() => notificationApi.markRead(n._id));
  const open1 = async (n) => {
    if (!n.readAt) await attempt(() => notificationApi.markRead(n._id));
    setOpen(false);
    if (n.link) navigate(n.link);
  };

  return (
    <div className="relative" ref={ref}>
      <button onClick={() => setOpen((o) => !o)} aria-label={unreadCount ? `Notifications, ${unreadCount} unread` : 'Notifications'} aria-expanded={open} aria-haspopup="true"
        className="relative rounded-lg p-2 text-muted transition-colors hover:bg-surface-2 hover:text-text">
        <Bell className="h-5 w-5" />
        {unreadCount > 0 && <span className="absolute right-0.5 top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-danger px-1 text-[10px] font-bold text-white dark:text-slate-900" data-testid="unread-badge">{unreadCount > 99 ? '99+' : unreadCount}</span>}
      </button>
      {open && (
        <div className="absolute right-0 z-40 mt-2 w-96 max-w-[calc(100vw-2rem)] rounded-xl border border-border bg-surface shadow-lg">
          <div className="flex items-center justify-between border-b border-border px-4 py-3">
            <span className="text-sm font-semibold text-text">Notifications</span>
            <button type="button" disabled={!unreadCount} onClick={() => attempt(() => notificationApi.markAllRead())} className="text-xs font-medium text-brand hover:underline disabled:cursor-not-allowed disabled:text-muted disabled:no-underline">Mark all as read</button>
          </div>
          {items === null ? <div className="p-6 text-center text-sm text-muted">Loading…</div> : items.length === 0 ? (
            <EmptyState compact icon={BellOff} title="No notifications yet" description="Alerts about new matches, deadlines and interviews will show up here." />
          ) : (
            <ul className="max-h-96 divide-y divide-border overflow-y-auto">
              {items.map((n) => <NotificationItem key={n._id} item={n} compact onOpen={open1} onRead={read} onDelete={(x) => attempt(() => notificationApi.remove(x._id))} />)}
            </ul>
          )}
          <Link to="/notifications" onClick={() => setOpen(false)} className="block border-t border-border px-4 py-3 text-center text-sm font-medium text-brand hover:bg-surface-2">View all</Link>
        </div>
      )}
    </div>
  );
}
