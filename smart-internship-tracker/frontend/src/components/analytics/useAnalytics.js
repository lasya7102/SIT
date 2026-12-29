import { useEffect, useState } from 'react';
import { analyticsApi } from '../../api';
import { useApplications } from '../../context/ApplicationsContext';
import { useResume } from '../../context/ResumeContext';

// Shared by the page and the dashboard strip: loads once and reloads when applications or the resume change.
export function useAnalytics() {
  const { version } = useApplications();
  const { active } = useResume();
  const skillsKey = active ? `${active._id}:${active.skills.join('|')}` : 'none';
  const [state, setState] = useState({ data: null, error: '', loading: true });
  useEffect(() => {
    let alive = true;
    analyticsApi.get()
      .then((data) => alive && setState({ data, error: '', loading: false }))
      .catch((e) => alive && setState({ data: null, error: e.message, loading: false }));
    return () => { alive = false; };
  }, [version, skillsKey]);
  return state;
}
