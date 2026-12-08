import axios, { AxiosResponse } from 'axios';
import { AuthRequest, RegisterRequest, AuthResponse, Conversation, Message, AIRequest, AIResponse, AIModel, ChangePasswordRequest, UpdateProfileRequest, User, Document, AttendanceResponse, Employee, LeaveRequestForm, LeaveRequest, PostClockRequestForm, PostClockRequest, BusinessTripRequestForm, BusinessTripRequest, BusinessTripClockTimeRegistration, OfficialBusinessRequestForm, OfficialBusinessRequest, LeaveAdjustment, Variable, CheckLeaveBalanceRes, CheckSubstituteConflictRes, PendingManagerItem, AppConstants } from '../types';
import { toast } from 'react-toastify';

const API_BASE_URL = ""
// const API_BASE_URL = "http://localhost:3000";
// const API_BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost:8002';

export const api = axios.create({
  baseURL: `${API_BASE_URL}/api`,
  headers: {
    'Content-Type': 'application/json',
  },
});

api.interceptors.request.use((config) => {
  if (config.baseURL?.indexOf("http://localhost:3000") != -1 ) console.log(`%c listening to Dev server now! `, 'background: rgb(162, 40, 187); color: white; font-weight: bold; padding: 4px 8px; border-radius: 4px; font-size: 30px;');
  const token = localStorage.getItem('auth_token');
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

api.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response?.status === 401) {
      localStorage.removeItem('auth_token');
      if (!window.location.href.includes("/login")) {
        toast.error("登入逾時，請重新登入。")
        window.location.href = '/login';
      }
    }
    return Promise.reject(error);
  }
);

export const authAPI = {
  login: (credentials: AuthRequest): Promise<AxiosResponse<AuthResponse>> =>
    api.post('/auth/login', credentials),

  register: (userData: RegisterRequest): Promise<AxiosResponse<AuthResponse>> =>
    api.post('/auth/register', userData),

  getMe: () => api.get('/auth/me'),

  getMeWithSensitive: (password: string, employee_id?: string) => api.post('/auth/profile/sensitive', { password, employee_id }),

  verify: () => api.post('/auth/verify'),

  changePassword: (passwordData: ChangePasswordRequest): Promise<AxiosResponse<{ message: string }>> =>
    api.post('/auth/change-password', passwordData),

  updateProfile: (profileData: UpdateProfileRequest): Promise<AxiosResponse<{ data: { employee: User }, message: string }>> =>
    api.put('/auth/profile', profileData),
};



// Create a separate axios instance for AI service endpoints with proper JWT handling
const aiServiceAPI = axios.create({
  baseURL: API_BASE_URL + 'models',
  headers: {
    'Content-Type': 'application/json',
  },
});

aiServiceAPI.interceptors.request.use((config) => {
  const token = localStorage.getItem('auth_token');
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

aiServiceAPI.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response?.status === 401) {
      localStorage.removeItem('auth_token');
      if (!window.location.href.includes("/login")) {
        toast.error("登入逾時，請重新登入。")
        window.location.href = '/login';
      }
    }
    return Promise.reject(error);
  }
);

export const conversationAPI = {
  getConversations: (): Promise<AxiosResponse<Conversation[]>> => {
    return aiServiceAPI.get('/conversations').then(response => {
      return {
        ...response,
        data: response.data.conversations || []
      };
    });
  },

  createConversation: (title?: string): Promise<AxiosResponse<Conversation>> => {
    return aiServiceAPI.post('/conversations', { title }).then(response => {
      const conversationData = response.data;
      return {
        ...response,
        data: {
          id: conversationData.conversation_id,
          user_id: 0, // Will be filled by backend
          title: conversationData.title || title || 'New Conversation',
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString()
        }
      };
    });
  },

  getConversation: (id: number): Promise<AxiosResponse<Conversation>> =>
    api.get(`/conversations/${id}`), // Keep this in backend for now

  updateConversation: (id: number, title: string): Promise<AxiosResponse<{ message: string }>> =>
    api.put(`/conversations/${id}`, { title }), // Keep this in backend for now

  deleteConversation: (id: number): Promise<AxiosResponse<{ message: string }>> =>
    api.delete(`/conversations/${id}`), // Keep this in backend for now

  getMessages: (conversationId: number): Promise<AxiosResponse<Message[]>> => {
    return aiServiceAPI.get(`/conversations/${conversationId}/messages`).then(response => {
      const messagesData = response.data;
      return {
        ...response,
        data: messagesData.messages?.map((msg: any, index: number) => ({
          id: index + 1, // AI service doesn't return message IDs
          conversation_id: conversationId,
          content: msg.content,
          role: msg.role,
          context_chunks: msg.context_chunks || undefined,
          created_at: msg.created_at
        })) || []
      };
    });
  },
};

