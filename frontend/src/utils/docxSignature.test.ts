import { describe, it, expect, vi } from 'vitest';
import {
  formatSignedAt,
  formatSignature,
  resolveReviewerSignature,
  resolveManagerSignature,
  resolveHrSignature,
  SignatureLookup
} from './docxSignature';

const names: Record<string, string> = { E001: '王小明', M001: '陳經理', HR01: '林人事', S001: '李代理' };

const makeLookup = (managerOf: Record<string, string> = { E001: 'M001' }): SignatureLookup => ({
  getManagerEmpID: vi.fn(async (empID: string) => managerOf[empID]),
  getNameById: vi.fn(async (empID: string) => names[empID] ?? '')
});

describe('formatSignedAt', () => {
  it('formats in Asia/Taipei regardless of input offset', () => {
    expect(formatSignedAt('2026-12-03T02:30:00.000Z')).toBe('2026/12/03 10:30');
  });

  it('rolls over to the next Taipei day', () => {
    expect(formatSignedAt('2026-12-03T17:05:00.000Z')).toBe('2026/12/04 01:05');
  });

  it('returns empty for a missing time', () => {
    expect(formatSignedAt(undefined)).toBe('');
  });
});

describe('formatSignature', () => {
  it('puts the signing time on a second line', () => {
    expect(formatSignature('王小明', '2026-12-03T02:30:00.000Z')).toBe('王小明\n2026/12/03 10:30');
  });

  it('shows only the name when there is no signing time (legacy records)', () => {
    expect(formatSignature('王小明')).toBe('王小明');
  });

  it('returns empty when there is no name', () => {
    expect(formatSignature('', '2026-12-03T02:30:00.000Z')).toBe('');
  });
});

describe('resolveReviewerSignature (substitute / witness)', () => {
  it('adds the signing time once the reviewer has approved', async () => {
    await expect(
      resolveReviewerSignature('S001', 'approved', '2026-12-03T02:30:00.000Z', makeLookup())
    ).resolves.toBe('李代理\n2026/12/03 10:30');
  });

  it.each(['pending', 'rejected'] as const)('shows the name without time when %s', async (status) => {
    await expect(
      resolveReviewerSignature('S001', status, '2026-12-03T02:30:00.000Z', makeLookup())
    ).resolves.toBe('李代理');
  });

  it('returns empty and skips the lookup when there is no reviewer', async () => {
    const lookup = makeLookup();
    await expect(resolveReviewerSignature(undefined, 'approved', undefined, lookup)).resolves.toBe('');
    expect(lookup.getNameById).not.toHaveBeenCalled();
  });
});

describe('resolveManagerSignature', () => {
  it("signs with the requester's assigned manager and approval time", async () => {
    await expect(
      resolveManagerSignature(
        { managerApproveStatus: 'approved', managerApproveAt: '2026-12-03T02:30:00.000Z' },
        'E001',
        makeLookup()
      )
    ).resolves.toBe('陳經理\n2026/12/03 10:30');
  });

  it.each(['pending', 'rejected'] as const)('is empty and skips lookups when %s', async (status) => {
    const lookup = makeLookup();
    await expect(resolveManagerSignature({ managerApproveStatus: status }, 'E001', lookup)).resolves.toBe('');
    expect(lookup.getManagerEmpID).not.toHaveBeenCalled();
  });

  it('is empty when the requester has no assigned manager', async () => {
    await expect(
      resolveManagerSignature({ managerApproveStatus: 'approved' }, 'E001', makeLookup({}))
    ).resolves.toBe('');
  });
});

describe('resolveHrSignature', () => {
  it('signs with the approving HR and approval time once approved', async () => {
    await expect(
      resolveHrSignature(
        { status: 'approved', approvedBy: 'HR01', approvedAt: '2026-12-03T02:30:00.000Z' },
        makeLookup()
      )
    ).resolves.toBe('林人事\n2026/12/03 10:30');
  });

  it('shows the HR name without time for approvals made before approvedAt existed', async () => {
    await expect(resolveHrSignature({ status: 'approved', approvedBy: 'HR01' }, makeLookup())).resolves.toBe('林人事');
  });

  it.each(['created', 'rejected', 'cancel'])(
    'is empty when status is %s, even though approvedBy may be set',
    async (status) => {
      const lookup = makeLookup();
      await expect(resolveHrSignature({ status, approvedBy: 'HR01' }, lookup)).resolves.toBe('');
      expect(lookup.getNameById).not.toHaveBeenCalled();
    }
  );
});
