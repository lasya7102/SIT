import { useCallback, useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Bell, BellOff, AlertCircle } from 'lucide-react';
import { notificationApi } from '../api';
import Card from '../components/ui/Card';
import Button from '../components/ui/Button';
import EmptyState from '../components/ui/EmptyState';
import Skeleton from '../components/ui/Skeleton';
import Pagination from '../components/internships/Pagination';
import NotificationItem from '../components/notifications/NotificationItem';
import RemindersPanel from '../components/notifications/RemindersPanel';
import PreferencesPanel from '../components/notifications/PreferencesPanel';
import { useNotifications } from '../context/NotificationContext';
import { useToast } from '../context/ToastContext';

const TABS = [['notifications', 'Notifications'], ['reminders', 'Reminders'], ['preferences', 'Preferences']];

function NotificationList() {
  const { changed, version, unreadCount } = useNotifications();
  const toast = useToast();
  const navigate = useNavigate();
  const [unreadOnly, setUnreadOnly] = useState(false);
  const [page, setPage] = useState(1);
  const [data, setData] = useState(null);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setError('');
    try { setData(await notificationApi.list({ page, limit: 15, unread: unreadOnly ? 'true' : undefined })); } catch (e) { setError(e.message); }
  }, [page, unreadOnly]);
  useEffect(() => { load(); }, [load, version]);

  const attempt = async (fn) => { try { await fn(); changed(); } catch (e) { toast.error(e.message); } };
  const open = async (n) => { if (!n.readAt) await attempt(() => notificationApi.markRead(n._id)); if (n.link) navigate(n.link); };
  const deleteAll = () => { if (window.confirm('Delete all your notifications?')) attempt(() => notificationApi.removeAll()); };

  if (error) return <EmptyState compact icon={AlertCircle} title="Could not load notifications" description={error} action={<Button variant="secondary" onClick={load}>Try again</Button>} />;
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex gap-2" role="group" aria-label="Notification filter">
          {[[false, 'All'], [true, 'Unread']].map(([v, l]) => (
            <button key={l} type="button" aria-pressed={unreadOnly === v} onClick={() => { setUnreadOnly(v); setPage(1); }} className={`rounded-full border px-3 py-1.5 text-sm ${unreadOnly === v ? 'border-brand bg-brand-soft font-medium text-brand' : 'border-border bg-surface text-muted hover:text-text'}`}>
              {l}{v ? <span className="ml-1.5 text-xs opacity-80">{unreadCount}</span> : null}
            </button>
          ))}
        </div>
        <div className="flex gap-2">
          <Button variant="secondary" disabled={!unreadCount} onClick={() => attempt(() => notificationApi.markAllRead())}>Mark all as read</Button>
          <Button variant="ghost" disabled={!data?.total && !unreadCount} onClick={deleteAll}>Delete all</Button>
        </div>
      </div>
      {!data ? <Skeleton className="h-48" /> : data.items.length === 0 ? (
        <EmptyState compact icon={BellOff} title={unreadOnly ? 'No unread notifications' : 'No notifications yet'} description="We will tell you about new matching internships, status changes, reminders and upcoming interviews." />
      ) : (
        <>
          <ul className="space-y-2">{data.items.map((n) => <NotificationItem key={n._id} item={n} onOpen={open} onRead={(x) => attempt(() => notificationApi.markRead(x._id))} onDelete={(x) => attempt(() => notificationApi.remove(x._id))} />)}</ul>
          <Pagination page={data.page} totalPages={data.totalPages} onChange={setPage} />
        </>
      )}
    </div>
  );
}

export default function Notifications() {
  const [params, setParams] = useSearchParams();
  const tab = TABS.some(([k]) => k === params.get('tab')) ? params.get('tab') : 'notifications';
  return (
    <div className="space-y-5">
      <div>
        <h2 className="flex items-center gap-2 text-2xl font-bold text-text"><Bell className="h-6 w-6 text-brand" /> Notifications & Reminders</h2>
        <p className="mt-1 text-sm text-muted">Alerts from the app, your own reminders, and what you want to be told about.</p>
      </div>
      <div className="flex gap-2 border-b border-border" role="tablist">
        {TABS.map(([k, l]) => (
          <button key={k} role="tab" aria-selected={tab === k} onClick={() => setParams(k === 'notifications' ? {} : { tab: k })} className={`-mb-px border-b-2 px-4 py-2 text-sm font-medium ${tab === k ? 'border-brand text-brand' : 'border-transparent text-muted hover:text-text'}`}>{l}</button>
        ))}
      </div>
      <Card>{tab === 'notifications' ? <NotificationList /> : tab === 'reminders' ? <RemindersPanel /> : <PreferencesPanel />}</Card>
    </div>
  );
}
