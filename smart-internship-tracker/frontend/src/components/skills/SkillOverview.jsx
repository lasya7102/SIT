import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { TrendingUp, AlertCircle, FileText } from 'lucide-react';
import { skillApi } from '../../api';
import EmptyState from '../ui/EmptyState';
import Skeleton from '../ui/Skeleton';
import { useResume } from '../../context/ResumeContext';

// Dashboard: coverage, most demanded missing skills, suggested skills and roadmap progress (all from real data).
export default function SkillOverview() {
  const { active, loading: resumeLoading } = useResume();
  const [state, setState] = useState({ data: null, error: '', loading: true });
  const skillsKey = active ? `${active._id}:${active.skills.join('|')}` : 'none';

  useEffect(() => {
    if (resumeLoading) return;
    let alive = true;
    skillApi.overview()
      .then((data) => alive && setState({ data, error: '', loading: false }))
      .catch((e) => alive && setState({ data: null, error: e.message, loading: false }));
    return () => { alive = false; };
  }, [resumeLoading, skillsKey]);

  const { data, error, loading } = state;
  if (loading || resumeLoading) return <Skeleton className="h-28" />;
  if (error) return <EmptyState compact icon={AlertCircle} title="Could not load skill overview" description={error} />;
  if (!data.hasResume) return <EmptyState compact icon={FileText} title="Upload your resume to see your skill coverage" description="Coverage and suggested skills are based on your resume and the internships in the database." />;
  if (data.internshipCount === 0 || data.coverage === null) return <EmptyState compact icon={TrendingUp} title="No analysis yet" description="Once internships with listed skills are synchronized, your coverage and suggested skills show up here." />;

  return (
    <div className="grid gap-6 md:grid-cols-3">
      <div>
        <p className="text-xs text-muted">Skill coverage · {data.role.label}</p>
        <p className="text-3xl font-bold text-text">{data.coverage}%</p>
        <p className="text-xs text-muted">of the most demanded skills</p>
      </div>
      <div>
        <p className="mb-1.5 text-xs text-muted">Most demanded skills you are missing</p>
        {data.topMissing.length ? <ul className="space-y-1 text-sm">{data.topMissing.map((m) => <li key={m.skill} className="flex justify-between gap-3 text-text"><span>{m.skill}</span><span className="text-muted">{m.count} listings</span></li>)}</ul> : <p className="text-sm text-muted">Nothing missing</p>}
      </div>
      <div>
        <p className="mb-1.5 text-xs text-muted">Roadmap progress</p>
        {data.roadmap ? (
          <>
            <div role="progressbar" aria-label="Roadmap progress" aria-valuenow={data.roadmap.percent} aria-valuemin={0} aria-valuemax={100} className="h-2 overflow-hidden rounded-full bg-surface-2"><div className="h-full rounded-full bg-success" style={{ width: `${data.roadmap.percent}%` }} /></div>
            <p className="mt-1 text-sm text-text">{data.roadmap.completed} of {data.roadmap.total} skills done</p>
          </>
        ) : <p className="text-sm text-muted">No roadmap yet.</p>}
        <Link to={data.roadmap ? `/skills?role=${data.role.key === 'ANY' ? '' : data.role.key}` : '/skills'} className="mt-2 inline-block text-sm font-medium text-brand hover:underline">{data.roadmap ? 'Open roadmap' : 'Analyse my skills'}</Link>
      </div>
    </div>
  );
}
