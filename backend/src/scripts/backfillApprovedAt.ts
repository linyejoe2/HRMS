import mongoose from 'mongoose';

export const APPROVAL_COLLECTIONS = ['leaves', 'postclocks', 'businesstrips', 'officialbusinesses'] as const;

type UpdatableCollection = {
  updateMany: (filter: object, update: object[]) => Promise<{ modifiedCount: number }>;
};

// No audit log records when HR approved older requests, so the last save (updatedAt) is the
// best available approximation. Only fills missing values, so it is safe to re-run.
export async function backfillApprovedAt(
  getCollection: (name: string) => UpdatableCollection
): Promise<Record<string, number>> {
  const result: Record<string, number> = {};
  for (const name of APPROVAL_COLLECTIONS) {
    const { modifiedCount } = await getCollection(name).updateMany(
      { status: 'approved', approvedAt: { $exists: false }, updatedAt: { $exists: true } },
      [{ $set: { approvedAt: '$updatedAt' } }]
    );
    result[name] = modifiedCount;
  }
  return result;
}

if (require.main === module) {
  const uri = process.env.MONGODB_URI || 'mongodb://root:good1234@localhost:27019/HRMS?authSource=admin';
  (async () => {
    await mongoose.connect(uri);
    try {
      const result = await backfillApprovedAt(name => mongoose.connection.collection(name) as unknown as UpdatableCollection);
      console.log('approvedAt backfilled:', result);
    } finally {
      await mongoose.disconnect();
    }
  })().catch(error => {
    console.error(error);
    process.exit(1);
  });
}
