import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';

vi.mock('../api', () => ({ adminApi: {} }));
vi.mock('../context/ToastContext', () => ({ useToast: () => ({ success: vi.fn(), error: vi.fn(), info: vi.fn() }) }));
vi.mock('../context/AuthContext', () => ({ useAuth: () => ({ user: { role: 'student' } }) }));
import SyncPanel from '../components/internships/SyncPanel';

describe('SyncPanel cached-data notice', () => {
  it('says the saved internships are being shown when the last sync failed', () => {
    render(<SyncPanel lastSync={{ startedAt: new Date().toISOString() }} lastSyncFailed onSynced={() => {}} />);
    expect(screen.getByRole('status')).toHaveTextContent('Showing previously fetched internships. New listings could not be loaded.');
  });
  it('shows nothing extra when the last sync worked', () => {
    render(<SyncPanel lastSync={{ startedAt: new Date().toISOString() }} lastSyncFailed={false} onSynced={() => {}} />);
    expect(screen.queryByRole('status')).toBeNull();
  });
});