export const aiAPI = {
  sendMessage: (request: AIRequest): Promise<AxiosResponse<AIResponse>> => {
    // Convert frontend request to AI service format
    const aiServiceRequest = {
      conversation_id: request.conversation_id,
      messages: [
        { role: "user", content: request.message }
      ],
      model: request.model || AIModel.OLLAMA,
      use_rag: true,
      top_k: 5,
      similarity_threshold: 0.1
    };

    return aiServiceAPI.post('/chat', aiServiceRequest).then(response => {
      // Transform AI service response to match frontend interface
      const aiServiceResponse = response.data;
      return {
        ...response,
        data: {
          response: aiServiceResponse.response,
          conversation_id: aiServiceResponse.conversation_id || request.conversation_id || 0,
          sources: aiServiceResponse.context_chunks?.map((chunk: any) => chunk.chunk_text) || [],
          context_chunks: aiServiceResponse.context_chunks || []
        }
      };
    });
  },

  checkHealth: () => aiServiceAPI.get('/health'),

  checkAllModelsHealth: (): Promise<AxiosResponse<Record<AIModel, boolean>>> => {
    return aiServiceAPI.get('/health').then(response => {
      const healthData = response.data;
      const modelHealth: Record<AIModel, boolean> = {
        [AIModel.OLLAMA]: healthData.services?.ollama?.status === 'healthy',
        [AIModel.CHATGPT]: healthData.services?.openai?.status === 'healthy',
        [AIModel.gpt4o]: healthData.services?.openai?.status === 'healthy',
        [AIModel.gpt5nano]: healthData.services?.openai?.status === 'healthy',
        [AIModel.gpt5mini]: healthData.services?.openai?.status === 'healthy',
        [AIModel.DEEPSEEK]: healthData.services?.deepseek?.status === 'healthy'
      };

      return {
        ...response,
        data: modelHealth
      };
    });
  },
};

export const documentAPI = {
  uploadDocument: (conversationId: number, file: File): Promise<AxiosResponse<Document>> => {
    const formData = new FormData();
    formData.append('file', file);
    return aiServiceAPI.post(`/documents/upload/${conversationId}`, formData, {
      headers: {
        'Content-Type': 'multipart/form-data',
      },
    });
  },

  listDocuments: (conversationId: number): Promise<AxiosResponse<Document[]>> =>
    aiServiceAPI.get(`/documents/${conversationId}/list`),

  deleteDocument: (documentId: number): Promise<AxiosResponse<{ message: string }>> =>
    aiServiceAPI.delete(`/documents/${documentId}`),

  downloadDocument: (documentId: number): Promise<AxiosResponse<Blob>> =>
    aiServiceAPI.get(`/documents/${documentId}/download`, {
      responseType: 'blob',
    }),
};

export const attendanceAPI = {
  scanNow: (): Promise<AxiosResponse<{ error: boolean, message: string, data: { processed: number, updated: number, imported: number; } }>> => api.post(`/attendance/scan/now`),

  // Import attendance data for a specific date (admin/hr only)
  importByDate: (date: string): Promise<AxiosResponse<{ imported: number; errors: string[] }>> =>
    api.post(`/attendance/import/${date}`),

  // Get attendance records for a specific date
  getByDate: (date: string): Promise<AxiosResponse<AttendanceResponse>> =>
    api.get(`/attendance/date/${date}`),

  // Get attendance records for a date range
  getByDateRange: (startDate: string, endDate: string): Promise<AxiosResponse<AttendanceResponse>> =>
    api.get(`/attendance/daterange?startDate=${startDate}&endDate=${endDate}`),

  // Get my attendance records
  getMyAttendance: (startDate: string, endDate: string): Promise<AxiosResponse<AttendanceResponse>> =>
    api.get(`/attendance/my?startDate=${startDate}&endDate=${endDate}`),

  // Get attendance records for an employee (admin/hr only)
  getEmployeeAttendance: (empID: string, startDate: string, endDate: string): Promise<AxiosResponse<AttendanceResponse>> =>
    api.get(`/attendance/employee/${empID}?startDate=${startDate}&endDate=${endDate}`),

  // Recreate an employee's whole attendance history from hireDate to today (admin/hr only)
  recreateEmployeeAttendance: (empID: string): Promise<AxiosResponse<{ error: boolean, message: string, data: { empID: string, startDate: string, endDate: string, checkedDays: number, createdCount: number, scannedFiles: number, importedRecords: number, errors: string[] } }>> =>
    api.post(`/attendance/employee/${empID}/recreate`)
};

export const employeeAPI = {
  // Get all employees (with pagination)
  getAll: (page: number = 1, limit: number = 20, department?: string): Promise<AxiosResponse<{ error: boolean, message: string, data: { employees: Employee[], total: number, pages: number } }>> =>
    api.get(`/employees?page=${page}&limit=${limit}${department ? `&department=${department}` : ''}`),

  // Search employees
  search: (query: string): Promise<AxiosResponse<{ error: boolean, message: string, data: { employees: Employee[] } }>> =>
    api.get(`/employees/search?q=${encodeURIComponent(query)}`),

  // Get single employee
  getById: (id: string): Promise<AxiosResponse<{ error: boolean, message: string, data: { employee: Employee } }>> =>
    api.get(`/employees/${id}`),

  // Get single employee by empID
  getByEmpID: (id: string): Promise<AxiosResponse<{ error: boolean, message: string, data: { employee: Employee } }>> =>
    api.get(`/employees/empid/${id}`),

  // Get employee name
  getNameById: (id: string): Promise<string> => { return employeeAPI.getByEmpID(id).then(res => { return res.data.data.employee.name ?? "" }) },

  // Create employee (HR/Admin only)
  create: (employeeData: Partial<Employee>): Promise<AxiosResponse<{ error: boolean, message: string, data: { employee: Employee } }>> =>
    api.post('/employees', employeeData),

  // Update employee (HR/Admin only)
  update: (id: string, employeeData: Partial<Employee>): Promise<AxiosResponse<{ error: boolean, message: string, data: { employee: Employee } }>> =>
    api.put(`/employees/${id}`, employeeData),

  // Reset employee password (Admin only)
  resetPassword: (id: string, newPassword: string): Promise<AxiosResponse<{ error: boolean, message: string }>> =>
    api.put(`/employees/${id}/reset-password`, { newPassword }),

  // Delete/deactivate employee (Admin only)
  delete: (id: string): Promise<AxiosResponse<{ error: boolean, message: string }>> =>
    api.delete(`/employees/${id}`)
};

