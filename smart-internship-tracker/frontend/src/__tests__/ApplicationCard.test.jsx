import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, within, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';

const toast = { success: vi.fn(), error: vi.fn(), info: vi.fn() };
const update = vi.fn();
vi.mock('../api', () => ({ applicationApi: { update: (...a) => update(...a) } }));
vi.mock('../context/ToastContext', () => ({ useToast: () => toast }));
vi.mock('../components/applications/StatusMenu', () => ({ default: () => <div data-testid="status-menu" /> }));

import ApplicationCard from '../components/applications/ApplicationCard';

const baseApp = (over = {}) => ({
  _id: 'app1', internship: 'int1', status: 'INTERVIEW', appliedAt: '2026-12-20T18:30:00.000Z', notes: 'Prepare Java, DSA and backend fundamentals.',
  assessmentDate: '2026-12-29T04:30:00.000Z', assignmentDate: '2026-12-30T12:30:00.000Z', interviewDate: '2026-12-31T05:30:00.000Z',
  history: [{ from: null, to: 'APPLIED', at: '2026-12-20T18:30:00.000Z' }],
  listing: { _id: 'int1', title: 'Backend Intern', company: 'Google', location: 'Bengaluru', stipendMin: null, stipendMax: null, isPaid: null, durationMonths: 6, skills: ['Java', 'SQL'], applyLink: 'https://example.com/apply', deadline: null, availability: 'ACTIVE' },
  ...over,
});
const show = (app, onChanged = vi.fn()) => { render(<MemoryRouter><ApplicationCard app={app} onChanged={onChanged} /></MemoryRouter>); return onChanged; };
const row = (label) => screen.getByText(label, { selector: 'p' }).closest('li');

beforeEach(() => { update.mockReset(); update.mockResolvedValue({}); Object.values(toast).forEach((f) => f.mockReset()); });

describe('ApplicationCard display', () => {
  it('shows company, role, status, all three events in India time, notes, skills', () => {
    show(baseApp());
    expect(screen.getByText('Google')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Backend Intern' })).toHaveAttribute('href', '/internships/int1');
    expect(screen.getByText('Interview', { selector: 'span' })).toBeInTheDocument();
    expect(within(row('Online Assessment')).getByText('29 Dec 2026, 10:00 AM')).toBeInTheDocument();
    expect(within(row('Assignment')).getByText('30 Dec 2026, 6:00 PM')).toBeInTheDocument();
    expect(within(row('Interview')).getByText('31 Dec 2026, 11:00 AM')).toBeInTheDocument();
    expect(screen.getByText('Prepare Java, DSA and backend fundamentals.')).toBeInTheDocument();
    expect(screen.getByLabelText('Required skills')).toHaveTextContent('JavaSQL');
  });

  it('missing optional facts use the agreed wording, never ₹0 / undefined / null', () => {
    const { container } = render(<MemoryRouter><ApplicationCard app={baseApp({ assessmentDate: null, assignmentDate: undefined, interviewDate: null })} onChanged={() => {}} /></MemoryRouter>);
    for (const label of ['Online Assessment', 'Assignment', 'Interview']) expect(within(row(label)).getByText('Not scheduled')).toBeInTheDocument();
    expect(screen.getByText('Not disclosed')).toBeInTheDocument();
    expect(screen.getAllByText('Not specified').length).toBeGreaterThan(0); // deadline
    for (const bad of ['undefined', 'null', 'Invalid Date', '[object Object]', '₹0', 'NaN']) expect(container.textContent).not.toContain(bad);
  });

  it('an old record without assignmentDate, and garbage date strings, still render as "Not scheduled"', () => {
    const app = baseApp({ interviewDate: 'not-a-date' });
    delete app.assignmentDate;
    show(app);
    expect(within(row('Assignment')).getByText('Not scheduled')).toBeInTheDocument();
    expect(within(row('Interview')).getByText('Not scheduled')).toBeInTheDocument();
  });

  it('a listing that no longer exists does not break the card', () => {
    const { container } = render(<MemoryRouter><ApplicationCard app={baseApp({ listing: null })} onChanged={() => {}} /></MemoryRouter>);
    expect(screen.getByText('Listing no longer available')).toBeInTheDocument();
    expect(container.textContent).not.toMatch(/undefined|null|\[object/);
  });

  it('the apply link is only offered when present', () => {
    show(baseApp({ listing: { ...baseApp().listing, applyLink: '' } }));
    expect(screen.getByText('No link')).toBeInTheDocument();
  });
});

describe('ApplicationCard event editing', () => {
  it('adds an assignment: sends only that field, as India time, shows the success message and reloads', async () => {
    const user = userEvent.setup();
    const onChanged = show(baseApp({ assignmentDate: null }));
    await user.click(screen.getByRole('button', { name: 'Add Assignment' }));
    const input = screen.getByLabelText(/Assignment date and time/);
    expect(input).toHaveValue('');
    await user.type(input, '2026-12-30T18:00');
    await user.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(update).toHaveBeenCalledWith('app1', { assignmentDate: '2026-12-30T12:30:00.000Z' }));
    expect(toast.success).toHaveBeenCalledWith('Assignment scheduled successfully.');
    expect(onChanged).toHaveBeenCalled();
  });

  it('editing starts from the saved India clock time and says "updated"', async () => {
    const user = userEvent.setup();
    show(baseApp());
    await user.click(screen.getByRole('button', { name: 'Edit Interview' }));
    const input = screen.getByLabelText(/Interview date and time/);
    expect(input).toHaveValue('2026-12-31T11:00');
    await user.clear(input);
    await user.type(input, '2026-12-31T15:30');
    await user.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(update).toHaveBeenCalledWith('app1', { interviewDate: '2026-12-31T10:00:00.000Z' }));
    expect(toast.success).toHaveBeenCalledWith('Interview schedule updated successfully.');
  });

  it('clearing one event sends null for that event only', async () => {
    const user = userEvent.setup();
    show(baseApp());
    await user.click(screen.getByRole('button', { name: 'Clear Online Assessment' }));
    await waitFor(() => expect(update).toHaveBeenCalledWith('app1', { assessmentDate: null }));
    expect(toast.success).toHaveBeenCalledWith('Assessment schedule cleared.');
  });

  it('a failed save shows the (safe) server message and does not reload as if it worked', async () => {
    update.mockRejectedValue(new Error('Something went wrong. Please try again.'));
    const user = userEvent.setup();
    const onChanged = show(baseApp());
    await user.click(screen.getByRole('button', { name: 'Clear Interview' }));
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith('Something went wrong. Please try again.'));
    expect(toast.success).not.toHaveBeenCalled();
    expect(onChanged).not.toHaveBeenCalled();
  });

  it('cancel leaves everything untouched', async () => {
    const user = userEvent.setup();
    show(baseApp());
    await user.click(screen.getByRole('button', { name: 'Edit Assignment' }));
    await user.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(update).not.toHaveBeenCalled();
    expect(within(row('Assignment')).getByText('30 Dec 2026, 6:00 PM')).toBeInTheDocument();
  });
});
