import React, { useState, useEffect } from 'react';
import {
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  Button,
  Typography,
  Box,
  Divider,
  Chip,
  Alert
} from '@mui/material';
import { LocalizationProvider } from '@mui/x-date-pickers/LocalizationProvider';
import { AdapterDayjs } from '@mui/x-date-pickers/AdapterDayjs';
import { TimePicker } from '@mui/x-date-pickers/TimePicker';
import dayjs, { Dayjs } from 'dayjs';
import { toast } from 'react-toastify';
import { businessTripAPI } from '../../services/api';
import { BusinessTripRequest } from '../../types';
import { toTaipeiString } from '../../utils/util/utility';
import {
  ClockRegistrationRow,
  buildRegistrationRows,
  combineDayAndTime,
  dayKey,
  formatTripDay,
  isRegistrationRowInvalid,
  isWeekendDay,
  toRegistrationPayload
} from '../../utils/businessTripClockTimes';

interface BusinessTripClockTimesModalProps {
  open: boolean;
  onClose: () => void;
  request: BusinessTripRequest | null;
  onSaved: () => void;
}

type Side = 'clockIn' | 'clockOut';

// 登記上下班時間: the employee registers each trip day's clock-in and clock-out
// separately. Anything left blank counts as not clocked.
const BusinessTripClockTimesModal: React.FC<BusinessTripClockTimesModalProps> = ({
  open,
  onClose,
  request,
  onSaved
}) => {
  const [rows, setRows] = useState<ClockRegistrationRow[]>([]);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setRows(open && request ? buildRegistrationRows(request) : []);
  }, [open, request]);

  const today = dayKey(new Date());
  // Legacy trip with nothing recorded: attendance currently assumes standard hours
  const isLegacyAutoFilled = !!request && !request.clockTimesRegistered && !(request.clockTimes?.length);

  const setTime = (index: number, side: Side, value: Dayjs | null) => {
    setRows(prev => prev.map((row, i) => (i === index ? { ...row, [side]: combineDayAndTime(row.date, value) } : row)));
  };

  const hasInvalidRow = rows.some(isRegistrationRowInvalid);

  const handleSave = async () => {
    if (!request?._id || hasInvalidRow) return;

    setSaving(true);
    try {
      await businessTripAPI.updateClockTimes(request._id, toRegistrationPayload(rows));
      toast.success('上下班時間已登記');
      onSaved();
      onClose();
    } catch (error: any) {
      console.error('Error registering business trip clock times:', error);
      toast.error(error.response?.data?.message || '登記上下班時間失敗');
    } finally {
      setSaving(false);
    }
  };

  const renderPicker = (row: ClockRegistrationRow, index: number, side: Side) => {
    const isOut = side === 'clockOut';
    const invalid = isOut && isRegistrationRowInvalid(row);
    const value = row[side];
    return (
      <Box sx={{ display: 'flex', alignItems: 'flex-start', gap: 1, flex: 1, minWidth: 220 }}>
        <TimePicker
          label={isOut ? '下班時間' : '上班時間'}
          value={value ? dayjs(value) : null}
          onChange={(picked) => setTime(index, side, picked)}
          format="HH:mm"
          timeSteps={{ minutes: 1 }}
          ampm={false}
          minTime={isOut && row.clockIn ? dayjs(row.clockIn) : undefined}
          slotProps={{
            field: { clearable: true },
            textField: {
              fullWidth: true,
              placeholder: '未登記',
              error: invalid,
              helperText: invalid ? '下班時間必須晚於上班時間' : undefined
            }
          }}
        />
        {row.date === today && (
          <Button size="small" sx={{ mt: 1, whiteSpace: 'nowrap' }} onClick={() => setTime(index, side, dayjs())}>
            現在
          </Button>
        )}
      </Box>
    );
  };

  return (
    <Dialog open={open} onClose={onClose} maxWidth="sm" fullWidth>
      <DialogTitle>登記上下班時間</DialogTitle>
      <DialogContent>
        {request && (
          <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>
            #{request.sequenceNumber} {request.destination}｜{toTaipeiString(request.tripStart)} ~ {toTaipeiString(request.tripEnd)}
          </Typography>
        )}
        <Alert severity="info" sx={{ mb: 2 }}>
          上班、下班可分開登記。未登記的時間視同未打卡，出勤管理會顯示「因公未登記」。
        </Alert>
        {isLegacyAutoFilled && (
          <Alert severity="warning" sx={{ mb: 2 }}>
            此申請建立於舊版，出勤目前以標準工時計算；儲存後將改為依登記的時間計算。
          </Alert>
        )}
        <LocalizationProvider dateAdapter={AdapterDayjs}>
          <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
            {rows.map((row, index) => (
              <Box key={row.date}>
                {index > 0 && <Divider sx={{ mb: 2 }} />}
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 1 }}>
                  <Typography variant="subtitle2" color="text.secondary">
                    第 {index + 1} 天 {formatTripDay(row.date)}
                  </Typography>
                  {row.date === today && <Chip label="今天" size="small" color="primary" />}
                  {isWeekendDay(row.date) && <Chip label="非工作日" size="small" />}
                </Box>
                <Box sx={{ display: 'flex', gap: 2, flexWrap: 'wrap' }}>
                  {renderPicker(row, index, 'clockIn')}
                  {renderPicker(row, index, 'clockOut')}
                </Box>
              </Box>
            ))}
          </Box>
        </LocalizationProvider>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose} disabled={saving}>
          取消
        </Button>
        <Button onClick={handleSave} variant="contained" disabled={saving || hasInvalidRow || !request}>
          {saving ? '儲存中...' : '儲存'}
        </Button>
      </DialogActions>
    </Dialog>
  );
};

export default BusinessTripClockTimesModal;