export const leaveAPI = {
  // Create leave request. Pass empID to create on behalf of another employee (HR/admin only).
  create: (leaveData: LeaveRequestForm, empID?: string): Promise<AxiosResponse<{ error: boolean, message: string, data: LeaveRequest }>> => {
    const formData = new FormData();
    formData.append('leaveType', leaveData.leaveType);
    formData.append('substitute', leaveData.substitute);
    formData.append('reason', leaveData.reason);
    formData.append('leaveStart', leaveData.leaveStart);
    formData.append('leaveEnd', leaveData.leaveEnd);
    if (empID) formData.append('empID', empID);
    if (leaveData.rejectionReason) formData.append('rejectionReason', leaveData.rejectionReason);

    if (leaveData.supportingInfo && leaveData.supportingInfo.length > 0) {
      leaveData.supportingInfo.forEach((file) => {
        formData.append('supportingInfo', file);
      });
    }

    return api.post('/leave/create', formData, {
      headers: {
        'Content-Type': 'multipart/form-data',
      },
    });
  },

  // Get my leave requests
  getMy: (): Promise<AxiosResponse<{ error: boolean, message: string, data: LeaveRequest[] }>> =>
    api.get('/leave/my'),

  // Get all leave requests (HR/Admin only)
  getAll: (status?: string): Promise<AxiosResponse<{ error: boolean, message: string, data: LeaveRequest[] }>> =>
    api.get(`/leave/all${status ? `?status=${status}` : ''}`),

  // Get leave request by ID
  getById: (id: string): Promise<AxiosResponse<{ error: boolean, message: string, data: LeaveRequest }>> =>
    api.get(`/leave/${id}`),

  // Get leave request by sequence number
  getBySequenceNumber: (sequenceNumber: number): Promise<AxiosResponse<{ error: boolean, message: string, data: LeaveRequest }>> =>
    api.get(`/leave/sequence/${sequenceNumber}`),

  // Approve leave request (HR/Admin only)
  approve: (id: string, reason: string, files?: File[]): Promise<AxiosResponse<{ error: boolean, message: string, data: LeaveRequest }>> => {
    if (files && files.length > 0) {
      const formData = new FormData();
      formData.append('reason', reason);
      files.forEach(file => formData.append('files', file));
      return api.put(`/leave/${id}/approve`, formData, {
        headers: { 'Content-Type': 'multipart/form-data' }
      });
    }
    return api.put(`/leave/${id}/approve`, { reason });
  },

  // Reject leave request (HR/Admin only)
  reject: (id: string, reason: string, files?: File[]): Promise<AxiosResponse<{ error: boolean, message: string, data: LeaveRequest }>> => {
    if (files && files.length > 0) {
      const formData = new FormData();
      formData.append('reason', reason);
      files.forEach(file => formData.append('files', file));
      return api.put(`/leave/${id}/reject`, formData, {
        headers: { 'Content-Type': 'multipart/form-data' }
      });
    }
    return api.put(`/leave/${id}/reject`, { reason });
  },

  // Cancel leave request
  cancel: (id: string, reason?: string): Promise<AxiosResponse<{ error: boolean, message: string, data: LeaveRequest }>> =>
    api.put(`/leave/${id}/cancel`, reason ? { reason } : {}),

  // Get cancelled leave requests (HR/Admin only)
  getCancelled: (employeeID?: string): Promise<AxiosResponse<{ error: boolean, message: string, data: LeaveRequest[] }>> =>
    api.get(`/leave/cancelled/all${employeeID ? `?employeeID=${employeeID}` : ''}`),

  // Query leave requests by time range and filters
  query: (queryParams: {
    timeStart: string;
    timeEnd: string;
    leaveType?: string;
    status?: string;
  }): Promise<AxiosResponse<{ error: boolean, message: string, data: LeaveRequest[] }>> =>
    api.post('/leave/query', queryParams),

  checkLeaveBalance: (queryParams: {
    timeStart: string;
    timeEnd: string;
    leaveType: string;
  }, employeeID: string): Promise<AxiosResponse<{ error: boolean, message: string, data: CheckLeaveBalanceRes }>> => api.post(`/leave/check-balance/${employeeID}`, queryParams),

  checkSubstituteConflict: (queryParams: {
    leaveStart: string;
    leaveEnd: string;
  }, employeeID: string): Promise<AxiosResponse<{ error: boolean, message: string, data: CheckSubstituteConflictRes }>> => api.post(`/leave/check-substitute-conflict/${employeeID}`, queryParams),

  // Get leave requests pending my substitute review
  getPendingSubstitute: (): Promise<AxiosResponse<{ error: boolean, message: string, data: LeaveRequest[] }>> =>
    api.get('/leave/pending/substitute'),

  // Get leave requests where I'm the substitute, optionally filtered by my own
  // substituteApproveStatus decision (pending/approved/rejected; omit for all)
  getSubstituteLeaveRequests: (status?: 'pending' | 'approved' | 'rejected'): Promise<AxiosResponse<{ error: boolean, message: string, data: LeaveRequest[] }>> =>
    api.get('/leave/substitute', { params: status ? { status } : undefined }),

  // Get leave requests pending my department's manager review
  getPendingManager: (): Promise<AxiosResponse<{ error: boolean, message: string, data: LeaveRequest[] }>> =>
    api.get('/leave/pending/manager'),

  // Substitute approves the leave request
  substituteApprove: (id: string, memo?: string): Promise<AxiosResponse<{ error: boolean, message: string, data: LeaveRequest }>> =>
    api.put(`/leave/${id}/substitute-approve`, { memo }),

  // Substitute rejects the leave request
  substituteReject: (id: string, reason: string): Promise<AxiosResponse<{ error: boolean, message: string, data: LeaveRequest }>> =>
    api.put(`/leave/${id}/substitute-reject`, { reason }),

  // Manager approves the leave request
  managerApprove: (id: string, memo?: string): Promise<AxiosResponse<{ error: boolean, message: string, data: LeaveRequest }>> =>
    api.put(`/leave/${id}/manager-approve`, { memo }),

  // Manager rejects the leave request
  managerReject: (id: string, reason: string): Promise<AxiosResponse<{ error: boolean, message: string, data: LeaveRequest }>> =>
    api.put(`/leave/${id}/manager-reject`, { reason }),

  // Append supporting files to an existing leave request, regardless of status (HR/Admin only)
  addSupportingInfo: (id: string, files: File[]): Promise<AxiosResponse<{ error: boolean, message: string, data: LeaveRequest }>> => {
    const formData = new FormData();
    files.forEach(file => formData.append('files', file));
    return api.put(`/leave/${id}/supporting-info`, formData, {
      headers: { 'Content-Type': 'multipart/form-data' }
    });
  },

  // Remove a single supporting file from an existing leave request (HR/Admin only)
  removeSupportingInfo: (id: string, filePath: string): Promise<AxiosResponse<{ error: boolean, message: string, data: LeaveRequest }>> =>
    api.delete(`/leave/${id}/supporting-info`, { data: { filePath } })

};

