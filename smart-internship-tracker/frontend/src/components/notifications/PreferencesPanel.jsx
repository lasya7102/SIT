import { useEffect, useState } from 'react';
import { notificationApi } from '../../api';
import Button from '../ui/Button';
import Skeleton from '../ui/Skeleton';
import { useToast } from '../../context/ToastContext';

// Turn each kind of notification on/off and choose how good a match must be before a new internship alerts you.
export default function PreferencesPanel() {
  const toast = useToast();
  const [prefs, setPrefs] = useState(null);
  const [threshold, setThreshold] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    notificationApi.preferences().then((p) => { setPrefs(p); setThreshold(String(p.matchThreshold)); }).catch((e) => setError(e.message));
  }, []);

  if (error) return <p className="text-sm text-danger" role="alert">{error}</p>;
  if (!prefs) return <Skeleton className="h-48" />;

  const flip = (type) => setPrefs((p) => ({ ...p, types: p.types.map((t) => (t.type === type ? { ...t, enabled: !t.enabled } : t)) }));
  const save = async () => {
    const n = Number(threshold);
    if (!Number.isInteger(n) || n < 25 || n > 100) return toast.error('Match threshold must be a whole number from 25 to 100');
    setSaving(true);
    try {
      const saved = await notificationApi.savePreferences({ enabled: Object.fromEntries(prefs.types.map((t) => [t.type, t.enabled])), matchThreshold: n });
      setPrefs(saved); setThreshold(String(saved.matchThreshold));
      toast.success('Preferences saved');
    } catch (e) { toast.error(e.message); } finally { setSaving(false); }
  };

  return (
    <div className="max-w-xl space-y-6">
      <fieldset>
        <legend className="mb-2 text-sm font-semibold text-text">Notify me about</legend>
        <ul className="divide-y divide-border rounded-xl border border-border">
          {prefs.types.map((t) => (
            <li key={t.type}>
              <label className="flex cursor-pointer items-center justify-between gap-3 px-4 py-3 text-sm text-text">
                {t.label}
                <input type="checkbox" role="switch" checked={t.enabled} onChange={() => flip(t.type)} className="h-4 w-4 accent-[var(--brand)]" />
              </label>
            </li>
          ))}
        </ul>
      </fieldset>
      <div>
        <label htmlFor="threshold" className="mb-1 block text-sm font-semibold text-text">Alert me for new internships that match at least</label>
        <div className="flex items-center gap-2">
          <input id="threshold" type="number" min={25} max={100} value={threshold} onChange={(e) => setThreshold(e.target.value)} className="w-24 rounded-lg border border-border bg-surface px-3 py-2 text-sm text-text focus:outline-none focus:ring-2 focus:ring-brand" />
          <span className="text-sm text-muted">% (default {prefs.defaultMatchThreshold}; "high match" starts at {prefs.highMatchThreshold}%)</span>
        </div>
        <p className="mt-1 text-xs text-muted">The match is the same percentage shown on the Recommended page. Each synchronization sends at most a few alerts, best matches first.</p>
      </div>
      <Button onClick={save} loading={saving}>Save preferences</Button>
    </div>
  );
}
