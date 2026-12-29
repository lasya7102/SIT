// Display info for application statuses. The backend owns the rules; this is only labels and colours.
export const STATUS_META = {
  SAVED: { label: 'Saved', badge: 'bg-surface-2 text-muted' },
  APPLIED: { label: 'Applied', badge: 'bg-brand-soft text-brand' },
  OA_PENDING: { label: 'OA Pending', badge: 'bg-surface-2 text-warning' },
  SHORTLISTED: { label: 'Shortlisted', badge: 'bg-brand-soft text-brand' },
  INTERVIEW: { label: 'Interview', badge: 'bg-surface-2 text-warning' },
  SELECTED: { label: 'Selected', badge: 'bg-success-soft text-success' },
  REJECTED: { label: 'Rejected', badge: 'bg-danger-soft text-danger' },
};

// Menu wording from the spec: the verb says what will happen.
export const STATUS_ACTIONS = [
  { status: 'APPLIED', label: 'Mark as Applied' },
  { status: 'OA_PENDING', label: 'Move to OA Pending' },
  { status: 'SHORTLISTED', label: 'Mark as Shortlisted' },
  { status: 'INTERVIEW', label: 'Move to Interview' },
  { status: 'SELECTED', label: 'Mark as Selected' },
  { status: 'REJECTED', label: 'Mark as Rejected' },
];

export const TABS = ['ALL', 'SAVED', 'APPLIED', 'OA_PENDING', 'SHORTLISTED', 'INTERVIEW', 'SELECTED', 'REJECTED'];
export const TAB_LABEL = { ALL: 'All', ...Object.fromEntries(Object.entries(STATUS_META).map(([k, v]) => [k, v.label])) };