// Convenience functions for leave operations
export const createLeaveRequest = leaveAPI.create;
export const getMyLeaveRequests = leaveAPI.getMy;
export const getAllLeaveRequests = leaveAPI.getAll;
export const getLeaveRequestById = leaveAPI.getById;
export const approveLeaveRequest = leaveAPI.approve;
export const rejectLeaveRequest = leaveAPI.reject;
export const cancelLeaveRequest = leaveAPI.cancel;
export const getCancelledLeaveRequests = leaveAPI.getCancelled;
export const queryLeaveRequests = leaveAPI.query;

export const leaveAdjustmentAPI = {
  // Create leave adjustment (HR/Admin only)
  create: (adjustmentData: {
    empID: string;
    leaveType: string;
    minutes: number;
    reason: string;
    effectiveDate: string;
    expiryDate?: string;
  }): Promise<AxiosResponse<{ error: boolean, message: string, data: LeaveAdjustment }>> =>
    api.post('/leave-adjustments', adjustmentData),

  // Get adjustments for a specific employee
  getByEmployee: (empID: string, leaveType?: string): Promise<AxiosResponse<{ error: boolean, message: string, data: LeaveAdjustment[] }>> =>
    api.get(`/leave-adjustments/employee/${empID}${leaveType ? `?leaveType=${leaveType}` : ''}`),

  // Get all leave adjustments (HR/Admin only)
  getAll: (): Promise<AxiosResponse<{ error: boolean, message: string, data: LeaveAdjustment[] }>> =>
    api.get('/leave-adjustments/all'),

  // Delete a leave adjustment (HR/Admin only)
  delete: (id: string): Promise<AxiosResponse<{ error: boolean, message: string, data: null }>> =>
    api.delete(`/leave-adjustments/${id}`)
};

