import React, { useState, useEffect } from 'react';
import {
  Box,
  Card,
  CardContent,
  Typography,
  ToggleButtonGroup,
  ToggleButton,
  TextField,
  InputAdornment,
  CircularProgress,
  IconButton,
  Tooltip,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  Button,
  Badge,
  Chip
} from '@mui/material';
import { DataGrid, GridColDef, GridActionsCellItem } from '@mui/x-data-grid';
import SearchIcon from '@mui/icons-material/Search';
import CheckIcon from '@mui/icons-material/Check';
import CloseIcon from '@mui/icons-material/Close';
import CancelIcon from '@mui/icons-material/Cancel';
import AttachmentIcon from '@mui/icons-material/Attachment';
import AddIcon from '@mui/icons-material/Add';
import { officialBusinessAPI, employeeAPI } from '../../services/api';
import { OfficialBusinessRequest } from '../../types';
import { toast } from 'react-toastify';
import FilePreviewDialog from '../common/FilePreviewDialog';
import FileUploadField from '../common/FileUploadField';
import OfficialBusinessRequestModal from './OfficialBusinessRequestModal';
import ApprovalTimelineModal from '../common/ApprovalTimelineModal';
import { getOfficialBusinessApprovalStages } from '../../services/officialBusinessService';
import { SEQUENCE_NUMBER_DESC_SORT, sequenceNumberColumn } from '../../utils/sequenceNumberColumn';
import { downloadRequestAction } from '../common/downloadRequestAction';
import { employeeApproverIDs, isSystemApprover } from '../../utils/systemApprover';

