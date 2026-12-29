import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { applicationApi } from '../api';
import { useAuth } from './AuthContext';
import { useToast } from './ToastContext';
import { STATUS_META } from '../utils-status';
import { useNotifications } from './NotificationContext';

// Holds { internshipId -> { id, status } } for the logged-in student, so every card can show the right
// Save / status button without one request per card. `version` goes up after every change so pages that
// show lists or counts (Management, Dashboard) know to reload.
const ApplicationsContext = createContext(null);

export function ApplicationsProvider({ children }) {
  const { user } = useAuth();
  const toast = useToast();
  const { refreshCount } = useNotifications(); // a status change creates a notification on the server
  const [map, setMap] = useState({});
  const [version, setVersion] = useState(0);
  const [busyId, setBusyId] = useState(null); // internship currently being changed (disables its buttons)

  useEffect(() => {
    if (!user?._id) { setMap({}); return; } // never keep the previous student's data
    applicationApi.statuses().then((d) => setMap(d.statuses)).catch(() => {});
  }, [user?._id]);

  const changed = () => { setVersion((v) => v + 1); refreshCount(); };

  // runs one change, reports failures as a toast, and returns true on success
  const run = async (internshipId, action, successMessage) => {
    setBusyId(internshipId);
    try {
      const result = await action();
      if (result?.application) setMap((m) => ({ ...m, [internshipId]: { id: result.application._id, status: result.application.status } }));
      changed();
      if (successMessage) toast.success(successMessage(result));
      return true;
    } catch (err) {
      toast.error(err.message || 'Something went wrong');
      return false;
    } finally {
      setBusyId(null);
    }
  };

  const save = (internshipId) => run(internshipId, () => applicationApi.save(internshipId), (r) => (r.created ? 'Saved to your tracker' : 'Already in your tracker'));
  const setStatus = (internshipId, status) => run(internshipId, () => applicationApi.setStatus(internshipId, status), () => `Marked as ${STATUS_META[status].label}`);
  const remove = (applicationId, internshipId) => run(internshipId, async () => {
    await applicationApi.remove(applicationId);
    setMap((m) => { const next = { ...m }; delete next[internshipId]; return next; });
  }, () => 'Removed from your tracker');

  return <ApplicationsContext.Provider value={{ map, version, busyId, save, setStatus, remove }}>{children}</ApplicationsContext.Provider>;
}

export const useApplications = () => useContext(ApplicationsContext);