export const postClockAPI = {
  // Create postclock request. Pass empID to create on behalf of another employee (HR/admin only).
  create: (postClockData: PostClockRequestForm, empID?: string): Promise<AxiosResponse<{ error: boolean, message: string, data: PostClockRequest }>> => {
    const formData = new FormData();
    formData.append('date', postClockData.date);
    formData.append('time', postClockData.time);
    if (postClockData.date2) formData.append('date2', postClockData.date2);
    if (postClockData.time2) formData.append('time2', postClockData.time2);
    formData.append('clockType', postClockData.clockType);
    formData.append('reason', postClockData.reason);
    formData.append('witness', postClockData.witness);
    if (empID) formData.append('empID', empID);
    if (postClockData.rejectionReason) formData.append('rejectionReason', postClockData.rejectionReason);

    if (postClockData.supportingInfo && postClockData.supportingInfo.length > 0) {
      postClockData.supportingInfo.forEach((file) => {
        formData.append('supportingInfo', file);
      });
    }

    return api.post('/postclock/create', formData, {
      headers: {
        'Content-Type': 'multipart/form-data',
      },
    });
  },

  // Get my postclock requests
  getMy: (): Promise<AxiosResponse<{ error: boolean, message: string, data: PostClockRequest[] }>> =>
    api.get('/postclock/my'),

  // Get all postclock requests (HR/Admin only)
  getAll: (status?: string): Promise<AxiosResponse<{ error: boolean, message: string, data: PostClockRequest[] }>> =>
    api.get(`/postclock/all${status ? `?status=${status}` : ''}`),

  // Get postclock request by ID
  getById: (id: string): Promise<AxiosResponse<{ error: boolean, message: string, data: PostClockRequest }>> =>
    api.get(`/postclock/${id}`),

  // Get postclock request by sequence number
  getBySequenceNumber: (sequenceNumber: number): Promise<AxiosResponse<{ error: boolean, message: string, data: PostClockRequest }>> =>
    api.get(`/postclock/sequence/${sequenceNumber}`),

  // Approve postclock request (HR/Admin only)
  approve: (id: string, files?: File[]): Promise<AxiosResponse<{ error: boolean, message: string, data: PostClockRequest }>> => {
    if (files && files.length > 0) {
      const formData = new FormData();
      files.forEach(file => formData.append('files', file));
      return api.put(`/postclock/${id}/approve`, formData, {
        headers: { 'Content-Type': 'multipart/form-data' }
      });
    }
    return api.put(`/postclock/${id}/approve`);
  },

  // Reject postclock request (HR/Admin only)
  reject: (id: string, reason: string, files?: File[]): Promise<AxiosResponse<{ error: boolean, message: string, data: PostClockRequest }>> => {
    if (files && files.length > 0) {
      const formData = new FormData();
      formData.append('reason', reason);
      files.forEach(file => formData.append('files', file));
      return api.put(`/postclock/${id}/reject`, formData, {
        headers: { 'Content-Type': 'multipart/form-data' }
      });
    }
    return api.put(`/postclock/${id}/reject`, { reason });
  },

  // Cancel postclock request
  cancel: (id: string, reason?: string): Promise<AxiosResponse<{ error: boolean, message: string, data: PostClockRequest }>> =>
    api.put(`/postclock/${id}/cancel`, reason ? { reason } : {}),

  // Get cancelled postclock requests (HR/Admin only)
  getCancelled: (employeeID?: string): Promise<AxiosResponse<{ error: boolean, message: string, data: PostClockRequest[] }>> =>
    api.get(`/postclock/cancelled/all${employeeID ? `?employeeID=${employeeID}` : ''}`),

  // Get postclock requests pending my department's manager review
  getPendingManager: (): Promise<AxiosResponse<{ error: boolean, message: string, data: PostClockRequest[] }>> =>
    api.get('/postclock/pending/manager'),

  // Manager approves the postclock request
  managerApprove: (id: string, memo?: string): Promise<AxiosResponse<{ error: boolean, message: string, data: PostClockRequest }>> =>
    api.put(`/postclock/${id}/manager-approve`, { memo }),

  // Manager rejects the postclock request
  managerReject: (id: string, reason: string): Promise<AxiosResponse<{ error: boolean, message: string, data: PostClockRequest }>> =>
    api.put(`/postclock/${id}/manager-reject`, { reason }),

  // Get postclock requests pending my witness review
  getPendingWitness: (): Promise<AxiosResponse<{ error: boolean, message: string, data: PostClockRequest[] }>> =>
    api.get('/postclock/pending/witness'),

  // Witness approves the postclock request
  witnessApprove: (id: string, memo?: string): Promise<AxiosResponse<{ error: boolean, message: string, data: PostClockRequest }>> =>
    api.put(`/postclock/${id}/witness-approve`, { memo }),

  // Witness rejects the postclock request
  witnessReject: (id: string, reason: string): Promise<AxiosResponse<{ error: boolean, message: string, data: PostClockRequest }>> =>
    api.put(`/postclock/${id}/witness-reject`, { reason }),

  // Append supporting files to an existing postclock request, regardless of status (HR/Admin only)
  addSupportingInfo: (id: string, files: File[]): Promise<AxiosResponse<{ error: boolean, message: string, data: PostClockRequest }>> => {
    const formData = new FormData();
    files.forEach(file => formData.append('files', file));
    return api.put(`/postclock/${id}/supporting-info`, formData, {
      headers: { 'Content-Type': 'multipart/form-data' }
    });
  },

  // Remove a single supporting file from an existing postclock request (HR/Admin only)
  removeSupportingInfo: (id: string, filePath: string): Promise<AxiosResponse<{ error: boolean, message: string, data: PostClockRequest }>> =>
    api.delete(`/postclock/${id}/supporting-info`, { data: { filePath } })
};

// Convenience functions for postclock operations
export const createPostClockRequest = postClockAPI.create;
export const getMyPostClockRequests = postClockAPI.getMy;
export const getAllPostClockRequests = postClockAPI.getAll;
export const getPostClockRequestById = postClockAPI.getById;
export const approvePostClockRequest = postClockAPI.approve;
export const rejectPostClockRequest = postClockAPI.reject;
export const cancelPostClockRequest = postClockAPI.cancel;
export const getCancelledPostClockRequests = postClockAPI.getCancelled;

