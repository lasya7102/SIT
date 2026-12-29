import { useState } from 'react';
import { CheckCircle2, Circle, Clock, FolderGit2, BookOpen, ListChecks, RefreshCw } from 'lucide-react';
import Button from '../ui/Button';
import { skillApi } from '../../api';
import { useToast } from '../../context/ToastContext';

function ProgressBar({ progress }) {
  return (
    <div>
      <div className="mb-1 flex justify-between text-xs text-muted"><span>{progress.completed} of {progress.total} skills completed</span><span>{progress.percent}%</span></div>
      <div role="progressbar" aria-label="Roadmap progress" aria-valuenow={progress.percent} aria-valuemin={0} aria-valuemax={100} className="h-2 overflow-hidden rounded-full bg-surface-2">
        <div className="h-full rounded-full bg-success transition-all" style={{ width: `${progress.percent}%` }} />
      </div>
    </div>
  );
}

// The saved roadmap: learning sequence with a "completed" toggle per skill. All text comes from Gemini and was
// validated by the server; it is rendered as plain text (React escapes it).
export default function RoadmapView({ roadmap, onChange, onRegenerate, regenerating }) {
  const toast = useToast();
  const [busy, setBusy] = useState(null);
  const done = new Set(roadmap.completedSkills);

  const toggle = async (skill) => {
    setBusy(skill);
    try {
      const data = await skillApi.setProgress(roadmap._id, skill, !done.has(skill));
      onChange(data.roadmap);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="max-w-2xl">
          {roadmap.summary && <p className="text-sm text-text">{roadmap.summary}</p>}
          <p className="mt-1 text-xs text-muted">About {roadmap.totalWeeks} weeks in total · written by AI from {roadmap.basedOn?.internshipCount} real listings · generated {new Date(roadmap.generatedAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}. Treat durations and resources as suggestions.</p>
        </div>
        <Button variant="secondary" onClick={onRegenerate} loading={regenerating}><RefreshCw className="h-4 w-4" /> Regenerate</Button>
      </div>

      <ProgressBar progress={roadmap.progress} />

      <ol className="space-y-4">
        {roadmap.items.map((item, index) => {
          const isDone = done.has(item.skill);
          return (
            <li key={item.skill} className={`rounded-xl border p-4 ${isDone ? 'border-success/40 bg-success-soft' : 'border-border bg-surface'}`}>
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="flex items-start gap-3">
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-brand-soft text-sm font-semibold text-brand">{index + 1}</span>
                  <div>
                    <h4 className="text-base font-semibold text-text">{item.skill}</h4>
                    <p className="mt-0.5 text-sm text-muted">{item.why}</p>
                  </div>
                </div>
                <div className="flex items-center gap-3">
                  <span className="inline-flex items-center gap-1 text-xs text-muted"><Clock className="h-3.5 w-3.5" />{item.weeks} {item.weeks === 1 ? 'week' : 'weeks'}</span>
                  <button type="button" onClick={() => toggle(item.skill)} disabled={busy === item.skill} aria-pressed={isDone} aria-label={`${isDone ? 'Mark not completed' : 'Mark completed'}: ${item.skill}`}
                    className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-sm transition-colors disabled:opacity-60 ${isDone ? 'border-success text-success' : 'border-border text-muted hover:text-text'}`}>
                    {isDone ? <CheckCircle2 className="h-4 w-4" /> : <Circle className="h-4 w-4" />} {isDone ? 'Completed' : 'Mark completed'}
                  </button>
                </div>
              </div>
              <div className="mt-4 grid gap-4 text-sm sm:grid-cols-2">
                <div><h5 className="mb-1 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-muted"><ListChecks className="h-3.5 w-3.5" />Topics</h5><ul className="list-disc space-y-0.5 pl-5 text-text">{item.topics.map((t) => <li key={t}>{t}</li>)}</ul></div>
                <div><h5 className="mb-1 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-muted"><ListChecks className="h-3.5 w-3.5" />Practice</h5><ul className="list-disc space-y-0.5 pl-5 text-text">{item.exercises.map((t) => <li key={t}>{t}</li>)}</ul></div>
                <div><h5 className="mb-1 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-muted"><FolderGit2 className="h-3.5 w-3.5" />Project idea</h5><p className="text-text">{item.project}</p></div>
                {item.resources?.length > 0 && (
                  <div><h5 className="mb-1 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-muted"><BookOpen className="h-3.5 w-3.5" />Resources to look for</h5>
                    <ul className="space-y-0.5 text-text">{item.resources.map((r) => <li key={r.title}>{r.title}{r.type ? <span className="ml-1.5 rounded bg-surface-2 px-1.5 py-0.5 text-xs text-muted">{r.type}</span> : null}</li>)}</ul></div>
                )}
              </div>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
