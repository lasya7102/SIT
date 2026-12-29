import { useEffect, useRef, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import Button from '../ui/Button';
import { adminApi } from '../../api';
import { useToast } from '../../context/ToastContext';
import { useAuth } from '../../context/AuthContext';
import { timeAgo } from '../../utils-format';

// Shows "last synced" to everyone and a "Sync now" button to admins only.
export default function SyncPanel({ lastSync, lastSyncFailed = false, onSynced }) {
  const { user } = useAuth();
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const timer = useRef(null);
  useEffect(() => () => clearInterval(timer.current), []);

  const startSync = async () => {
    setBusy(true);
    try {
      await adminApi.triggerSync();
      toast.info('Synchronization started. This can take a little while.');
      // poll until the server says the run has finished
      timer.current = setInterval(async () => {
        try {
          const status = await adminApi.syncStatus();
          if (!status.running) {
            clearInterval(timer.current);
            setBusy(false);
            const latest = status.runs[0];
            if (latest?.status === 'FAILED') toast.error(`Sync failed: ${latest.errorMessages?.[0] || 'unknown error'}`);
            else toast.success(`Sync finished: ${latest.inserted} new, ${latest.updated} updated`);
            onSynced();
          }
        } catch (err) {
          clearInterval(timer.current);
          setBusy(false);
          toast.error(err.message);
        }
      }, 3000);
    } catch (err) {
      setBusy(false);
      toast.error(err.message);
    }
  };

  return (
    <>
    {lastSyncFailed && <p role="status" className="rounded-lg border border-border bg-surface-2 px-3 py-2 text-sm text-text">Showing previously fetched internships. New listings could not be loaded.</p>}
    <div className="flex flex-wrap items-center justify-between gap-3 text-sm text-muted">
      <span>{lastSync ? `Listings last synced ${timeAgo(lastSync.startedAt)?.toLowerCase()}` : 'Listings have not been synced yet'}</span>
      {user?.role === 'admin' && (
        <Button variant="secondary" onClick={startSync} loading={busy}>
          {!busy && <RefreshCw className="h-4 w-4" />} Sync now
        </Button>
      )}
    </div>
    </>
  );
}