export const businessTripAPI = {
  // Create business trip request. Pass empID to create on behalf of another employee (HR/admin only).
  create: (businessTripData: BusinessTripRequestForm, empID?: string): Promise<AxiosResponse<{ error: boolean, message: string, data: BusinessTripRequest }>> => {
    const formData = new FormData();
    formData.append('destination', businessTripData.destination);
    if (businessTripData.contactPerson) formData.append('contactPerson', businessTripData.contactPerson);
    formData.append('purpose', businessTripData.purpose);
    formData.append('tripStart', businessTripData.tripStart);
    formData.append('tripEnd', businessTripData.tripEnd);
    if (empID) formData.append('empID', empID);
    if (businessTripData.rejectionReason) formData.append('rejectionReason', businessTripData.rejectionReason);

    if (businessTripData.transportation) {
      formData.append('transportation', businessTripData.transportation);
    }
    if (businessTripData.estimatedCost !== undefined) {
      formData.append('estimatedCost', businessTripData.estimatedCost.toString());
    }
    if (businessTripData.notes) {
      formData.append('notes', businessTripData.notes);
    }
    if (businessTripData.supportingInfo && businessTripData.supportingInfo.length > 0) {
      businessTripData.supportingInfo.forEach((file) => {
        formData.append('supportingInfo', file);
      });
    }

    return api.post('/businesstrip/create', formData, {
      headers: {
        'Content-Type': 'multipart/form-data',
      },
    });
  },

  // Get my business trip requests
  getMy: (): Promise<AxiosResponse<{ error: boolean, message: string, data: BusinessTripRequest[] }>> =>
    api.get('/businesstrip/my'),

  // Get all business trip requests (HR/Admin only)
  getAll: (status?: string): Promise<AxiosResponse<{ error: boolean, message: string, data: BusinessTripRequest[] }>> =>
    api.get(`/businesstrip/all${status ? `?status=${status}` : ''}`),

  // Get business trip request by ID
  getById: (id: string): Promise<AxiosResponse<{ error: boolean, message: string, data: BusinessTripRequest }>> =>
    api.get(`/businesstrip/${id}`),

  // Get business trip request by sequence number
  getBySequenceNumber: (sequenceNumber: number): Promise<AxiosResponse<{ error: boolean, message: string, data: BusinessTripRequest }>> =>
    api.get(`/businesstrip/sequence/${sequenceNumber}`),

  // Approve business trip request (HR/Admin only)
  approve: (id: string, files?: File[]): Promise<AxiosResponse<{ error: boolean, message: string, data: BusinessTripRequest }>> => {
    if (files && files.length > 0) {
      const formData = new FormData();
      files.forEach(file => formData.append('files', file));
      return api.put(`/businesstrip/${id}/approve`, formData, {
        headers: { 'Content-Type': 'multipart/form-data' }
      });
    }
    return api.put(`/businesstrip/${id}/approve`);
  },

  // Reject business trip request (HR/Admin only)
  reject: (id: string, reason: string, files?: File[]): Promise<AxiosResponse<{ error: boolean, message: string, data: BusinessTripRequest }>> => {
    if (files && files.length > 0) {
      const formData = new FormData();
      formData.append('reason', reason);
      files.forEach(file => formData.append('files', file));
      return api.put(`/businesstrip/${id}/reject`, formData, {
        headers: { 'Content-Type': 'multipart/form-data' }
      });
    }
    return api.put(`/businesstrip/${id}/reject`, { reason });
  },

  // Cancel business trip request
  cancel: (id: string, reason?: string): Promise<AxiosResponse<{ error: boolean, message: string, data: BusinessTripRequest }>> =>
    api.put(`/businesstrip/${id}/cancel`, reason ? { reason } : {}),

  // 登記上下班時間: replace the trip's registered clock-in/out days (applicant only, any status except rejected/cancelled)
  updateClockTimes: (id: string, clockTimes: BusinessTripClockTimeRegistration[]): Promise<AxiosResponse<{ error: boolean, message: string, data: BusinessTripRequest }>> =>
    api.put(`/businesstrip/${id}/clock-times`, { clockTimes }),

  // Get cancelled business trip requests (HR/Admin only)
  getCancelled: (employeeID?: string): Promise<AxiosResponse<{ error: boolean, message: string, data: BusinessTripRequest[] }>> =>
    api.get(`/businesstrip/cancelled/all${employeeID ? `?employeeID=${employeeID}` : ''}`),

  // Get business trip requests pending my department's manager review
  getPendingManager: (): Promise<AxiosResponse<{ error: boolean, message: string, data: BusinessTripRequest[] }>> =>
    api.get('/businesstrip/pending/manager'),

  // Manager approves the business trip request
  managerApprove: (id: string, memo?: string): Promise<AxiosResponse<{ error: boolean, message: string, data: BusinessTripRequest }>> =>
    api.put(`/businesstrip/${id}/manager-approve`, { memo }),

  // Manager rejects the business trip request
  managerReject: (id: string, reason: string): Promise<AxiosResponse<{ error: boolean, message: string, data: BusinessTripRequest }>> =>
    api.put(`/businesstrip/${id}/manager-reject`, { reason }),

  // Append supporting files to an existing business trip request, regardless of status (HR/Admin only)
  addSupportingInfo: (id: string, files: File[]): Promise<AxiosResponse<{ error: boolean, message: string, data: BusinessTripRequest }>> => {
    const formData = new FormData();
    files.forEach(file => formData.append('files', file));
    return api.put(`/businesstrip/${id}/supporting-info`, formData, {
      headers: { 'Content-Type': 'multipart/form-data' }
    });
  },

  // Remove a single supporting file from an existing business trip request (HR/Admin only)
  removeSupportingInfo: (id: string, filePath: string): Promise<AxiosResponse<{ error: boolean, message: string, data: BusinessTripRequest }>> =>
    api.delete(`/businesstrip/${id}/supporting-info`, { data: { filePath } })
};

// Convenience functions for business trip operations
export const createBusinessTripRequest = businessTripAPI.create;
export const getMyBusinessTripRequests = businessTripAPI.getMy;
export const getAllBusinessTripRequests = businessTripAPI.getAll;
export const getBusinessTripRequestById = businessTripAPI.getById;
export const approveBusinessTripRequest = businessTripAPI.approve;
export const rejectBusinessTripRequest = businessTripAPI.reject;
export const cancelBusinessTripRequest = businessTripAPI.cancel;
export const getCancelledBusinessTripRequests = businessTripAPI.getCancelled;

