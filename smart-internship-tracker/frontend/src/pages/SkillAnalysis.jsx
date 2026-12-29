import { useCallback, useEffect, useState } from 'react';
import { useSearchParams, Link } from 'react-router-dom';
import { BarChart3, Target, Route, AlertCircle, FileText, Sparkles, Info } from 'lucide-react';
import { skillApi } from '../api';
import Card from '../components/ui/Card';
import EmptyState from '../components/ui/EmptyState';
import Skeleton from '../components/ui/Skeleton';
import Button from '../components/ui/Button';
import SkillsPanel from '../components/resume/SkillsPanel';
import DemandChart from '../components/skills/DemandChart';
import RoadmapView from '../components/skills/RoadmapView';
import { useResume } from '../context/ResumeContext';
import { useToast } from '../context/ToastContext';
import { useNotifications } from '../context/NotificationContext';

function Chips({ items, tone, title }) {
  const style = tone === 'have' ? 'bg-success-soft text-success' : 'bg-danger-soft text-danger';
  return items.map((s) => <span key={s.skill} title={title?.(s)} className={`rounded-md px-2 py-0.5 text-xs font-medium ${style}`}>{s.skill}<span className="ml-1 opacity-70">{s.count}</span></span>);
}

// Everything on this page is computed from real listings in the database. Only the roadmap text comes from Gemini.
export default function SkillAnalysis() {
  const toast = useToast();
  const { refreshCount } = useNotifications();
  const { active } = useResume();
  const [params, setParams] = useSearchParams();
  const role = params.get('role') || 'ANY';
  const [meta, setMeta] = useState(null);
  const [demand, setDemand] = useState(null);
  const [gap, setGap] = useState(null);
  const [roadmap, setRoadmap] = useState(undefined); // undefined = loading, null = none yet
  const [error, setError] = useState('');
  const [generating, setGenerating] = useState(false);
  const [genError, setGenError] = useState('');
  const skillsKey = active ? `${active._id}:${active.skills.join('|')}` : 'none'; // reload after skills are edited

  useEffect(() => { skillApi.meta().then(setMeta).catch(() => {}); }, []);

  const load = useCallback(async () => {
    setError(''); setDemand(null); setGap(null); setRoadmap(undefined); setGenError('');
    try {
      const [d, g, r] = await Promise.all([skillApi.demand(role), skillApi.gap(role), skillApi.roadmap(role)]);
      setDemand(d); setGap(g); setRoadmap(r.roadmap);
    } catch (err) {
      setError(err.message);
    }
  }, [role]);
  useEffect(() => { load(); }, [load, skillsKey]);

  const generate = async () => {
    setGenerating(true); setGenError('');
    try {
      const data = await skillApi.generateRoadmap(role);
      setRoadmap(data.roadmap);
      toast.success('Roadmap ready');
      refreshCount();
    } catch (err) {
      setGenError(err.message);
    } finally {
      setGenerating(false);
    }
  };

  const noInternships = demand && demand.totalInternships === 0;
  const roleLabel = meta?.roles.find((r) => r.key === role)?.label || 'All internships';
  const canGenerate = gap?.hasResume && gap.missing.length > 0 && meta?.aiConfigured;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-text">Skill Analysis & Roadmap</h2>
          <p className="mt-1 text-sm text-muted">What internships really ask for, how your skills compare, and a plan to close the gap.</p>
        </div>
        <label className="text-sm font-medium text-text">Target role
          <select value={role} onChange={(e) => setParams(e.target.value === 'ANY' ? {} : { role: e.target.value })} className="ml-2 rounded-lg border border-border bg-surface px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand">
            {(meta?.roles || [{ key: 'ANY', label: 'All internships' }]).map((r) => <option key={r.key} value={r.key}>{r.label}</option>)}
          </select>
        </label>
      </div>

      {error && <Card><EmptyState icon={AlertCircle} title="Could not load the analysis" description={error} action={<Button variant="secondary" onClick={load}>Try again</Button>} /></Card>}

      <Card title="Your current skills" subtitle="From your active resume. Edit them here and everything below updates">
        <SkillsPanel />
      </Card>

      <Card title="Market demand" subtitle={`Skills required by active ${role === 'ANY' ? '' : roleLabel + ' '}internships in the database`}>
        {!demand && !error ? <Skeleton className="h-56" /> : demand && (noInternships ? (
          <EmptyState compact icon={BarChart3} title={role === 'ANY' ? 'No active internships yet' : `No active ${roleLabel} internships`} description={role === 'ANY' ? 'Once internships are synchronized, the skills they ask for are counted here.' : 'Try another role, or wait for the next synchronization.'} />
        ) : demand.skills.length === 0 ? (
          <EmptyState compact icon={BarChart3} title="No skills detected in these listings" description={`${demand.totalInternships} listings found, but none list skills we could recognise.`} />
        ) : (
          <>
            <p className="mb-3 text-sm text-muted">Based on <strong className="text-text">{demand.withSkills}</strong> of {demand.totalInternships} listings that mention skills.</p>
            {demand.lowSample && <p className="mb-3 flex items-start gap-2 rounded-lg bg-surface-2 p-3 text-sm text-warning"><Info className="mt-0.5 h-4 w-4 shrink-0" />Only {demand.withSkills} listings here mention skills, so these numbers are a small sample.</p>}
            <DemandChart skills={demand.skills} />
          </>
        ))}
      </Card>

      <Card title="Skill gap" subtitle={`Your skills against the most demanded skills for: ${roleLabel}`}>
        {!gap && !error ? <Skeleton className="h-40" /> : gap && (!gap.hasResume ? (
          <EmptyState compact icon={FileText} title="Upload your resume to see your gap" description="We compare your resume skills with what internships ask for." action={<Link to="/profile" className="text-sm font-medium text-brand hover:underline">Go to profile</Link>} />
        ) : gap.considered.length === 0 ? (
          <EmptyState compact icon={Target} title="Nothing to compare yet" description="There are no listed skills for this role in the database yet." />
        ) : (
          <div className="space-y-5">
            <div className="flex flex-wrap items-center gap-6">
              <div>
                <p className="text-xs text-muted">Skill coverage</p>
                <p className="text-3xl font-bold text-text">{gap.coverage}%</p>
                <p className="text-xs text-muted">{gap.existing.length} of {gap.considered.length} top skills</p>
              </div>
              {gap.priority.length > 0 && (
                <div>
                  <p className="text-xs text-muted">Priority skills to learn first</p>
                  <div className="mt-1 flex flex-wrap gap-1.5">{gap.priority.map((s) => <span key={s} className="rounded-md bg-brand-soft px-2 py-0.5 text-xs font-semibold text-brand">{s}</span>)}</div>
                </div>
              )}
            </div>
            <div className="grid gap-5 md:grid-cols-2">
              <div><h4 className="mb-2 text-sm font-semibold text-text">You have ({gap.existing.length})</h4><div className="flex flex-wrap gap-1.5">{gap.existing.length ? <Chips items={gap.existing} tone="have" title={(s) => (s.via ? `Counts because you have ${s.via}` : undefined)} /> : <span className="text-sm text-muted">None of the top skills yet</span>}</div></div>
              <div><h4 className="mb-2 text-sm font-semibold text-text">Missing ({gap.missing.length})</h4><div className="flex flex-wrap gap-1.5">{gap.missing.length ? <Chips items={gap.missing} tone="missing" /> : <span className="text-sm text-muted">Nothing missing. Nice!</span>}</div></div>
            </div>
            <p className="text-xs text-muted">The small number on each skill is how many active listings ask for it. Coverage compares the {gap.considered.length} most demanded skills.</p>
          </div>
        ))}
      </Card>

      <Card title="Learning roadmap" subtitle="A step-by-step plan for your missing skills, written by Gemini">
        {roadmap === undefined && !error ? <Skeleton className="h-40" /> : roadmap ? (
          <RoadmapView roadmap={roadmap} onChange={setRoadmap} onRegenerate={generate} regenerating={generating} />
        ) : (
          <div>
            <EmptyState compact icon={Route} title="No roadmap for this role yet"
              description={!gap?.hasResume ? 'Upload your resume first.' : gap.missing.length === 0 ? 'You already cover the skills this role asks for most.' : !meta?.aiConfigured ? 'AI roadmap generation is not available right now. Please try again later.' : `We will plan the ${Math.min(6, gap.missing.length)} most demanded skills you are missing.`}
              action={<Button onClick={generate} loading={generating} disabled={!canGenerate}><Sparkles className="h-4 w-4" /> Generate roadmap</Button>} />
          </div>
        )}
        {generating && <p className="mt-3 text-center text-sm text-muted" role="status">Building your roadmap… this can take up to half a minute.</p>}
        {genError && <p className="mt-3 flex items-start justify-center gap-2 text-sm text-danger" role="alert"><AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />{genError}</p>}
      </Card>
    </div>
  );
}
