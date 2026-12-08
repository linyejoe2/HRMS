export interface User {
  name: string;
  empID: string; // Employee ID
  cardID: string; // Original ID from Access DB
  role: UserLevel;
  lastLogin: string;
  hireDate: string;
  department?: string;

  //   {
  //     "_id": "68c3ab8adae87c791839865c",
  //     "name": "林承慶",
  //     "cardID": "12638417",
  //     "empID": "A540",
  //     "isActive": true,
  //     "role": "admin",
  //     "createdAt": "2025-09-12T03:17:16.000Z",
  //     "updatedAt": "2025-11-12T08:35:34.791Z",
  //     "department": "研發課",
  //     "hireDate": "2024-01-23T00:00:00.000Z",
  //     "lastLogin": "2025-11-12T08:35:34.790Z",
  //     "sickLeaveDaysInHospitalInThePastYear": "0",
  //     "sickLeaveDaysInThePastTwoYear": "0",
  //     "sickLeaveDaysInThePastYear": "10",
  //     "sickLeaveDaysPriorToThePastTwoYear": "0"
  // }
}

export interface Employee {
  _id?: string;
  name: string;
  empID: string;
  cardID?: string;
  isActive: boolean;
  role: UserLevel;
  lastLogin?: string;
  department?: string;
  manager?: string; // Designated manager's empID
  hireDate?: string; // 入職日期
  salary?: number; // 薪水
  createdAt?: string;
  updatedAt?: string;

  // Extended basic information
  birthPlace?: string; // 籍貫
  idNumber?: string; // 身份證號
  dateOfBirth?: string; // 出生日期
  education?: string; // 學歷
  bloodType?: string; // 血型
  maritalStatus?: string; // 婚姻狀態
  gender?: string; // 性別
  phone?: string; // 電話
  address?: string; // 住址
  bankAccount?: string; // 銀行帳號

  // Job information
  shift?: string; // 班別
  jobTitle?: string; // 職稱
  jobLevel?: string; // 職等
  endDate?: string; // 離職日期

  // Populated by the backend via Variable lookup on jobTitle (section 'jobType') - not a stored field
  jobTitleCode2?: string; // e.g. 'HA' = Hide on Attendance list
  jobTitleDescription?: string;

  // Salary breakdown (sensitive)
  baseSalary?: number; // 底薪
  jobAllowance?: number; // 職務加給
  dutyAllowance?: number; // 職等加給
  professionalAllowance?: number; // 專業加給
  specialAllowance?: number; // 特別加給
  workSubsidy?: number; // 工作津貼

  // Insurance information (sensitive)
  laborInsuranceSalary?: number; // 勞保薪資
  laborInsurancePremium?: number; // 勞保費
  addLaborInsurancePremium?: number; // 加勞保費
  healthInsuranceSalary?: number; // 健保薪資
  healthInsurancePremium?: number; // 健保費
  addHealthInsurancePremium?: number; // 加健保費
  insuredDependents?: number; // 眷保人數
  insuranceJoinDate?: string; // 加保日期
  dependentsCount?: number; // 扶養人數

  // Retirement information (sensitive)
  laborRetirementSalary?: number; // 勞退薪資
  selfContributionRatio?: number; // 自提勞退比例
  selfContributionAmount?: number; // 自提勞退金
  companyContributionAmount?: number; // 公提勞退金
}

export interface LeaveRequestForm {
  leaveType: string; // select
  substitute: string; // empID of the chosen substitute
  reason: string;
  leaveStart: string; // use timedate choose components
  leaveEnd: string; // use timedate choose components
  supportingInfo?: File[]; // Array of files (jpg, png, doc, docx, pdf) - 佐證資料
  rejectionReason?: string; // optional HR memo written when creating this request on the employee's behalf (hrMode)
}

export type ApproveStatus = 'pending' | 'approved' | 'rejected';