export const officialBusinessAPI = {
  // Create official business request. Pass isAgentCreate when creating on another
  // employee's behalf (hrMode) so the backend can record the acting HR/admin as `agent`.
  create: (officialBusinessData: OfficialBusinessRequestForm, isAgentCreate?: boolean): Promise<AxiosResponse<{ error: boolean, message: string, data: OfficialBusinessRequest }>> => {
    const formData = new FormData();
    formData.append('empIDs', JSON.stringify(officialBusinessData.empIDs));
    formData.append('licensePlate', officialBusinessData.licensePlate);
    formData.append('startTime', officialBusinessData.startTime);
    if (officialBusinessData.endTime) {
      formData.append('endTime', officialBusinessData.endTime);
    }
    formData.append('purpose', officialBusinessData.purpose);
    if (isAgentCreate) {
      formData.append('agentMode', 'true');
      if (officialBusinessData.rejectionReason) formData.append('rejectionReason', officialBusinessData.rejectionReason);
    }

    if (officialBusinessData.supportingInfo && officialBusinessData.supportingInfo.length > 0) {
      officialBusinessData.supportingInfo.forEach((file) => {
        formData.append('supportingInfo', file);
      });
    }

    return api.post('/officialbusiness/create', formData, {
      headers: {
        'Content-Type': 'multipart/form-data',
      },
    });
  },

  // Get my official business requests
  getMy: (): Promise<AxiosResponse<{ error: boolean, message: string, data: OfficialBusinessRequest[] }>> =>
    api.get('/officialbusiness/my'),

  // Get all official business requests (HR/Admin only)
  getAll: (status?: string): Promise<AxiosResponse<{ error: boolean, message: string, data: OfficialBusinessRequest[] }>> =>
    api.get(`/officialbusiness/all${status ? `?status=${status}` : ''}`),

  // Requests whose 人事審核 the system auto-approved, including HR-overridden ones (HR/Admin only)
  getSystemApproved: (): Promise<AxiosResponse<{ error: boolean, message: string, data: OfficialBusinessRequest[] }>> =>
    api.get('/officialbusiness/system-approved'),

  // 審核中心 badge: system approvals this HR/Admin hasn't seen yet (and nobody overrode)
  getUnseenSystemApprovedCount: (): Promise<AxiosResponse<{ error: boolean, message: string, data: { count: number } }>> =>
    api.get('/officialbusiness/system-approved/unseen-count'),

  // Mark system approvals up to seenAt (the newest autoApprovedAt loaded) as seen
  markSystemApprovedSeen: (seenAt: string): Promise<AxiosResponse<{ error: boolean, message: string }>> =>
    api.post('/officialbusiness/system-approved/seen', { seenAt }),

  // Get official business request by ID
  getById: (id: string): Promise<AxiosResponse<{ error: boolean, message: string, data: OfficialBusinessRequest }>> =>
    api.get(`/officialbusiness/${id}`),

  // Get official business request by sequence number
  getBySequenceNumber: (sequenceNumber: number): Promise<AxiosResponse<{ error: boolean, message: string, data: OfficialBusinessRequest }>> =>
    api.get(`/officialbusiness/sequence/${sequenceNumber}`),

  // Update the return time (endTime) of a pending request (applicant only)
  updateEndTime: (id: string, endTime: string): Promise<AxiosResponse<{ error: boolean, message: string, data: OfficialBusinessRequest }>> =>
    api.put(`/officialbusiness/${id}/endtime`, { endTime }),

  // Approve official business request (HR/Admin only)
  approve: (id: string, files?: File[]): Promise<AxiosResponse<{ error: boolean, message: string, data: OfficialBusinessRequest }>> => {
    if (files && files.length > 0) {
      const formData = new FormData();
      files.forEach(file => formData.append('files', file));
      return api.put(`/officialbusiness/${id}/approve`, formData, {
        headers: { 'Content-Type': 'multipart/form-data' }
      });
    }
    return api.put(`/officialbusiness/${id}/approve`);
  },

  // Reject official business request (HR/Admin only)
  reject: (id: string, reason: string, files?: File[]): Promise<AxiosResponse<{ error: boolean, message: string, data: OfficialBusinessRequest }>> => {
    if (files && files.length > 0) {
      const formData = new FormData();
      formData.append('reason', reason);
      files.forEach(file => formData.append('files', file));
      return api.put(`/officialbusiness/${id}/reject`, formData, {
        headers: { 'Content-Type': 'multipart/form-data' }
      });
    }
    return api.put(`/officialbusiness/${id}/reject`, { reason });
  },

  // Cancel official business request
  cancel: (id: string, reason?: string): Promise<AxiosResponse<{ error: boolean, message: string, data: OfficialBusinessRequest }>> =>
    api.put(`/officialbusiness/${id}/cancel`, reason ? { reason } : {}),

  // Get cancelled official business requests (HR/Admin only)
  getCancelled: (employeeID?: string): Promise<AxiosResponse<{ error: boolean, message: string, data: OfficialBusinessRequest[] }>> =>
    api.get(`/officialbusiness/cancelled/all${employeeID ? `?employeeID=${employeeID}` : ''}`),

  // Get official business requests pending my department's manager review
  getPendingManager: (): Promise<AxiosResponse<{ error: boolean, message: string, data: OfficialBusinessRequest[] }>> =>
    api.get('/officialbusiness/pending/manager'),

  // Manager approves the official business request
  managerApprove: (id: string, memo?: string): Promise<AxiosResponse<{ error: boolean, message: string, data: OfficialBusinessRequest }>> =>
    api.put(`/officialbusiness/${id}/manager-approve`, { memo }),

  // Manager rejects the official business request
  managerReject: (id: string, reason: string): Promise<AxiosResponse<{ error: boolean, message: string, data: OfficialBusinessRequest }>> =>
    api.put(`/officialbusiness/${id}/manager-reject`, { reason }),

  // Append supporting files to an existing official business request, regardless of status (HR/Admin only)
  addSupportingInfo: (id: string, files: File[]): Promise<AxiosResponse<{ error: boolean, message: string, data: OfficialBusinessRequest }>> => {
    const formData = new FormData();
    files.forEach(file => formData.append('files', file));
    return api.put(`/officialbusiness/${id}/supporting-info`, formData, {
      headers: { 'Content-Type': 'multipart/form-data' }
    });
  },

  // Remove a single supporting file from an existing official business request (HR/Admin only)
  removeSupportingInfo: (id: string, filePath: string): Promise<AxiosResponse<{ error: boolean, message: string, data: OfficialBusinessRequest }>> =>
    api.delete(`/officialbusiness/${id}/supporting-info`, { data: { filePath } })
};

export const constantsAPI = {
  // Get system-wide constants (working time schedule, etc.)
  getAll: (): Promise<AxiosResponse<{ error: boolean, message: string, data: AppConstants }>> =>
    api.get('/constants')
};

