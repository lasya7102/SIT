import { Check } from 'lucide-react';

function Group({ title, skills, tone, icon, via, max }) {
  if (!skills.length) return null;
  const shown = max ? skills.slice(0, max) : skills;
  return (
    <div>
      <p className="mb-1 text-[11px] font-semibold uppercase tracking-wide text-muted">{title} ({skills.length})</p>
      <div className="flex flex-wrap gap-1.5">
        {shown.map((s) => (
          <span key={s} title={via?.[s] ? `Counts because you have ${via[s]}` : undefined} className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-xs font-medium ${tone}`}>
            {icon && <Check className="h-3 w-3" aria-hidden="true" />}{s}
          </span>
        ))}
        {max && skills.length > max && <span className="rounded-md bg-surface-2 px-2 py-0.5 text-xs text-muted">+{skills.length - max}</span>}
      </div>
    </div>
  );
}

// Matched skills (with a tick) and missing skills (dashed outline), each with a text heading.
export default function MatchSkills({ match, max }) {
  if (!match?.hasRequirements) return <span className="text-xs text-muted">No specific skills listed</span>;
  return (
    <div className="space-y-2.5">
      <Group title="You have" skills={match.matched} icon via={match.matchedVia} max={max} tone="bg-success-soft text-success" />
      <Group title="Missing" skills={match.missing} max={max} tone="border border-dashed border-border bg-transparent text-muted" />
    </div>
  );
}
