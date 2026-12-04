import React, { useState, useEffect } from 'react';
import { Box, Card, CardContent, Chip, Tooltip, Typography } from '@mui/material';
import { Check as ApproveIcon, Close as RejectIcon, Attachment as AttachmentIcon, Visibility as ViewIcon } from '@mui/icons-material';
import { DataGrid, GridColDef, GridActionsCellItem } from '@mui/x-data-grid';
import IconButton from '@mui/material/IconButton';
import Badge from '@mui/material/Badge';
import { PendingManagerItem, PendingManagerRequestType } from '../../types';
import { approvalAPI, businessTripAPI, leaveAPI, officialBusinessAPI, postClockAPI } from '../../services/api';
import { toast } from 'react-toastify';
import InputDialog from '../common/InputDialog';
import FilePreviewDialog from '../common/FilePreviewDialog';
import RequestDetailModal from '../common/RequestDetailModal';
import { getDepartmentDescription } from '@/services/variableService';
import { getDetail, getReason, getRequesterEmpID, getRequesterName } from '@/services/pendingManagerService';
import { SEQUENCE_NUMBER_DESC_SORT, sequenceNumberColumn } from '@/utils/sequenceNumberColumn';
import { downloadRequestAction } from '../common/downloadRequestAction';

const REQUEST_TYPE_LABELS: Record<PendingManagerRequestType, string> = {
  leave: '請假',
  businessTrip: '因公免刷卡',
  postClock: '補單',
  officialBusiness: '外出'
};

const managerApproveMap = {
  leave: leaveAPI.managerApprove,
  businessTrip: businessTripAPI.managerApprove,
  postClock: postClockAPI.managerApprove,
  officialBusiness: officialBusinessAPI.managerApprove
};

const managerRejectMap = {
  leave: leaveAPI.managerReject,
  businessTrip: businessTripAPI.managerReject,
  postClock: postClockAPI.managerReject,
  officialBusiness: officialBusinessAPI.managerReject
};

