import mongoose, { Document, Schema } from 'mongoose';
import { Counter } from './Counter';

// One registered day of a trip. clockIn/clockOut are registered independently;
// a missing side means "not clocked". `date` (Taipei midnight) is absent on
// legacy entries, where the day is implied by clockIn.
export interface IBusinessTripClockTime {
  date?: Date;
  clockIn?: Date;
  clockOut?: Date;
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
  clockTimes: IBusinessTripClockTime[]; // Per-day clock-in/out registered by the employee (登記上下班時間); empty on create
  clockTimesRegistered?: boolean; // true = clockTimes follow the registration rule (unregistered = no punch); absent on legacy trips, whose attendance falls back to clockTimes or standard hours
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
  date: { type: Date },
  clockIn: { type: Date },
  clockOut: { type: Date }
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
  clockTimesRegistered: {
    type: Boolean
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