const ApproveOfficialBusinessTab: React.FC = () => {
  // State
  const [requests, setRequests] = useState<OfficialBusinessRequest[]>([]);
  const [loading, setLoading] = useState(false);
  const [statusFilter, setStatusFilter] = useState<string>('created');
  const [searchQuery, setSearchQuery] = useState('');
  const [createModalOpen, setCreateModalOpen] = useState(false);

  // Rejection dialog
  const [rejectDialogOpen, setRejectDialogOpen] = useState(false);
  const [selectedRequest, setSelectedRequest] = useState<OfficialBusinessRequest | null>(null);
  const [rejectionReason, setRejectionReason] = useState('');
  const [rejectFiles, setRejectFiles] = useState<File[]>([]);

  // Approve dialog
  const [approveDialogOpen, setApproveDialogOpen] = useState(false);
  const [approveFiles, setApproveFiles] = useState<File[]>([]);

  // File preview
  const [filePreviewOpen, setFilePreviewOpen] = useState(false);
  const [selectedFiles, setSelectedFiles] = useState<string[]>([]);
  const [filePreviewRequestId, setFilePreviewRequestId] = useState<string | null>(null);
  const [agentNames, setAgentNames] = useState<Record<string, string>>({});
  const [managerNames, setManagerNames] = useState<Record<string, string>>({});
  const [approvedByNames, setApprovedByNames] = useState<Record<string, string>>({});
  const [timelineOpen, setTimelineOpen] = useState(false);
  const [timelineRequest, setTimelineRequest] = useState<OfficialBusinessRequest | null>(null);
  const [timelineFallbackManagerEmpID, setTimelineFallbackManagerEmpID] = useState<string | undefined>(undefined);

  // Load official business requests
  const loadRequests = async () => {
    setLoading(true);
    try {
      const response = await officialBusinessAPI.getAll(statusFilter === 'all' ? undefined : statusFilter);
      setRequests(response.data.data || []);

      const agentEmpIDs = Array.from(
        new Set((response.data.data || []).map(request => request.agent).filter((empID): empID is string => !!empID))
      ).filter(empID => !(empID in agentNames));

      if (agentEmpIDs.length > 0) {
        const names = await Promise.all(agentEmpIDs.map(empID => employeeAPI.getNameById(empID)));
        setAgentNames(prev => ({
          ...prev,
          ...Object.fromEntries(agentEmpIDs.map((empID, index) => [empID, names[index]]))
        }));
      }

      const managerEmpIDs = Array.from(
        new Set((response.data.data || []).map(request => request.manager).filter((empID): empID is string => !!empID))
      ).filter(empID => !(empID in managerNames));

      if (managerEmpIDs.length > 0) {
        const names = await Promise.all(managerEmpIDs.map(empID => employeeAPI.getNameById(empID)));
        setManagerNames(prev => ({
          ...prev,
          ...Object.fromEntries(managerEmpIDs.map((empID, index) => [empID, names[index]]))
        }));
      }

      const approvedByEmpIDs = employeeApproverIDs((response.data.data || []).map(request => request.approvedBy))
        .filter(empID => !(empID in approvedByNames));

      if (approvedByEmpIDs.length > 0) {
        const names = await Promise.all(approvedByEmpIDs.map(empID => employeeAPI.getNameById(empID)));
        setApprovedByNames(prev => ({
          ...prev,
          ...Object.fromEntries(approvedByEmpIDs.map((empID, index) => [empID, names[index]]))
        }));
      }
    } catch (error: any) {
      console.error('Error loading official business requests:', error);
      toast.error(error.response?.data?.message || '載入外出申請失敗');
    } finally {
      setLoading(false);
    }
  };

  // Load on mount and when status filter changes
  useEffect(() => {
    loadRequests();
  }, [statusFilter]);

  // Handle status filter change
  const handleStatusFilterChange = (_: React.MouseEvent<HTMLElement>, newStatus: string | null) => {
    if (newStatus !== null) {
      setStatusFilter(newStatus);
    }
  };

  // Handle approve
  const handleApproveClick = (request: OfficialBusinessRequest) => {
    if (request.managerApproveStatus !== 'approved') {
      if (!window.confirm('這個申請還沒有經過主管簽核，確定要直接審核嗎?')) return;
    }

    setSelectedRequest(request);
    setApproveFiles([]);
    setApproveDialogOpen(true);
  };

  const handleApproveConfirm = async () => {
    if (!selectedRequest) return;

    try {
      await officialBusinessAPI.approve(selectedRequest._id!, approveFiles.length > 0 ? approveFiles : undefined);
      toast.success('外出申請已核准');
      setApproveDialogOpen(false);
      setSelectedRequest(null);
      setApproveFiles([]);
      loadRequests();
    } catch (error: any) {
      console.error('Error approving request:', error);
      toast.error(error.response?.data?.message || '核准外出申請失敗');
    }
  };

  // Handle reject
  const handleRejectClick = (request: OfficialBusinessRequest) => {
    if (request.managerApproveStatus !== 'approved') {
      if (!window.confirm('這個申請還沒有經過主管簽核，確定要直接審核嗎?')) return;
    }

    setSelectedRequest(request);
    setRejectionReason('');
    setRejectFiles([]);
    setRejectDialogOpen(true);
  };

  const handleRejectConfirm = async () => {
    if (!selectedRequest) return;

    if (!rejectionReason.trim()) {
      toast.error('請輸入拒絕理由');
      return;
    }

    try {
      await officialBusinessAPI.reject(selectedRequest._id!, rejectionReason, rejectFiles.length > 0 ? rejectFiles : undefined);
      toast.success('外出申請已拒絕');
      setRejectDialogOpen(false);
      setSelectedRequest(null);
      setRejectionReason('');
      setRejectFiles([]);
      loadRequests();
    } catch (error: any) {
      console.error('Error rejecting request:', error);
      toast.error(error.response?.data?.message || '拒絕外出申請失敗');
    }
  };

  // Handle cancel/withdraw
  const handleCancel = async (id: string) => {
    if (!window.confirm('確定要抽回此外出申請嗎？')) {
      return;
    }

    try {
      await officialBusinessAPI.cancel(id);
      toast.success('外出申請已抽回');
      loadRequests();
    } catch (error: any) {
      console.error('Error canceling request:', error);
      toast.error(error.response?.data?.message || '抽回外出申請失敗');
    }
  };

  // Handle view files
  const handleViewFiles = (files: string[], requestId: string) => {
    setSelectedFiles(files);
    setFilePreviewRequestId(requestId);
    setFilePreviewOpen(true);
  };

  const handleUploadSupportingInfo = async (newFiles: File[]) => {
    if (!filePreviewRequestId) return;

    try {
      const response = await officialBusinessAPI.addSupportingInfo(filePreviewRequestId, newFiles);
      const updated = response.data.data;
      setSelectedFiles(updated.supportingInfo || []);
      setRequests(prev => prev.map(r => r._id === updated._id ? updated : r));
      toast.success('檔案上傳成功');
    } catch (error: any) {
      console.error('Error uploading supporting info:', error);
      toast.error(error.response?.data?.message || '檔案上傳失敗');
    }
  };

  const handleDeleteSupportingInfo = async (filePath: string) => {
    if (!filePreviewRequestId) return;

    try {
      const response = await officialBusinessAPI.removeSupportingInfo(filePreviewRequestId, filePath);
      const updated = response.data.data;
      setSelectedFiles(updated.supportingInfo || []);
      setRequests(prev => prev.map(r => r._id === updated._id ? updated : r));
      toast.success('檔案已刪除');
    } catch (error: any) {
      console.error('Error deleting supporting info:', error);
      toast.error(error.response?.data?.message || '檔案刪除失敗');
    }
  };

  // Get status chip
  const getStatusChip = (request: OfficialBusinessRequest) => {
    switch (request.status) {
      case 'created':
        if (request.managerApproveStatus === 'rejected') {
          return <Chip label="主管拒絕" color="error" size="small" />;
        }
        if (request.managerApproveStatus !== 'approved') {
          return <Chip label="主管審核中" color="primary" size="small" />;
        }
        return <Chip label="待審核" color="warning" size="small" />;
      case 'approved':
        if (isSystemApprover(request.approvedBy)) {
          return <Chip label="系統核准" color="success" variant="outlined" size="small" />;
        }
        if (request.managerApproveStatus === 'approved') {
          return <Chip label="已核准" color="success" size="small" />;
        }
        return <Chip label="人事直接核准" size="small" sx={{ backgroundColor: '#c8e6c9', color: '#2e7d32' }} />;
      case 'rejected':
        return <Chip label="已拒絕" color="error" size="small" />;
      case 'cancel':
        return <Chip label="已取消" color="default" size="small" />;
      default:
        return <Chip label={request.status} size="small" />;
    }
  };

  const handleStatusClick = async (request: OfficialBusinessRequest) => {
    setTimelineRequest(request);
    setTimelineFallbackManagerEmpID(undefined);
    setTimelineOpen(true);

    if (!request.manager) {
      try {
        const employee = (await employeeAPI.getByEmpID(request.applicant)).data.data.employee;
        if (employee.manager) {
          setTimelineFallbackManagerEmpID(employee.manager);
          if (!(employee.manager in managerNames)) {
            const name = await employeeAPI.getNameById(employee.manager);
            setManagerNames(prev => ({ ...prev, [employee.manager!]: name }));
          }
        }
      } catch (error) {
        console.error('Error resolving assigned manager:', error);
      }
    }
  };

  // Filter and search
  const filteredRequests = requests.filter((request) => {
    if (!searchQuery.trim()) return true;

    const query = searchQuery.toLowerCase();
    const searchFields = [
      String(request.sequenceNumber ?? ''),
      request.applicant,
      request.applicantName,
      request.participantNames.join(' '),
      request.licensePlate,
      request.purpose
    ];

    return searchFields.some(field => field.toLowerCase().includes(query));
  });

  // Define columns
  const columns: GridColDef[] = [
    sequenceNumberColumn(undefined, { minWidth: 100 }),
    {
      field: 'applicant',
      headerName: '員編',
      flex: 0.6,
      minWidth: 100
    },
    {
      field: 'applicantName',
      headerName: '申請人',
      flex: 0.8,
      minWidth: 100
    },
    {
      field: 'participantNames',
      headerName: '參與人員',
      flex: 2,
      minWidth: 200,
      valueGetter: (_, row) => row.participantNames?.join(', ') || '-'
    },
    {
      field: 'licensePlate',
      headerName: '車牌',
      flex: 0.8,
      minWidth: 100
    },
    {
      field: 'startTime',
      headerName: '外出時間',
      flex: 1.5,
      minWidth: 160,
      sortable: true,
      valueGetter: (_, row) => new Date(row.startTime).toLocaleString('zh-TW')
    },
    {
      field: 'endTime',
      headerName: '返回時間',
      flex: 1.5,
      minWidth: 160,
      sortable: true,
      valueGetter: (_, row) => row.endTime ? new Date(row.endTime).toLocaleString('zh-TW') : '尚未填寫'
    },
    {
      field: 'purpose',
      headerName: '事由',
      flex: 2,
      minWidth: 200,
      renderCell: (params) => {
        const text = params.value || '';
        if (text.length <= 30) return text;

        return (
          <Tooltip title={text}>
            <span>{text.substring(0, 30)}...</span>
          </Tooltip>
        );
      }
    },
    {
      field: 'agent',
      headerName: '代辦人',
      flex: 0.8,
      minWidth: 100,
      renderCell: (params) => {
        if (!params.row.agent) return '-';
        const name = agentNames[params.row.agent] ?? params.row.agent;
        return params.row.rejectionReason ? (
          <Tooltip title={`說明: ${params.row.rejectionReason}`}>
            <span>{name}</span>
          </Tooltip>
        ) : name;
      }
    },
    {
      field: 'rejectionReason',
      headerName: '說明',
      flex: 1.5,
      minWidth: 150,
      valueGetter: (_, row) => row.rejectionReason || '-'
    },
    {
      field: 'supportingInfo',
      headerName: '佐證資料',
      flex: 0.6,
      minWidth: 60,
      align: 'center',
      renderCell: (params) => {
        const files = (params.value as string[] | undefined) || [];
        // const files = params.value as string[] | undefined;
        // if (!files || files.length === 0) return '-';

        return (
          <Tooltip title="檢視附件">
            <IconButton
              size="small"
              onClick={() => handleViewFiles(files, params.row._id)}
              sx={{ color: 'primary.main' }}
            >
              <Badge badgeContent={files.length} color="primary">
                <AttachmentIcon />
              </Badge>
            </IconButton>
          </Tooltip>
        );
      }
    },
    {
      field: 'status',
      headerName: '狀態',
      flex: 1,
      minWidth: 100,
      renderCell: (params) => (
        <Tooltip title="點擊查看簽核進度">
          <span
            onClick={() => handleStatusClick(params.row)}
            style={{ cursor: 'pointer' }}
          >
            {getStatusChip(params.row)}
          </span>
        </Tooltip>
      )
    },
    {
      field: 'actions',
      type: 'actions',
      headerName: '操作',
      flex: 1.2,
      minWidth: 160,
      getActions: (params) => {
        const actions = [downloadRequestAction('officialBusiness', params.row)];

        if (params.row.status === 'created') {
          // Approve - blocked until the applicant has filled in a return time
          actions.push(
            <GridActionsCellItem
              icon={
                <Tooltip title={'核准'}>
                    <CheckIcon color={'success'} />
                </Tooltip>
              }
              label="核准"
              onClick={() => handleApproveClick(params.row)}
              showInMenu={false}
            />
          );
          // Reject
          actions.push(
            <GridActionsCellItem
              icon={
                <Tooltip title="拒絕">
                  <CloseIcon color="error" />
                </Tooltip>
              }
              label="拒絕"
              onClick={() => handleRejectClick(params.row)}
              showInMenu={false}
            />
          );
        } else {
             actions.push(
            <GridActionsCellItem
              icon={
                <Tooltip title="核准">
                  <CheckIcon color="disabled" />
                </Tooltip>
              }
              label="核准"
            />,
            <GridActionsCellItem
              icon={
                <Tooltip title="拒絕">
                  <CloseIcon color="disabled" />
                </Tooltip>
              }
              label="拒絕"
            />)
        }

        // Withdraw (for any status except cancel)
        if (params.row.status !== 'cancel') {
          actions.push(
            <GridActionsCellItem
              icon={
                <Tooltip title="抽單">
                  <CancelIcon color="warning" />
                </Tooltip>
              }
              label="抽單"
              onClick={() => handleCancel(params.row._id)}
              showInMenu={false}
            />
          );
        }

        return actions;
      }
    }
  ];

  return (
    <Box>

      {/* Filters */}
      <Card sx={{ mb: 3 }}>
        <CardContent>
          <Box sx={{ display: 'flex', gap: 2, flexWrap: 'wrap', alignItems: 'center' }}>
            {/* Status Filter */}
            <ToggleButtonGroup
              value={statusFilter}
              exclusive
              onChange={handleStatusFilterChange}
              size="small"
            >
              <ToggleButton value="created">待審核</ToggleButton>
              <ToggleButton value="approved">已核准</ToggleButton>
              <ToggleButton value="rejected">已拒絕</ToggleButton>
              <ToggleButton value="all">全部</ToggleButton>
            </ToggleButtonGroup>

            {/* Search */}
            <TextField
              placeholder="搜尋編號、員工編號、申請人、參與人員、車牌、事由"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              size="small"
              sx={{ minWidth: 300 }}
              InputProps={{
                startAdornment: (
                  <InputAdornment position="start">
                    <SearchIcon />
                  </InputAdornment>
                )
              }}
            />

            <Button
              variant="contained"
              startIcon={<AddIcon />}
              onClick={() => setCreateModalOpen(true)}
              sx={{ ml: 'auto' }}
            >
              代理申請
            </Button>

            {/* <Typography variant="body2" color="text.secondary">
              共 {filteredRequests.length} 筆
            </Typography> */}
          </Box>
        </CardContent>
      </Card>

      {/* Loading */}
      {loading && (
        <Box display="flex" justifyContent="center" sx={{ mb: 3 }}>
          <CircularProgress />
        </Box>
      )}

      {/* Data Grid */}
      <Card>
        <CardContent>
          <Box sx={{ width: '100%', height: 600 }}>
            <DataGrid
              rows={filteredRequests.map((request) => ({
                id: request._id,
                ...request
              }))}
              columns={columns}
              loading={loading}
              initialState={{
                pagination: {
                  paginationModel: { page: 0, pageSize: 25 }
                },
                sorting: {
                  sortModel: SEQUENCE_NUMBER_DESC_SORT
                }
              }}
              pageSizeOptions={[10, 25, 50, 100]}
              disableRowSelectionOnClick
              sx={{
                '& .MuiDataGrid-cell': {
                  borderRight: 1,
                  borderColor: 'divider',
                },
                '& .MuiDataGrid-columnHeaders': {
                  backgroundColor: 'action.hover',
                  borderBottom: 2,
                  borderColor: 'divider',
                }
              }}
              localeText={{
                noRowsLabel: '尚無外出申請記錄'
              }}
            />
          </Box>
        </CardContent>
      </Card>

      {/* Approve Dialog */}
      <Dialog
        open={approveDialogOpen}
        onClose={() => setApproveDialogOpen(false)}
        maxWidth="sm"
        fullWidth
      >
        <DialogTitle>確認核准外出申請</DialogTitle>
        <DialogContent>
          <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
            申請人：{selectedRequest?.applicantName} ({selectedRequest?.applicant})
          </Typography>
          <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
            外出時間：{selectedRequest && new Date(selectedRequest.startTime).toLocaleString('zh-TW')}
          </Typography>
          <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
            返回時間：{selectedRequest?.endTime ? new Date(selectedRequest.endTime).toLocaleString('zh-TW') : '尚未填寫'}
          </Typography>
          <FileUploadField
            files={approveFiles}
            onFilesChange={setApproveFiles}
            label="附加檔案（選填）"
          />
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setApproveDialogOpen(false)}>取消</Button>
          <Button
            onClick={handleApproveConfirm}
            variant="contained"
            color="success"
          >
            確認核准
          </Button>
        </DialogActions>
      </Dialog>

      {/* Reject Dialog */}
      <Dialog
        open={rejectDialogOpen}
        onClose={() => setRejectDialogOpen(false)}
        maxWidth="sm"
        fullWidth
      >
        <DialogTitle>拒絕外出申請</DialogTitle>
        <DialogContent>
          <Typography variant="body2" sx={{ mb: 2 }}>
            申請人：{selectedRequest?.applicantName} ({selectedRequest?.applicant})
          </Typography>
          <TextField
            label="拒絕理由"
            value={rejectionReason}
            onChange={(e) => setRejectionReason(e.target.value)}
            multiline
            rows={4}
            fullWidth
            required
            autoFocus
            placeholder="請輸入拒絕此申請的理由"
            sx={{ mb: 2 }}
          />
          <FileUploadField
            files={rejectFiles}
            onFilesChange={setRejectFiles}
            label="附加檔案（選填）"
          />
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setRejectDialogOpen(false)}>取消</Button>
          <Button
            onClick={handleRejectConfirm}
            variant="contained"
            color="error"
            disabled={!rejectionReason.trim()}
          >
            確認拒絕
          </Button>
        </DialogActions>
      </Dialog>

      {/* File Preview Dialog */}
      <FilePreviewDialog
        open={filePreviewOpen}
        onClose={() => {
          setFilePreviewOpen(false);
          setFilePreviewRequestId(null);
        }}
        files={selectedFiles}
        title="外出佐證資料"
        onUpload={handleUploadSupportingInfo}
        onDelete={handleDeleteSupportingInfo}
      />

      {/* HR Agent-Apply Modal (代理申請) */}
      <OfficialBusinessRequestModal
        open={createModalOpen}
        onClose={() => setCreateModalOpen(false)}
        onSuccess={loadRequests}
        hrMode
      />

      {/* Approval Timeline Modal */}
      <ApprovalTimelineModal
        open={timelineOpen}
        onClose={() => setTimelineOpen(false)}
        title="外出審核進度"
        stages={timelineRequest ? getOfficialBusinessApprovalStages(timelineRequest, { ...managerNames, ...approvedByNames }, timelineFallbackManagerEmpID) : []}
      />
    </Box>
  );
};

export default ApproveOfficialBusinessTab;
