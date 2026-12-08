import React, { useEffect, useState } from 'react';
import { Alert, Box, Card, CardContent, Chip, ToggleButton, ToggleButtonGroup, Tooltip, Typography } from '@mui/material';
import { DataGrid, GridActionsCellItem, GridColDef } from '@mui/x-data-grid';
import { Check as ApproveIcon, Close as RejectIcon } from '@mui/icons-material';
import { toast } from 'react-toastify';
import { employeeAPI, officialBusinessAPI } from '../../services/api';
import { OfficialBusinessRequest } from '../../types';
import { getOfficialBusinessApprovalStages } from '../../services/officialBusinessService';
import { formatSignedAt } from '../../utils/docxSignature';
import { SEQUENCE_NUMBER_DESC_SORT, sequenceNumberColumn } from '../../utils/sequenceNumberColumn';
import {
  SYSTEM_REVIEW_LABELS,
  SystemReviewFilter,
  SystemReviewState,
  employeeApproverIDs,
  getSystemReviewState,
  latestAutoApprovedAt,
  matchesSystemReviewFilter
} from '../../utils/systemApprover';
import { refreshPendingApprovalCounts } from '../../hooks/usePendingApprovalCounts';
import { downloadRequestAction } from '../common/downloadRequestAction';
import ApprovalTimelineModal from '../common/ApprovalTimelineModal';
import InputDialog from '../common/InputDialog';

const STATE_CHIP_COLORS: Record<SystemReviewState, 'success' | 'primary' | 'error' | 'default'> = {
  system: 'success',
  hrApproved: 'primary',
  hrRejected: 'error',
  cancelled: 'default'
};

const FILTER_EMPTY_LABELS: Record<SystemReviewFilter, string> = {
  pending: '目前沒有待人事覆核的系統核准申請',
  reviewed: '目前沒有已覆核的系統核准申請',
  all: '目前沒有系統自動審核的外出申請'
};

