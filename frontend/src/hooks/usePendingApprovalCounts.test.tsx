// @vitest-environment jsdom
import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { act, renderHook, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { UserLevel } from '../types';

const api = vi.hoisted(() => {
  const list = (length: number) => vi.fn().mockResolvedValue({ data: { data: Array.from({ length }) } });
  return {
    leaveAPI: { getPendingSubstitute: list(1), getAll: list(2) },
    postClockAPI: { getPendingWitness: list(0), getAll: list(0) },
    businessTripAPI: { getAll: list(1) },
    officialBusinessAPI: {
      getAll: list(4),
      getUnseenSystemApprovedCount: vi.fn().mockResolvedValue({ data: { data: { count: 3 } } })
    },
    approvalAPI: { getPendingManagerAll: list(5) }
  };
});
vi.mock('../services/api', () => api);

const auth = vi.hoisted(() => ({ user: null as { role: string } | null }));
vi.mock('../contexts/AuthContext', () => ({ useAuth: () => auth }));

import { refreshPendingApprovalCounts, usePendingApprovalCounts } from './usePendingApprovalCounts';

const wrapper = ({ children }: { children: React.ReactNode }) => <MemoryRouter>{children}</MemoryRouter>;

describe('usePendingApprovalCounts', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('gives HR/Admin the 系統自動審核 unseen count alongside the other tabs', async () => {
    auth.user = { role: UserLevel.HR };
    const { result } = renderHook(() => usePendingApprovalCounts(), { wrapper });

    await waitFor(() => expect(result.current.systemapproved).toBe(3));
    expect(result.current).toEqual({
      substitute: 1, postclockwitness: 0, manager: 5,
      leave: 2, postclock: 0, travel: 1, officialbusiness: 4, systemapproved: 3
    });
  });

  it('does not ask an ordinary employee for HR-only counts', async () => {
    auth.user = { role: UserLevel.EMPLOYEE };
    const { result } = renderHook(() => usePendingApprovalCounts(), { wrapper });

    await waitFor(() => expect(result.current.manager).toBe(5));
    expect(result.current.systemapproved).toBeUndefined();
    expect(api.officialBusinessAPI.getUnseenSystemApprovedCount).not.toHaveBeenCalled();
  });

  it('refetches on refreshPendingApprovalCounts(), so the badge clears without navigating', async () => {
    auth.user = { role: UserLevel.ADMIN };
    const { result } = renderHook(() => usePendingApprovalCounts(), { wrapper });
    await waitFor(() => expect(result.current.systemapproved).toBe(3));

    api.officialBusinessAPI.getUnseenSystemApprovedCount.mockResolvedValueOnce({ data: { data: { count: 0 } } });
    act(() => refreshPendingApprovalCounts());

    await waitFor(() => expect(result.current.systemapproved).toBe(0));
    expect(api.officialBusinessAPI.getUnseenSystemApprovedCount).toHaveBeenCalledTimes(2);
  });
});