export interface LeaveRequest {
  _id?: string; // MongoDB ID
  name: string; // from table employee
  department: string; // from table employee
  empID: string; // from table employee
  leaveType: string;
  reason: string;
  leaveStart: string;
  leaveEnd: string;
  YYYY: string; // the date that create this request
  mm: string; // the date that create this request
  DD: string; // the date that create this request
  hour: string; // calc by leaveStart and leaveEnd
  minutes: string; // calc by leaveStart and leaveEnd
  supportingInfo?: string[]; // Array of file paths/URLs - 佐證資料
  status: 'created' | 'approved' | 'rejected' | 'cancel';
  rejectionReason?: string;
  approvedBy?: string;
  approvedAt?: string;
  substitute: string;
  substituteApproveStatus: ApproveStatus;
  substituteMemo?: string;
  substituteApproveAt?: string;
  manager?: string;
  managerApproveStatus: ApproveStatus;
  managerMemo?: string;
  managerApproveAt?: string;
  agent?: string; // empID of the HR/admin who created+approved this request on the employee's behalf
  sequenceNumber: number; // auto-increment sequence number
  createdAt?: string;
  updatedAt?: string;
}

export type PendingManagerRequestType = 'leave' | 'businessTrip' | 'postClock' | 'officialBusiness';

export interface PendingManagerItem {
  requestType: PendingManagerRequestType;
  data: LeaveRequest | BusinessTripRequest | PostClockRequest | OfficialBusinessRequest;
}

export interface CheckLeaveBalanceRes {
  sufficient: boolean,
  msg: string,
  remainingHours: number,
  requestedHours: number
}

export interface CheckSubstituteConflictRes {
  hasConflict: boolean,
  msg: string
}

export interface WorkingTimeConstants {
  timezone: string;
  workStart: { hour: number; minute: number };
  lunchStart: { hour: number; minute: number };
  lunchEnd: { hour: number; minute: number };
  workEnd: { hour: number; minute: number };
  standardHalfDayMinutes: number;
  morningMinutes: number;
  afternoonMinutes: number;
}

export interface AppConstants {
  workingTime: WorkingTimeConstants;
}

export enum UserLevel {
  ADMIN = 'admin',
  HR = 'hr',
  EMPLOYEE = 'employee',
  MANAGER = 'manager',
  DIRECTOR = 'director'
}

export interface AuthRequest {
  empID: string;
  password: string;
}

export interface RegisterRequest {
  empID: string;
  password: string;
}

export interface AuthResponse {
  error: boolean;
  message: string;
  data: {
    employee: User;
    token: string;
  };
}

export interface Conversation {
  id: number;
  user_id: number;
  title: string;
  created_at: string;
  updated_at: string;
}

export interface Message {
  id: number;
  conversation_id: number;
  content: string;
  role: 'user' | 'assistant';
  created_at: string;
  context_chunks?: ContextChunk[];
}

export interface ContextChunk {
  id: number;
  document_id: number;
  conversation_id: number;
  user_id: number;
  chunk_text: string;
  chunk_index: number;
  similarity: number;
  meta_data?: any;
}

export enum AIModel {
  OLLAMA = 'ollama/gpt-oss:20b',
  CHATGPT = 'openai/gpt-4o-mini',
  DEEPSEEK = 'deepseek/deepseek-chat',
  gpt4o = "openai/gpt-4o",
  gpt5nano = "openai/gpt-5-nano",
  gpt5mini = "openai/gpt-5-mini",
}

export interface AIRequest {
  message: string;
  conversation_id?: number;
  context_documents?: number[];
  model?: AIModel;
}

export interface AIResponse {
  response: string;
  conversation_id: number;
  sources?: string[];
  context_chunks?: ContextChunk[];
}

export interface Document {
  document_id: number;
  filename: string;
  original_name: string;
  chunks_count: number;
  file_size: number;
  mime_type: string;
  created_at: string;
}

export interface ChangePasswordRequest {
  currentPassword: string;
  newPassword: string;
}

