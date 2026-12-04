import mongoose, { Document, Schema } from 'mongoose';
import { Counter } from './Counter';

export interface IPostClock extends Document {
  sequenceNumber: number;
  empID: string;
  name: string;
  department: string;
  date: Date; // The date for the clock correction
  time: Date; // The time to be recorded
  date2?: Date; // The date for the clock-out correction when clockType is 'in&out'
  time2?: Date; // The time to be recorded for the clock-out correction when clockType is 'in&out'
  clockType: 'in' | 'out' | 'in&out'; // Clock in, out, or both
  reason: string;
  supportingInfo?: string[]; // Array of file paths or URLs to supporting documents
  status: 'created' | 'approved' | 'rejected' | 'cancel';
  rejectionReason?: string;
  approvedBy?: string;
  approvedAt?: Date;
  witness: string;
  witnessApproveStatus: 'pending' | 'approved' | 'rejected';
  witnessMemo?: string;
  witnessApproveAt?: Date;
  manager?: string;
  managerApproveStatus: 'pending' | 'approved' | 'rejected';
  managerMemo?: string;
  managerApproveAt?: Date;
  agent?: string; // empID of the HR/admin who created+approved this request on the employee's behalf
  createdAt: Date;
  updatedAt: Date;
}

const postClockSchema = new Schema<IPostClock>({
  sequenceNumber: {
    type: Number,
    unique: true
  },
  empID: {
    type: String,
    required: true,
    index: true
  },
  name: {
    type: String,
    required: true
  },
  department: {
    type: String,
    required: true
  },
  date: {
    type: Date,
    required: true,
    index: true
  },
  time: {
    type: Date,
    required: true
  },
  date2: {
    type: Date
  },
  time2: {
    type: Date
  },
  clockType: {
    type: String,
    enum: ['in', 'out', 'in&out'],
    required: true
  },
  reason: {
    type: String,
    required: true
  },
  supportingInfo: {
    type: [String]
  },
  status: {
    type: String,
    enum: ['created', 'approved', 'rejected', 'cancel'],
    default: 'created',
    index: true
  },
  rejectionReason: {
    type: String
  },
  approvedBy: {
    type: String
  },
  approvedAt: {
    type: Date
  },
  witness: {
    type: String,
    index: true
  },
  witnessApproveStatus: {
    type: String,
    enum: ['pending', 'approved', 'rejected'],
    default: 'pending',
    index: true
  },
  witnessMemo: {
    type: String
  },
  witnessApproveAt: {
    type: Date
  },
  manager: {
    type: String
  },
  managerApproveStatus: {
    type: String,
    enum: ['pending', 'approved', 'rejected'],
    default: 'pending',
    index: true
  },
  managerMemo: {
    type: String
  },
  managerApproveAt: {
    type: Date
  },
  agent: {
    type: String
  }
}, {
  timestamps: true
});

// Auto-increment sequence number
postClockSchema.pre('save', async function(next) {
  if (this.isNew && !this.sequenceNumber) {
    try {
      const counter = await Counter.findByIdAndUpdate(
        'postclock_sequence',
        { $inc: { sequence_value: 1 } },
        { new: true, upsert: true }
      );
      this.sequenceNumber = counter.sequence_value;
      next();
    } catch (error) {
      next(error as Error);
    }
  } else {
    next();
  }
});

export const PostClock = mongoose.model<IPostClock>('PostClock', postClockSchema);
