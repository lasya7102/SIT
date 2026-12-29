import { useRef, useState } from 'react';
import { FileText, UploadCloud, Eye, Download, Loader2, Pencil } from 'lucide-react';
import Button from '../ui/Button';
import EmptyState from '../ui/EmptyState';
import Skeleton from '../ui/Skeleton';
import { resumeApi } from '../../api';
import { useResume } from '../../context/ResumeContext';
import { useToast } from '../../context/ToastContext';
import { formatDate } from '../../utils-format';

const MAX_MB = 5; // keep in sync with MAX_RESUME_MB on the server (the server is the one that enforces it)

// Quick checks so the student gets instant feedback; the server repeats and strengthens all of them.
function validateFile(file) {
  if (!/\.pdf$/i.test(file.name) || (file.type && file.type !== 'application/pdf')) return 'Please choose a PDF file.';
  if (file.size === 0) return 'This file is empty.';
  if (file.size > MAX_MB * 1024 * 1024) return `File is too large. The maximum size is ${MAX_MB} MB.`;
  return '';
}

const formatSize = (bytes) => (bytes < 1024 * 1024 ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${(bytes / 1024 / 1024).toFixed(1)} MB`);

// Hook with the upload logic, shared by the empty (drag and drop) and filled states.
function useUploader() {
  const { upload } = useResume();
  const toast = useToast();
  const [progress, setProgress] = useState(null); // null = idle, 0-100 = uploading
  const [analysing, setAnalysing] = useState(false);

  const start = async (file) => {
    const problem = validateFile(file);
    if (problem) return toast.error(problem);
    setProgress(0);
    try {
      const { warning } = await upload(file, (p) => { setProgress(p); if (p >= 100) setAnalysing(true); });
      warning ? toast.info(warning) : toast.success('Resume uploaded. Skills extracted from it are shown below.');
    } catch (err) {
      toast.error(err.message);
    } finally {
      setProgress(null);
      setAnalysing(false);
    }
  };
  return { start, uploading: progress !== null, progress, analysing };
}

function Dropzone({ uploader }) {
  const inputRef = useRef(null);
  const [dragging, setDragging] = useState(false);
  const pick = (files) => files?.[0] && uploader.start(files[0]);

  return (
    <div
      onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
      onDragLeave={() => setDragging(false)}
      onDrop={(e) => { e.preventDefault(); setDragging(false); pick(e.dataTransfer.files); }}
      className={`rounded-xl border-2 border-dashed p-2 transition-colors ${dragging ? 'border-brand bg-brand-soft' : 'border-border'}`}
    >
      {uploader.uploading ? (
        <div className="flex flex-col items-center gap-2 py-8 text-sm text-muted" role="status">
          <Loader2 className="h-6 w-6 animate-spin text-brand" />
          {uploader.analysing ? 'Reading your resume and extracting skills…' : `Uploading… ${uploader.progress}%`}
        </div>
      ) : (
        <EmptyState
          compact
          icon={UploadCloud}
          title="No resume uploaded"
          description={`Drag a PDF here, or choose one (max ${MAX_MB} MB). We extract your skills to match you with internships.`}
          action={<Button onClick={() => inputRef.current?.click()}>Choose PDF</Button>}
        />
      )}
      <input ref={inputRef} type="file" accept="application/pdf,.pdf" hidden aria-label="Upload resume PDF" onChange={(e) => { pick(e.target.files); e.target.value = ''; }} />
    </div>
  );
}

export default function ResumeCard() {
  const { active, loading, error, refresh } = useResume();
  const uploader = useUploader();
  const inputRef = useRef(null);

  if (loading) return <div className="space-y-3"><Skeleton className="h-6 w-2/3" /><Skeleton className="h-4 w-1/2" /><Skeleton className="h-9 w-40" /></div>;
  if (error) return <EmptyState compact icon={FileText} title="Could not load your resume" description={error} action={<Button variant="secondary" onClick={refresh}>Try again</Button>} />;
  if (!active) return <Dropzone uploader={uploader} />;

  return (
    <div className="space-y-4">
      <div className="flex items-start gap-3">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-brand-soft text-brand"><FileText className="h-5 w-5" /></span>
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold text-text" title={active.originalName}>{active.originalName}</p>
          <p className="text-xs text-muted">Uploaded {formatDate(active.uploadedAt)} · {formatSize(active.size)}</p>
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <span className="rounded-full bg-brand-soft px-2.5 py-1 font-medium text-brand">{active.skillCount} skill{active.skillCount === 1 ? '' : 's'}</span>
        {active.manuallyEdited && <span className="inline-flex items-center gap-1 rounded-full bg-surface-2 px-2.5 py-1 text-xs text-muted"><Pencil className="h-3 w-3" /> edited by you</span>}
      </div>
      {uploader.uploading && (
        <p className="flex items-center gap-2 text-sm text-muted" role="status"><Loader2 className="h-4 w-4 animate-spin text-brand" />{uploader.analysing ? 'Extracting skills…' : `Uploading… ${uploader.progress}%`}</p>
      )}
      <div className="flex flex-wrap gap-2">
        <a href={resumeApi.fileUrl(active._id)} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-2 rounded-lg border border-border bg-surface px-3 py-2 text-sm font-medium text-text hover:bg-surface-2"><Eye className="h-4 w-4" /> View</a>
        <a href={resumeApi.fileUrl(active._id, true)} className="inline-flex items-center gap-2 rounded-lg border border-border bg-surface px-3 py-2 text-sm font-medium text-text hover:bg-surface-2"><Download className="h-4 w-4" /> Download</a>
        <Button variant="secondary" disabled={uploader.uploading} onClick={() => inputRef.current?.click()}><UploadCloud className="h-4 w-4" /> Upload new</Button>
        <input ref={inputRef} type="file" accept="application/pdf,.pdf" hidden aria-label="Upload a new resume PDF" onChange={(e) => { e.target.files?.[0] && uploader.start(e.target.files[0]); e.target.value = ''; }} />
      </div>
      <p className="text-xs text-muted">Uploading a new resume replaces this one. Its skills are not merged; the old file is kept in your history.</p>
    </div>
  );
}