// 審核中心 → 系統自動審核: 外出 requests whose 人事審核 the system approved after the
// manager's approval. HR can still override each one (覆核核准 / 覆核拒絕).
const SystemApprovedOfficialBusinessList: React.FC = () => {
  const [requests, setRequests] = useState<OfficialBusinessRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<SystemReviewFilter>('pending');
  const [names, setNames] = useState<Record<string, string>>({});
  const [rejectTarget, setRejectTarget] = useState<OfficialBusinessRequest | null>(null);
  const [timelineRequest, setTimelineRequest] = useState<OfficialBusinessRequest | null>(null);

  const loadRequests = async () => {
    setLoading(true);
    try {
      const data = (await officialBusinessAPI.getSystemApproved()).data.data || [];
      setRequests(data);

      // Viewing the list clears this user's 審核中心 badge for these system approvals
      const seenAt = latestAutoApprovedAt(data);
      if (seenAt) {
        officialBusinessAPI.markSystemApprovedSeen(seenAt)
          .then(() => refreshPendingApprovalCounts())
          .catch(error => console.error('Error marking system approvals as seen:', error));
      }

      const missing = employeeApproverIDs(data.flatMap(request => [request.manager, request.approvedBy]))
        .filter(empID => !(empID in names));
      if (missing.length > 0) {
        const resolved = await Promise.all(missing.map(empID => employeeAPI.getNameById(empID).catch(() => '')));
        setNames(prev => ({ ...prev, ...Object.fromEntries(missing.map((empID, index) => [empID, resolved[index]])) }));
      }
    } catch (error: any) {
      console.error('Error loading system-approved official business requests:', error);
      toast.error(error.response?.data?.message || '載入系統自動審核清單失敗');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadRequests();
  }, []);

  const who = (empID?: string) => (empID ? [empID, names[empID]].filter(Boolean).join(' ') : '');

  const handleOverrideApprove = async (request: OfficialBusinessRequest) => {
    if (!window.confirm(`確定以人事身分覆核核准外出申請 #${request.sequenceNumber}？`)) return;
    try {
      await officialBusinessAPI.approve(request._id!);
      toast.success('已覆核核准');
      loadRequests();
    } catch (error: any) {
      console.error('Error overriding (approve) system approval:', error);
      toast.error(error.response?.data?.message || '覆核核准失敗');
    }
  };

  const handleOverrideReject = async (reason: string) => {
    if (!rejectTarget) return;
    try {
      await officialBusinessAPI.reject(rejectTarget._id!, reason);
      toast.success('已覆核拒絕');
      loadRequests();
    } catch (error: any) {
      console.error('Error overriding (reject) system approval:', error);
      toast.error(error.response?.data?.message || '覆核拒絕失敗');
      throw error;
    }
  };

  const columns: GridColDef<OfficialBusinessRequest>[] = [
    sequenceNumberColumn(undefined, { minWidth: 90 }),
    {
      field: 'applicant',
      headerName: '申請人',
      flex: 0.8,
      minWidth: 110,
      valueGetter: (_, row) => `${row.applicant} ${row.applicantName}`
    },
    {
      field: 'startTime',
      headerName: '外出時間',
      flex: 1,
      minWidth: 140,
      valueFormatter: (value) => formatSignedAt(value) || '-'
    },
    {
      field: 'endTime',
      headerName: '返回時間',
      flex: 1,
      minWidth: 140,
      valueFormatter: (value) => formatSignedAt(value) || '-'
    },
    {
      field: 'purpose',
      headerName: '事由',
      flex: 1.2,
      minWidth: 140,
      renderCell: (params) => (
        <Tooltip title={params.value || ''}>
          <span>{params.value}</span>
        </Tooltip>
      )
    },
    {
      field: 'managerApproveAt',
      headerName: '主管核准',
      flex: 1.2,
      minWidth: 160,
      valueGetter: (_, row) => [who(row.manager), formatSignedAt(row.managerApproveAt)].filter(Boolean).join(' ')
    },
    {
      field: 'autoApprovedAt',
      headerName: '系統核准時間',
      flex: 1,
      minWidth: 140,
      valueFormatter: (value) => formatSignedAt(value) || '-'
    },
    {
      field: 'reviewState',
      headerName: '目前結果',
      flex: 1,
      minWidth: 140,
      valueGetter: (_, row) => SYSTEM_REVIEW_LABELS[getSystemReviewState(row)],
      renderCell: (params) => {
        const state = getSystemReviewState(params.row);
        return (
          <Tooltip title="點擊查看審核流程">
            <Chip
              label={SYSTEM_REVIEW_LABELS[state]}
              color={STATE_CHIP_COLORS[state]}
              variant={state === 'system' ? 'outlined' : 'filled'}
              size="small"
              onClick={() => setTimelineRequest(params.row)}
            />
          </Tooltip>
        );
      }
    },
    {
      field: 'reviewer',
      headerName: '覆核人／說明',
      flex: 1.2,
      minWidth: 150,
      valueGetter: (_, row) =>
        getSystemReviewState(row) === 'system' ? '' : [who(row.approvedBy), row.rejectionReason].filter(Boolean).join('：')
    },
    {
      field: 'actions',
      type: 'actions',
      headerName: '操作',
      minWidth: 130,
      getActions: (params) => {
        const state = getSystemReviewState(params.row);
        const canApprove = state === 'system' || state === 'hrRejected';
        const canReject = state === 'system' || state === 'hrApproved';
        return [
          downloadRequestAction('officialBusiness', params.row),
          <GridActionsCellItem
            key="approve"
            icon={
              <Tooltip title={state === 'system' ? '人事覆核核准（改由人事簽核）' : '人事覆核核准'}>
                <ApproveIcon color={canApprove ? 'success' : 'disabled'} />
              </Tooltip>
            }
            label="人事覆核核准"
            disabled={!canApprove}
            onClick={() => handleOverrideApprove(params.row)}
          />,
          <GridActionsCellItem
            key="reject"
            icon={
              <Tooltip title="人事覆核拒絕">
                <RejectIcon color={canReject ? 'error' : 'disabled'} />
              </Tooltip>
            }
            label="人事覆核拒絕"
            disabled={!canReject}
            onClick={() => setRejectTarget(params.row)}
          />
        ];
      }
    }
  ];

  const rows = requests.filter(request => matchesSystemReviewFilter(request, filter));

  return (
    <Box>
      <Alert severity="info" sx={{ mb: 2 }}>
        外出申請在主管核准後約 1～2 分鐘，由系統自動完成人事審核（審核人顯示為「系統」）。人事仍可在此覆核：覆核核准改由人事簽核，覆核拒絕則撤銷核准。
      </Alert>

      <Card sx={{ mb: 3 }}>
        <CardContent sx={{ '&:last-child': { p: 2 } }}>
          <ToggleButtonGroup
            value={filter}
            exclusive
            size="small"
            onChange={(_, value: SystemReviewFilter | null) => value && setFilter(value)}
            aria-label="覆核狀態篩選"
          >
            <ToggleButton value="pending">未覆核</ToggleButton>
            <ToggleButton value="reviewed">已覆核</ToggleButton>
            <ToggleButton value="all">全部</ToggleButton>
          </ToggleButtonGroup>
        </CardContent>
      </Card>

      <Card>
        <CardContent>
          <Box sx={{ height: 600, width: '100%' }}>
            <DataGrid
              rows={rows}
              columns={columns}
              getRowId={(row) => row._id!}
              loading={loading}
              pageSizeOptions={[10, 25, 50]}
              initialState={{
                pagination: { paginationModel: { page: 0, pageSize: 10 } },
                sorting: { sortModel: SEQUENCE_NUMBER_DESC_SORT }
              }}
              disableRowSelectionOnClick
              localeText={{ noRowsLabel: FILTER_EMPTY_LABELS[filter] }}
            />
          </Box>
        </CardContent>
      </Card>

      <InputDialog
        open={!!rejectTarget}
        onClose={() => setRejectTarget(null)}
        onConfirm={handleOverrideReject}
        title="人事覆核拒絕"
        label="拒絕原因"
        placeholder="請說明拒絕的原因..."
        confirmText="確認拒絕"
        cancelText="取消"
        confirmColor="error"
        required={true}
        detailsContent={
          rejectTarget && (
            <Box>
              <Typography variant="body2" color="text.secondary">
                外出申請 #{rejectTarget.sequenceNumber}：{rejectTarget.applicantName}
              </Typography>
              <Typography variant="body2" color="text.secondary">事由：{rejectTarget.purpose}</Typography>
            </Box>
          )
        }
      />

      <ApprovalTimelineModal
        open={!!timelineRequest}
        onClose={() => setTimelineRequest(null)}
        title="外出審核進度"
        stages={timelineRequest ? getOfficialBusinessApprovalStages(timelineRequest, names) : []}
      />
    </Box>
  );
};

export default SystemApprovedOfficialBusinessList;