export interface UpdateProfileRequest {
  description?: string;
}

export interface AttendanceRecord {
  _id?: string;
  cardID: string;
  empID?: string;
  employeeName?: string;
  department?: string;
  date: string;
  clockInTime?: string;
  clockInSource?: '打卡' | '補單' | '因公免刷卡' | '因公未登記';
  clockOutTime?: string;
  clockOutSource?: '打卡' | '補單' | '因公免刷卡' | '因公未登記';
  workDuration?: number; // in minutes
  status?: string; // Holiday status if applicable
  holidayName?: string; // Holiday name if applicable
  createdAt?: string;
  updatedAt?: string;
}

export interface AttendanceResponse {
  error: boolean;
  message: string;
  data: {
    date: string;
    count: number;
    records: AttendanceRecord[];
  };
}

export interface AttendanceSummary {
  totalEmployees: number;
  presentEmployees: number;
  absentEmployees: number;
  lateEmployees: number;
  averageWorkHours: number;
}

export interface PostClockRequestForm {
  date: string; // Date for the clock correction (clock-in date when clockType is 'in&out')
  time: string; // Time to be recorded (clock-in time when clockType is 'in&out')
  date2?: string; // Date for the clock-out correction when clockType is 'in&out'
  time2?: string; // Time for the clock-out correction when clockType is 'in&out'
  clockType: 'in' | 'out' | 'in&out'; // Clock in, out, or both
  reason: string;
  witness: string; // empID of the chosen witness
  supportingInfo?: File[]; // Array of files (jpg, png, doc, docx, pdf)
  rejectionReason?: string; // optional HR memo written when creating this request on the employee's behalf (hrMode)
}

export interface PostClockRequest {
  _id?: string; // MongoDB ID
  name: string; // from table employee
  department: string; // from table employee
  empID: string; // from table employee
  date: string; // Date for the clock correction (clock-in date when clockType is 'in&out')
  time: string; // Time to be recorded (clock-in time when clockType is 'in&out')
  date2?: string; // Date for the clock-out correction when clockType is 'in&out'
  time2?: string; // Time for the clock-out correction when clockType is 'in&out'
  clockType: 'in' | 'out' | 'in&out'; // Clock in, out, or both
  reason: string;
  supportingInfo?: string[]; // Array of file paths/URLs
  status: 'created' | 'approved' | 'rejected' | 'cancel';
  rejectionReason?: string;
  approvedBy?: string;
  approvedAt?: string;
  witness: string;
  witnessApproveStatus: ApproveStatus;
  witnessMemo?: string;
  witnessApproveAt?: string;
  manager?: string;
  managerApproveStatus: ApproveStatus;
  managerMemo?: string;
  managerApproveAt?: string;
  agent?: string; // empID of the HR/admin who created+approved this request on the employee's behalf
  sequenceNumber: number; // auto-increment sequence number
  createdAt?: string;
  updatedAt?: string;
}

// One registered trip day (登記上下班時間). clockIn/clockOut are independent; a missing
// side means "not clocked". `date` is absent on legacy entries (day implied by clockIn).
export interface BusinessTripClockTime {
  date?: string;
  clockIn?: string;
  clockOut?: string;
}

// Payload for PUT /businesstrip/:id/clock-times — date is the Taipei day 'YYYY-MM-DD'
export interface BusinessTripClockTimeRegistration {
  date: string;
  clockIn?: string;
  clockOut?: string;
}

export interface BusinessTripRequestForm {
  destination: string; // Destination location
  contactPerson?: string; // Contact person at the destination
  purpose: string; // Purpose of the trip
  tripStart: string; // Start date and time
  tripEnd: string; // End date and time
  transportation?: string; // Mode of transportation
  estimatedCost?: number; // Estimated cost
  notes?: string; // Additional notes
  supportingInfo?: File[]; // Array of files (jpg, png, doc, docx, pdf) - 相關資料
  rejectionReason?: string; // optional HR memo written when creating this request on the employee's behalf (hrMode)
}

