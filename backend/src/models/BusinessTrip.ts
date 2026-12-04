import mongoose, { Document, Schema } from 'mongoose';
import { Counter } from './Counter';

export interface IBusinessTripClockTime {
  clockIn: Date;
  clockOut: Date;
}

export interface IBusinessTrip extends Document {
  sequenceNumber: number;
  empID: string;
  name: string;
  department: string;
  destination: string; // Destination location
  contactPerson?: string; // Contact person at the destination
  purpose: string; // Purpose of the trip
  tripStart: Date; // Start date and time
  tripEnd: Date; // End date and time
  transportation?: string; // Mode of transportation
  estimatedCost?: number; // Estimated cost
  notes?: string; // Additional notes
  clockTimes: IBusinessTripClockTime[]; // Per-day clock-in/out during the trip; defaulted from constants.ts on create, editable by the employee any time
  supportingInfo?: string[]; // Array of file paths or URLs to supporting documents (相關資料)
  status: 'created' | 'approved' | 'rejected' | 'cancel';
  rejectionReason?: string;
  approvedBy?: string;
  approvedAt?: Date;
  manager?: string;
  managerApproveStatus: 'pending' | 'approved' | 'rejected';
  managerMemo?: string;
  managerApproveAt?: Date;
  agent?: string; // empID of the HR/admin who created+approved this request on the employee's behalf
  createdAt: Date;
  updatedAt: Date;
}

const clockTimeSchema = new Schema<IBusinessTripClockTime>({
  clockIn: { type: Date, required: true },
  clockOut: { type: Date, required: true }
}, { _id: false });

const businessTripSchema = new Schema<IBusinessTrip>({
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
  destination: {
    type: String,
    required: true
  },
  contactPerson: {
    type: String
  },
  purpose: {
    type: String,
    required: true
  },
  tripStart: {
    type: Date,
    required: true,
    index: true
  },
  tripEnd: {
    type: Date,
    required: true
  },
  transportation: {
    type: String
  },
  estimatedCost: {
    type: Number
  },
  notes: {
    type: String
  },
  clockTimes: {
    type: [clockTimeSchema],
    default: []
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
businessTripSchema.pre('save', async function(next) {
  if (this.isNew && !this.sequenceNumber) {
    try {
      const counter = await Counter.findByIdAndUpdate(
        'businesstrip_sequence',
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

export const BusinessTrip = mongoose.model<IBusinessTrip>('BusinessTrip', businessTripSchema);
