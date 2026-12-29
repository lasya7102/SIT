import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import NotificationItem, { eventDetail } from '../components/notifications/NotificationItem';

const base = { _id: 'n1', title: 'Interview tomorrow, 11:00 AM', createdAt: new Date().toISOString(), readAt: null, type: 'INTERVIEW_REMINDER' };
const show = (item) => render(<ul><NotificationItem item={item} onOpen={vi.fn()} onRead={vi.fn()} onDelete={vi.fn()} /></ul>);

describe('NotificationItem for event notifications', () => {
  it.each([
    ['OA_REMINDER', 'ASSESSMENT', 'Tomorrow you have an online assessment for Backend Intern at Google.', 'Online Assessment'],
    ['ASSIGNMENT_REMINDER', 'ASSIGNMENT', 'Today you have an assignment for Backend Intern at Google.', 'Assignment'],
    ['INTERVIEW_REMINDER', 'INTERVIEW', 'Tomorrow you have an interview for Backend Intern at Google.', 'Interview'],
  ])('%s shows its message, event, scheduled date and time (IST), role and company', (type, eventType, message, label) => {
    show({ ...base, type, message, meta: { eventType, eventAt: '2026-12-29T04:30:00.000Z', company: 'Google', role: 'Backend Intern', period: 'tomorrow' } });
    expect(screen.getByText(message)).toBeInTheDocument();
    expect(screen.getByText(`${label} · 29 Dec 2026, 10:00 AM · Backend Intern at Google`)).toBeInTheDocument();
  });

  it('unread has "Mark as read"; read does not', () => {
    const { unmount } = show({ ...base, message: 'm' });
    expect(screen.getByRole('button', { name: /Mark as read/ })).toBeInTheDocument();
    unmount();
    show({ ...base, message: 'm', readAt: new Date().toISOString() });
    expect(screen.queryByRole('button', { name: /Mark as read/ })).toBeNull();
  });

  it('old notifications without meta, or with broken meta, still render cleanly', () => {
    expect(eventDetail(undefined)).toBeNull();
    expect(eventDetail('x')).toBeNull();
    expect(eventDetail({ eventAt: 'bad' })).toBeNull();
    const { container } = show({ ...base, type: 'NEW_MATCH', message: '80% match at Acme', meta: { eventAt: 'bad' } });
    expect(container.textContent).not.toMatch(/Invalid Date|undefined|null/);
  });
});
