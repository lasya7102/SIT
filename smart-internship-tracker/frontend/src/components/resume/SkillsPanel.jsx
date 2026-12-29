import { useState } from 'react';
import { Code2, Pencil, X, Plus, RotateCcw } from 'lucide-react';
import Button from '../ui/Button';
import EmptyState from '../ui/EmptyState';
import Skeleton from '../ui/Skeleton';
import { useResume } from '../../context/ResumeContext';
import { useToast } from '../../context/ToastContext';

const CATEGORIES = ['Programming Languages', 'Frontend', 'Backend', 'Databases', 'Tools'];

// Which category a skill belongs to: the server sends the grouping for the saved list;
// while editing we place newly typed skills in "Tools" (the server regroups them on save).
function groupDraft(draft, groups) {
  const where = {};
  CATEGORIES.forEach((c) => (groups?.[c] || []).forEach((s) => { where[s] = c; }));
  const out = Object.fromEntries(CATEGORIES.map((c) => [c, []]));
  draft.forEach((s) => out[where[s] || 'Tools'].push(s));
  return out;
}

export default function SkillsPanel() {
  const { active, loading, saveSkills, resetSkills } = useResume();
  const toast = useToast();
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState([]);
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);

  if (loading) return <div className="space-y-3"><Skeleton className="h-4 w-32" /><Skeleton className="h-8 w-full" /><Skeleton className="h-8 w-2/3" /></div>;
  if (!active) return <EmptyState compact icon={Code2} title="No skills yet" description="Upload a PDF resume and the skills we find in it will be grouped here. You can edit them afterwards." />;

  const startEdit = () => { setDraft(active.skills); setInput(''); setEditing(true); };

  // typed text may contain several skills separated by commas
  const addFromInput = () => {
    const names = input.split(',').map((s) => s.trim()).filter(Boolean);
    if (!names.length) return;
    setDraft((d) => {
      const lower = new Set(d.map((s) => s.toLowerCase()));
      return [...d, ...names.filter((n) => !lower.has(n.toLowerCase()) && lower.add(n.toLowerCase()))];
    });
    setInput('');
  };

  const run = async (fn, okMessage) => {
    setBusy(true);
    try { await fn(); toast.success(okMessage); setEditing(false); } catch (err) { toast.error(err.message); } finally { setBusy(false); }
  };

  const groups = editing ? groupDraft(draft, active.skillGroups) : active.skillGroups;
  const hasAny = CATEGORIES.some((c) => groups[c]?.length);

  return (
    <div className="space-y-4">
      {!editing && !hasAny && <p className="text-sm text-muted">No known technical skills were detected in this resume. Add yours with “Edit skills”.</p>}

      {CATEGORIES.map((cat) => (
        (groups[cat]?.length > 0 || false) && (
          <div key={cat}>
            <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted">{cat}</h3>
            <div className="flex flex-wrap gap-1.5">
              {groups[cat].map((skill) => (
                <span key={skill} className="inline-flex items-center gap-1 rounded-md bg-brand-soft px-2 py-1 text-xs font-medium text-brand">
                  {skill}
                  {editing && <button type="button" onClick={() => setDraft((d) => d.filter((s) => s !== skill))} aria-label={`Remove ${skill}`} className="rounded hover:bg-surface"><X className="h-3 w-3" /></button>}
                </span>
              ))}
            </div>
          </div>
        )
      ))}

      {editing ? (
        <div className="space-y-3 border-t border-border pt-4">
          <div className="flex gap-2">
            <input
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); addFromInput(); } }}
              maxLength={200}
              aria-label="Add a skill"
              placeholder="Add skills, e.g. Docker, TypeScript"
              className="min-w-0 flex-1 rounded-lg border border-border bg-surface px-3 py-2 text-sm text-text placeholder:text-muted focus:outline-none focus:ring-2 focus:ring-brand"
            />
            <Button type="button" variant="secondary" onClick={addFromInput}><Plus className="h-4 w-4" /> Add</Button>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <Button type="button" variant="ghost" disabled={busy || !active.manuallyEdited} onClick={() => run(resetSkills, 'Skills reset to what was found in your resume')} title={active.manuallyEdited ? '' : 'Your list already matches the resume'}>
              <RotateCcw className="h-4 w-4" /> Reset to extracted
            </Button>
            <div className="flex gap-2">
              <Button type="button" variant="ghost" onClick={() => setEditing(false)} disabled={busy}>Cancel</Button>
              <Button type="button" loading={busy} onClick={() => run(() => saveSkills(draft), 'Skills saved')}>Save skills</Button>
            </div>
          </div>
        </div>
      ) : (
        <Button variant="secondary" onClick={startEdit}><Pencil className="h-4 w-4" /> Edit skills</Button>
      )}
    </div>
  );
}