export interface BusinessTripRequest {
  _id?: string; // MongoDB ID
  name: string; // from table employee
  department: string; // from table employee
  empID: string; // from table employee
  destination: string;
  contactPerson?: string;
  purpose: string;
  tripStart: string;
  tripEnd: string;
  transportation?: string;
  estimatedCost?: number;
  notes?: string;
  clockTimes?: BusinessTripClockTime[]; // Per-day clock-in/out registered by the employee (登記上下班時間)
  clockTimesRegistered?: boolean; // true = unregistered side counts as no punch; absent on legacy trips (attendance falls back to clockTimes / standard hours)
  supportingInfo?: string[]; // Array of file paths/URLs - 相關資料
  status: 'created' | 'approved' | 'rejected' | 'cancel';
  rejectionReason?: string;
  approvedBy?: string;
  approvedAt?: string;
  manager?: string;
  managerApproveStatus: ApproveStatus;
  managerMemo?: string;
  managerApproveAt?: string;
  agent?: string; // empID of the HR/admin who created+approved this request on the employee's behalf
  sequenceNumber: number; // auto-increment sequence number
  createdAt?: string;
  updatedAt?: string;
}

export interface OfficialBusinessRequestForm {
  empIDs: string[]; // Array of employee IDs (participants)
  licensePlate: string; // Vehicle license plate number
  startTime: string; // Departure time (ISO datetime)
  endTime?: string; // Return time (ISO datetime) - optional, can be filled in later
  purpose: string; // Purpose of the official business
  supportingInfo?: File[]; // Array of files (jpg, png, doc, docx, pdf) - 佐證資料
  rejectionReason?: string; // optional HR memo written when creating this request on the employee's behalf (hrMode)
}

export interface OfficialBusinessRequest {
  _id?: string; // MongoDB ID
  sequenceNumber: number; // auto-increment sequence number
  applicant: string; // empID of the request creator
  applicantName: string; // Name of the applicant
  empIDs: string[]; // Array of participant employee IDs
  participantNames: string[]; // Array of participant names
  licensePlate: string; // Vehicle license plate number
  startTime: string; // Departure time (ISO datetime)
  endTime?: string; // Return time (ISO datetime) - blank until the applicant fills it in
  purpose: string; // Purpose of the official business
  supportingInfo?: string[]; // Array of file paths/URLs - 佐證資料
  status: 'created' | 'approved' | 'rejected' | 'cancel';
  rejectionReason?: string; // Reason for rejection or cancellation
  approvedBy?: string; // empID of the approver/rejector/canceller, or 'system' (SYSTEM_APPROVER) when the system approved
  approvedAt?: string;
  department: string;
  manager?: string;
  managerApproveStatus: ApproveStatus;
  managerMemo?: string;
  managerApproveAt?: string;
  autoApproveDueAt?: string; // scheduled system approval of 人事審核 (manager approval + delay)
  autoApprovedAt?: string; // when the system approved 人事審核; kept after an HR override
  agent?: string; // empID of the HR/admin who created+approved this request on the employee's behalf
  createdAt?: string;
  updatedAt?: string;
}

export interface LeaveAdjustment {
  _id?: string;
  empID: string;
  name: string;
  department: string;
  leaveType: string;
  minutes: number; // Can be negative to increase remaining leave, or positive to decrease
  reason: string;
  effectiveDate?: string;
  expiryDate?: string;
  createdBy: string;
  createdByDesc: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface Variable {
  _id?: string;
  section: string; // Section name (e.g., 'jobType', 'department')
  code: string; // Primary code (e.g., '01', '02')
  code2?: string; // Secondary code (optional)
  description: string; // Human-readable description (e.g., '董事長')
  memo?: string; // Additional notes (optional)
  isActive: boolean; // Enable/disable flag
  createdAt?: string;
  updatedAt?: string;
}