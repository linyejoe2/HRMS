import { APPROVAL_COLLECTIONS, backfillApprovedAt } from './backfillApprovedAt';

describe('backfillApprovedAt', () => {
  it('fills approvedAt from updatedAt on every approval collection, only where it is missing', async () => {
    const updateMany = jest.fn().mockResolvedValue({ modifiedCount: 3 });
    const getCollection = jest.fn().mockReturnValue({ updateMany });

    const result = await backfillApprovedAt(getCollection);

    expect(getCollection.mock.calls.map(([name]) => name)).toEqual([...APPROVAL_COLLECTIONS]);
    for (const [filter, update] of updateMany.mock.calls) {
      expect(filter).toEqual({ status: 'approved', approvedAt: { $exists: false }, updatedAt: { $exists: true } });
      expect(update).toEqual([{ $set: { approvedAt: '$updatedAt' } }]);
    }
    expect(result).toEqual({ leaves: 3, postclocks: 3, businesstrips: 3, officialbusinesses: 3 });
  });

  it('reports zero when everything is already backfilled', async () => {
    const getCollection = () => ({ updateMany: jest.fn().mockResolvedValue({ modifiedCount: 0 }) });

    await expect(backfillApprovedAt(getCollection)).resolves.toEqual({
      leaves: 0, postclocks: 0, businesstrips: 0, officialbusinesses: 0
    });
  });
});
