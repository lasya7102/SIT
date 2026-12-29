import { useState } from 'react';
import { Download, RotateCcw, Trash2, History } from 'lucide-react';
import Button from '../ui/Button';
import EmptyState from '../ui/EmptyState';
import { resumeApi } from '../../api';
import { useResume } from '../../context/ResumeContext';
import { useToast } from '../../context/ToastContext';
import { formatDate } from '../../utils-format';

export default function ResumeHistory() {
  const { history, activate, remove } = useResume();
  const toast = useToast();
  const [busyId, setBusyId] = useState(null);
  const [confirmId, setConfirmId] = useState(null);

  if (!history.length) return <EmptyState compact icon={History} title="No previous resumes" description="When you upload a new resume, the old one is kept here." />;

  const act = async (id, fn, ok) => {
    setBusyId(id);
    try { await fn(id); toast.success(ok); } catch (err) { toast.error(err.message); } finally { setBusyId(null); setConfirmId(null); }
  };

  return (
    <ul className="divide-y divide-border">
      {history.map((r) => (
        <li key={r._id} className="flex flex-wrap items-center justify-between gap-3 py-3">
          <div className="min-w-0">
            <p className="truncate text-sm font-medium text-text" title={r.originalName}>{r.originalName}</p>
            <p className="text-xs text-muted">Uploaded {formatDate(r.uploadedAt)} · {r.skillCount} skills</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <a href={resumeApi.fileUrl(r._id, true)} aria-label={`Download ${r.originalName}`} className="rounded-lg p-2 text-muted hover:bg-surface-2 hover:text-text"><Download className="h-4 w-4" /></a>
            <Button variant="secondary" loading={busyId === r._id} onClick={() => act(r._id, activate, 'Resume is now active; skills switched to it')}><RotateCcw className="h-4 w-4" /> Make active</Button>
            {confirmId === r._id ? (
              <>
                <Button variant="danger" loading={busyId === r._id} onClick={() => act(r._id, remove, 'Resume deleted')}>Confirm delete</Button>
                <Button variant="ghost" onClick={() => setConfirmId(null)}>Cancel</Button>
              </>
            ) : (
              <button onClick={() => setConfirmId(r._id)} aria-label={`Delete ${r.originalName}`} className="rounded-lg p-2 text-muted hover:bg-surface-2 hover:text-danger"><Trash2 className="h-4 w-4" /></button>
            )}
          </div>
        </li>
      ))}
    </ul>
  );
}
