import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { resumeApi } from '../api';
import { useAuth } from './AuthContext';
import { useNotifications } from './NotificationContext';

// One place that holds the student's resumes, so the Dashboard and Profile always show the same data.
const ResumeContext = createContext(null);

export function ResumeProvider({ children }) {
  const { user } = useAuth();
  const { refreshCount } = useNotifications();
  const [state, setState] = useState({ active: null, history: [], loading: true, error: '' });

  const refresh = useCallback(async () => {
    try {
      const data = await resumeApi.list();
      setState({ active: data.active, history: data.history, loading: false, error: '' });
    } catch (err) {
      setState((s) => ({ ...s, loading: false, error: err.message }));
    }
  }, []);

  // load when a user logs in; clear everything when they log out (never show the previous student's data)
  useEffect(() => {
    if (user?._id) {
      setState((s) => ({ ...s, loading: true }));
      refresh();
    } else {
      setState({ active: null, history: [], loading: false, error: '' });
    }
  }, [user?._id, refresh]);

  // Each action calls the API, then reloads, so the UI is always what the server says.
  const upload = async (file, onProgress) => {
    const result = await resumeApi.upload(file, onProgress);
    await refresh();
    refreshCount(); // "resume analysis completed" notification
    return result; // { resume, warning }
  };
  const saveSkills = async (skills) => { await resumeApi.saveSkills(skills); await refresh(); };
  const resetSkills = async () => { await resumeApi.resetSkills(); await refresh(); };
  const activate = async (id) => { await resumeApi.activate(id); await refresh(); };
  const remove = async (id) => { await resumeApi.remove(id); await refresh(); };

  return <ResumeContext.Provider value={{ ...state, refresh, upload, saveSkills, resetSkills, activate, remove }}>{children}</ResumeContext.Provider>;
}

export const useResume = () => useContext(ResumeContext);
