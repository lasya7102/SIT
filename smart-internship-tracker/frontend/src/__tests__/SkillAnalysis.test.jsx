import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';

const toast = { success: vi.fn(), error: vi.fn(), info: vi.fn() };
const api = { meta: vi.fn(), demand: vi.fn(), gap: vi.fn(), roadmap: vi.fn(), generateRoadmap: vi.fn(), setProgress: vi.fn() };
vi.mock('../api', () => ({ skillApi: { meta: (...a) => api.meta(...a), demand: (...a) => api.demand(...a), gap: (...a) => api.gap(...a), roadmap: (...a) => api.roadmap(...a), generateRoadmap: (...a) => api.generateRoadmap(...a), setProgress: (...a) => api.setProgress(...a) } }));
vi.mock('../context/ToastContext', () => ({ useToast: () => toast }));
vi.mock('../context/NotificationContext', () => ({ useNotifications: () => ({ refreshCount: vi.fn() }) }));
vi.mock('../context/ResumeContext', () => ({ useResume: () => ({ active: { _id: 'r1', skills: ['Java'] } }) }));
vi.mock('../components/resume/SkillsPanel', () => ({ default: () => <div /> }));
vi.mock('../components/skills/DemandChart', () => ({ default: () => <div /> }));

import SkillAnalysis from '../pages/SkillAnalysis';

const gap = { hasResume: true, considered: [{ skill: 'Docker', count: 3 }], existing: [], missing: [{ skill: 'Docker', count: 3 }], priority: ['Docker'], coverage: 0 };
const roadmap = { _id: 'rm1', summary: 'Your plan', totalWeeks: 2, basedOn: { internshipCount: 5 }, generatedAt: '2026-12-28T10:00:00Z', completedSkills: [], progress: { completed: 0, total: 1, percent: 0 },
  items: [{ skill: 'Docker', why: 'Because', weeks: 2, topics: ['images'], exercises: ['run it'], project: 'Containerize an app', resources: [{ title: 'Official docs', type: 'docs' }] }] };
const setup = ({ aiConfigured = true, existing = null } = {}) => {
  api.meta.mockResolvedValue({ roles: [{ key: 'ANY', label: 'All internships' }], aiConfigured });
  api.demand.mockResolvedValue({ totalInternships: 5, withSkills: 5, lowSample: false, skills: [{ skill: 'Docker', count: 3 }] });
  api.gap.mockResolvedValue(gap);
  api.roadmap.mockResolvedValue({ roadmap: existing });
};
const mount = () => render(<MemoryRouter><SkillAnalysis /></MemoryRouter>);

beforeEach(() => { Object.values(api).forEach((f) => f.mockReset()); Object.values(toast).forEach((f) => f.mockReset()); });

describe('roadmap states', () => {
  it('shows a loading placeholder while the analysis loads, then the empty state', async () => {
    setup();
    mount();
    expect(screen.queryByText('No roadmap for this role yet')).toBeNull();
    expect(await screen.findByText('No roadmap for this role yet')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Generate roadmap/ })).toBeEnabled();
  });

  it('shows a progress message while Gemini works, then the roadmap and a success toast', async () => {
    setup();
    let finish; api.generateRoadmap.mockReturnValue(new Promise((r) => { finish = r; }));
    const user = userEvent.setup();
    mount();
    await user.click(await screen.findByRole('button', { name: /Generate roadmap/ }));
    expect(await screen.findByRole('status')).toHaveTextContent('Building your roadmap');
    finish({ roadmap });
    expect(await screen.findByText('Containerize an app')).toBeInTheDocument();
    expect(toast.success).toHaveBeenCalledWith('Roadmap ready');
  });

  it('shows the friendly unavailable message when generation fails, and no technical text', async () => {
    setup();
    api.generateRoadmap.mockRejectedValue(Object.assign(new Error('AI roadmap generation is temporarily unavailable. Please try again later.'), { status: 502, code: 'AI_INVALID_KEY' }));
    const user = userEvent.setup();
    const { container } = mount();
    await user.click(await screen.findByRole('button', { name: /Generate roadmap/ }));
    expect(await screen.findByRole('alert')).toHaveTextContent('AI roadmap generation is temporarily unavailable. Please try again later.');
    expect(screen.getByRole('alert').textContent).not.toMatch(/GEMINI|API key|stack|HTTP 4|AI_INVALID|undefined/i);
    expect(screen.getByRole('button', { name: /Generate roadmap/ })).toBeEnabled(); // can try again
  });

  it('when the AI is not configured the button is disabled with a plain explanation (no setup instructions)', async () => {
    setup({ aiConfigured: false });
    const { container } = mount();
    expect(await screen.findByText(/not available right now/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Generate roadmap/ })).toBeDisabled();
    expect(container.textContent).not.toMatch(/GEMINI_API_KEY|backend\/\.env/);
  });

  it('an existing roadmap is shown with a Regenerate button; regenerating replaces it', async () => {
    setup({ existing: roadmap });
    api.generateRoadmap.mockResolvedValue({ roadmap: { ...roadmap, summary: 'Fresh plan' } });
    const user = userEvent.setup();
    mount();
    expect(await screen.findByText('Your plan')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Regenerate/ }));
    await waitFor(() => expect(screen.getByText('Fresh plan')).toBeInTheDocument());
  });

  it('a failed analysis load shows a retry card with the safe message', async () => {
    setup();
    api.demand.mockRejectedValue(new Error('Cannot reach the server. Please check your connection and try again.'));
    mount();
    expect(await screen.findByText('Could not load the analysis')).toBeInTheDocument();
    expect(screen.getByText('Cannot reach the server. Please check your connection and try again.')).toBeInTheDocument();
  });
});
