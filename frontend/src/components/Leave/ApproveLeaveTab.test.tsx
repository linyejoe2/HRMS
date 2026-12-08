// @vitest-environment jsdom
import { describe, it, expect, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { UserLevel } from '../../types';

// Only the tab bar is under test: stub every list it hosts.
vi.mock('./ApproveLeaveList', () => ({ default: () => <div>leave list</div> }));
vi.mock('../PostClock/ApprovePostClockList', () => ({ default: () => null }));
vi.mock('../BusinessTrip/ApproveBusinessTripList', () => ({ default: () => null }));
vi.mock('../OfficialBusiness/ApproveOfficialBusinessTab', () => ({ default: () => null }));
vi.mock('../OfficialBusiness/SystemApprovedOfficialBusinessList', () => ({ default: () => <div>system approved list</div> }));
vi.mock('./ApproveSubstituteList', () => ({ default: () => <div>substitute list</div> }));
vi.mock('./ApproveManagerList', () => ({ default: () => null }));
vi.mock('../PostClock/ApprovePostClockWitnessList', () => ({ default: () => null }));

const auth = vi.hoisted(() => ({ user: null as { role: string } | null }));
vi.mock('../../contexts/AuthContext', () => ({ useAuth: () => auth }));
vi.mock('../../hooks/usePendingApprovalCounts', () => ({
  usePendingApprovalCounts: () => ({ substitute: 0, manager: 2, leave: 1, systemapproved: 3 })
}));

import ApproveLeaveTab from './ApproveLeaveTab';

const renderAt = (url: string) =>
  render(
    <MemoryRouter initialEntries={[url]}>
      <ApproveLeaveTab />
    </MemoryRouter>
  );

describe('審核中心 tabs', () => {
  it('shows HR/Admin the 系統自動審核 tab with its unseen-count badge', () => {
    auth.user = { role: UserLevel.HR };
    renderAt('/leave/approve?tab=systemapproved');

    const tab = screen.getByRole('tab', { name: /系統自動審核/ });
    expect(within(tab).getByText('3')).toBeInTheDocument();
    expect(tab).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByText('system approved list')).toBeInTheDocument();
  });

  it('hides it from ordinary employees, even when linked directly', () => {
    auth.user = { role: UserLevel.EMPLOYEE };
    renderAt('/leave/approve?tab=systemapproved');

    expect(screen.queryByRole('tab', { name: /系統自動審核/ })).not.toBeInTheDocument();
    expect(screen.queryByText('system approved list')).not.toBeInTheDocument();
    expect(screen.getByText('substitute list')).toBeInTheDocument();
  });
});
