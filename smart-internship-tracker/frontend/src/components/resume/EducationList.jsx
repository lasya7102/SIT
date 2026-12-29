import { GraduationCap } from 'lucide-react';
import { useResume } from '../../context/ResumeContext';

// Education lines found in the resume text. Read-only: it is a best-effort extraction.
export default function EducationList() {
  const { active } = useResume();
  if (!active) return null;
  if (!active.education?.length) return <p className="text-sm text-muted">No education details could be detected in this resume.</p>;
  return (
    <ul className="space-y-3">
      {active.education.map((e, i) => (
        <li key={i} className="flex items-start gap-3">
          <GraduationCap className="mt-0.5 h-4 w-4 shrink-0 text-muted" />
          <div className="min-w-0 text-sm">
            <p className="font-medium text-text">{e.degree}{e.years ? ` · ${e.years}` : ''}</p>
            {e.institution && <p className="text-muted">{e.institution}</p>}
          </div>
        </li>
      ))}
    </ul>
  );
}