const ApproveManagerList: React.FC = () => {
  const [items, setItems] = useState<PendingManagerItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [approveDialogOpen, setApproveDialogOpen] = useState(false);
  const [rejectDialogOpen, setRejectDialogOpen] = useState(false);
  const [selectedItem, setSelectedItem] = useState<PendingManagerItem | null>(null);
  const [fileDialogOpen, setFileDialogOpen] = useState(false);
  const [selectedFiles, setSelectedFiles] = useState<string[]>([]);
  const [detailItem, setDetailItem] = useState<PendingManagerItem | null>(null);
  const [detailModalOpen, setDetailModalOpen] = useState(false);

  const fetchPendingItems = async () => {
    try {
      setLoading(true);
      const response = await approvalAPI.getPendingManagerAll();
      setItems(response.data.data);
    } catch (error) {
      console.error('Error fetching pending manager approvals:', error);
      toast.error('無法載入待主管審核清單');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchPendingItems();
  }, []);

  const handleViewDetailClick = (item: PendingManagerItem) => {
    setDetailItem(item);
    setDetailModalOpen(true);
  };

  const handleApproveClick = (item: PendingManagerItem) => {
    setSelectedItem(item);
    setApproveDialogOpen(true);
  };

  const handleApproveConfirm = async (memo: string) => {
    if (!selectedItem) return;

    try {
      await managerApproveMap[selectedItem.requestType](selectedItem.data._id!, memo || undefined);
      toast.success('已核准主管審核');
      fetchPendingItems();
    } catch (error: any) {
      console.error('Error approving as manager:', error);
      toast.error(error.response?.data?.message || '核准失敗');
      throw error;
    }
  };

  const handleRejectClick = (item: PendingManagerItem) => {
    setSelectedItem(item);
    setRejectDialogOpen(true);
  };

  const handleRejectConfirm = async (reason: string) => {
    if (!selectedItem) return;

    try {
      await managerRejectMap[selectedItem.requestType](selectedItem.data._id!, reason);
      toast.success('已拒絕主管審核');
      fetchPendingItems();
    } catch (error: any) {
      console.error('Error rejecting as manager:', error);
      toast.error(error.response?.data?.message || '拒絕失敗');
      throw error;
    }
  };

  const columns: GridColDef[] = [
    {
      field: 'requestType',
      headerName: '類型',
      flex: 0.8,
      renderCell: (params) => <Chip label={REQUEST_TYPE_LABELS[params.value as PendingManagerRequestType]} size="small" />,
      sortable: true
    },
    sequenceNumberColumn((row: PendingManagerItem) => row.data.sequenceNumber),
    {
      field: 'empID',
      headerName: '員編',
      flex: 0.6,
      valueGetter: (_, row: PendingManagerItem) => getRequesterEmpID(row),
      sortable: false
    },
    {
      field: 'name',
      headerName: '姓名',
      flex: 0.8,
      valueGetter: (_, row: PendingManagerItem) => getRequesterName(row),
      sortable: false
    },
    {
      field: 'department',
      headerName: '部門',
      flex: 0.8,
      valueGetter: (_, row: PendingManagerItem) => getDepartmentDescription(row.data.department),
      sortable: false
    },
    {
      field: 'detail',
      headerName: '時間',
      flex: 2.5,
      renderCell: (params) => {
        const detail = getDetail(params.row);
        return (
          <Tooltip title={detail}>
            <span>{detail}</span>
          </Tooltip>
        );
      },
      sortable: false
    },
    {
      field: 'reason',
      headerName: '原因',
      flex: 2,
      renderCell: (params) => {
        const reason = getReason(params.row);
        return (
          <Tooltip title={reason}>
            <span>{reason}</span>
          </Tooltip>
        );
      },
      sortable: false
    },
    {
      field: 'supportingInfo',
      headerName: '附件',
      flex: 0.8,
      renderCell: (params) => {
        const files = (params.row as PendingManagerItem).data.supportingInfo || [];
        if (files.length === 0) return '-';

        return (
          <Tooltip title="點擊查看檔案">
            <IconButton
              size="small"
              onClick={() => {
                setSelectedFiles(files);
                setFileDialogOpen(true);
              }}
              sx={{ color: 'primary.main' }}
            >
              <Badge badgeContent={files.length} color="primary">
                <AttachmentIcon />
              </Badge>
            </IconButton>
          </Tooltip>
        );
      },
      sortable: false
    },
    {
      field: 'actions',
      type: 'actions',
      headerName: '操作',
      flex: 1.2,
      getActions: (params) => [
        downloadRequestAction(params.row.requestType, params.row.data),
        <GridActionsCellItem
          icon={
            <Tooltip title="瀏覽詳細資料">
              <ViewIcon color="action" />
            </Tooltip>
          }
          label="瀏覽詳細資料"
          onClick={() => handleViewDetailClick(params.row)}
        />,
        <GridActionsCellItem
          icon={
            <Tooltip title="主管核准">
              <ApproveIcon color="success" />
            </Tooltip>
          }
          label="主管核准"
          onClick={() => handleApproveClick(params.row)}
        />,
        <GridActionsCellItem
          icon={
            <Tooltip title="主管拒絕">
              <RejectIcon color="error" />
            </Tooltip>
          }
          label="主管拒絕"
          onClick={() => handleRejectClick(params.row)}
        />
      ]
    }
  ];

  return (
    <Box>
      <Card>
        <CardContent>
          <Box sx={{ height: 600, width: '100%' }}>
            <DataGrid
              rows={items}
              columns={columns}
              getRowId={(row: PendingManagerItem) => `${row.requestType}-${row.data._id}`}
              loading={loading}
              pageSizeOptions={[10, 25, 50]}
              initialState={{
                pagination: { paginationModel: { page: 0, pageSize: 10 } },
                sorting: { sortModel: SEQUENCE_NUMBER_DESC_SORT }
              }}
              disableRowSelectionOnClick
              localeText={{ noRowsLabel: '目前沒有待主管審核的申請' }}
            />
          </Box>
        </CardContent>
      </Card>

      <InputDialog
        open={approveDialogOpen}
        onClose={() => setApproveDialogOpen(false)}
        onConfirm={handleApproveConfirm}
        title="確認主管核准"
        label="備註（選填）"
        placeholder="可填寫備註資訊..."
        confirmText="確認核准"
        cancelText="取消"
        confirmColor="success"
        required={false}
        detailsContent={
          selectedItem && (
            <Box>
              <Typography variant="body2" color="text.secondary">
                類型: {REQUEST_TYPE_LABELS[selectedItem.requestType]}
              </Typography>
              <Typography variant="body2" color="text.secondary">員工: {getRequesterName(selectedItem)}</Typography>
              <Typography variant="body2" color="text.secondary">內容: {getDetail(selectedItem)}</Typography>
            </Box>
          )
        }
      />

      <InputDialog
        open={rejectDialogOpen}
        onClose={() => setRejectDialogOpen(false)}
        onConfirm={handleRejectConfirm}
        title="拒絕主管審核"
        label="拒絕原因"
        placeholder="請說明拒絕的原因..."
        confirmText="確認拒絕"
        cancelText="取消"
        confirmColor="error"
        required={true}
        detailsContent={
          selectedItem && (
            <Box>
              <Typography variant="body2" color="text.secondary">
                類型: {REQUEST_TYPE_LABELS[selectedItem.requestType]}
              </Typography>
              <Typography variant="body2" color="text.secondary">員工: {getRequesterName(selectedItem)}</Typography>
            </Box>
          )
        }
      />
      <FilePreviewDialog
        open={fileDialogOpen}
        onClose={() => setFileDialogOpen(false)}
        files={selectedFiles}
        title="附件資料"
      />

      <RequestDetailModal
        open={detailModalOpen}
        onClose={() => setDetailModalOpen(false)}
        item={detailItem}
      />
    </Box>
  );
};

export default ApproveManagerList;
