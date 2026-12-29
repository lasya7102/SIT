import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { notificationApi } from '../api';
import { useAuth } from './AuthContext';

// Holds the unread count shown on the bell. It is checked again every minute while the tab is visible, and
// immediately after the student reads or deletes something. `version` tells open lists to reload.
const NotificationContext = createContext(null);
const POLL_MS = 60000;

export function NotificationProvider({ children }) {
  const { user } = useAuth();
  const [unreadCount, setUnreadCount] = useState(0);
  const [version, setVersion] = useState(0);

  const refreshCount = useCallback(async () => {
    try { setUnreadCount((await notificationApi.unreadCount()).unreadCount); } catch { /* the bell just keeps the last number */ }
  }, []);

  useEffect(() => {
    if (!user?._id) { setUnreadCount(0); return undefined; }
    refreshCount();
    const timer = setInterval(() => { if (document.visibilityState === 'visible') refreshCount(); }, POLL_MS);
    return () => clearInterval(timer);
  }, [user?._id, refreshCount]);

  const changed = useCallback(() => { setVersion((v) => v + 1); refreshCount(); }, [refreshCount]);

  return <NotificationContext.Provider value={{ unreadCount, version, refreshCount, changed }}>{children}</NotificationContext.Provider>;
}

export const useNotifications = () => useContext(NotificationContext);