export const approvalAPI = {
  // Get requests from all 4 modules pending my department's manager review
  getPendingManagerAll: (): Promise<AxiosResponse<{ error: boolean, message: string, data: PendingManagerItem[] }>> =>
    api.get('/approvals/pending-manager')
};

// Convenience functions for official business operations
export const createOfficialBusinessRequest = officialBusinessAPI.create;
export const getMyOfficialBusinessRequests = officialBusinessAPI.getMy;
export const getAllOfficialBusinessRequests = officialBusinessAPI.getAll;
export const getOfficialBusinessRequestById = officialBusinessAPI.getById;
export const approveOfficialBusinessRequest = officialBusinessAPI.approve;
export const rejectOfficialBusinessRequest = officialBusinessAPI.reject;
export const cancelOfficialBusinessRequest = officialBusinessAPI.cancel;
export const getCancelledOfficialBusinessRequests = officialBusinessAPI.getCancelled;

// Variable API
export const variableAPI = {
  // Get all variables
  getAll: (section?: string, includeInactive?: boolean): Promise<AxiosResponse<{ error: boolean, message: string, data: { variables: Variable[] } }>> =>
    api.get(`/variables?${section ? `section=${section}&` : ''}${includeInactive ? 'includeInactive=true' : ''}`),

  // Get all unique sections
  getSections: (): Promise<AxiosResponse<{ error: boolean, message: string, data: { sections: string[] } }>> =>
    api.get('/variables/sections'),

  // Get variables by section
  getBySection: (section: string, includeInactive?: boolean): Promise<AxiosResponse<{ error: boolean, message: string, data: { variables: Variable[] } }>> =>
    api.get(`/variables/section/${section}${includeInactive ? '?includeInactive=true' : ''}`),

  // Get variable by ID
  getById: (id: string): Promise<AxiosResponse<{ error: boolean, message: string, data: { variable: Variable } }>> =>
    api.get(`/variables/${id}`),

  // Get variable by section and code
  getByCode: (section: string, code: string): Promise<AxiosResponse<{ error: boolean, message: string, data: { variable: Variable } }>> =>
    api.get(`/variables/code/${section}/${code}`),

  // Create new variable (HR/Admin only)
  create: (data: Partial<Variable>): Promise<AxiosResponse<{ error: boolean, message: string, data: { variable: Variable } }>> =>
    api.post('/variables', data),

  // Bulk create variables (HR/Admin only)
  bulkCreate: (variables: Partial<Variable>[]): Promise<AxiosResponse<{ error: boolean, message: string, data: { variables: Variable[] } }>> =>
    api.post('/variables/bulk', { variables }),

  // Update variable (HR/Admin only)
  update: (id: string, data: Partial<Variable>): Promise<AxiosResponse<{ error: boolean, message: string, data: { variable: Variable } }>> =>
    api.put(`/variables/${id}`, data),

  // Delete variable (Admin only)
  delete: (id: string, hardDelete?: boolean): Promise<AxiosResponse<{ error: boolean, message: string }>> =>
    api.delete(`/variables/${id}${hardDelete ? '?hard=true' : ''}`),

  // Seed initial data (Admin only)
  seed: (): Promise<AxiosResponse<{ error: boolean, message: string }>> =>
    api.post('/variables/seed'),

  // Reseed data (Admin only)
  reseed: (): Promise<AxiosResponse<{ error: boolean, message: string }>> =>
    api.post('/variables/reseed')
};

// Card Assignment API (HR/Admin only)
export const cardAssignmentAPI = {
  sync: (options?: { startDate?: string; endDate?: string; employeeId?: string }): Promise<AxiosResponse<{ error: boolean, message: string, data: { total: number; updated: number; errors: string[] } }>> => {
    const params = new URLSearchParams();
    if (options?.startDate) params.append('startDate', options.startDate);
    if (options?.endDate) params.append('endDate', options.endDate);
    if (options?.employeeId) params.append('employeeId', options.employeeId);
    return api.post(`/card-assignments/sync?${params.toString()}`);
  }
};

// Legacy Leave API (HR/Admin only)
export const legacyLeaveAPI = {
  getByEmpID: (empID: string): Promise<AxiosResponse<{ error: boolean, message: string, data: { emp_id: string, month: string, leaves: { type: string, count: number }[] }[] }>> =>
    api.get(`/legacy-leaves/${empID}`),

  upsert: (empID: string, month: string, leaves: { type: string, count: number }[]): Promise<AxiosResponse<{ error: boolean, message: string, data: any }>> =>
    api.post(`/legacy-leaves/${empID}/${month}`, { leaves }),

  deleteByMonth: (empID: string, month: string): Promise<AxiosResponse<{ error: boolean, message: string, data: null }>> =>
    api.delete(`/legacy-leaves/${empID}/${month}`)
};

// Leave Report API (HR/Admin only)
export const leaveReportAPI = {
  // Download leave summary report (請假總表) for a given year and month
  downloadSummary: async (year: number, month: number): Promise<Blob> => {
    const response = await api.get(`/leave/reports/summary?year=${year}&month=${month}`, {
      responseType: 'blob'
    });
    return response.data;
  },
  downloadAnnualLeaveSummary: async (year: number, month: number): Promise<Blob> => {
    const response = await api.get(`/leave/reports/annual-leave?year=${year}&month=${month}`, {
      responseType: 'blob'
    });
    return response.data;
  },

  // Download individual employee leave report (請假表) for a given employee and date range
  downloadEmployeeReport: async (empID: string, startDate: string, endDate: string): Promise<Blob> => {
    const response = await api.get(`/leave/reports/employee?empID=${empID}&startDate=${startDate}&endDate=${endDate}`, {
      responseType: 'blob'
    });
    return response.data;
  }
};