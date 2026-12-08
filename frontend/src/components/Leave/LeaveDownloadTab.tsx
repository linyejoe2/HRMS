import React, { useState, useEffect } from 'react';
import {
  Box,
  Card,
  CardContent,
  Typography,
  FormControl,
  InputLabel,
  Select,
  MenuItem,
  Button,
  TextField,
  Autocomplete,
  Stack,
  Divider,
  CircularProgress
} from '@mui/material';
import { Download as DownloadIcon } from '@mui/icons-material';
import { DatePicker } from '@mui/x-date-pickers/DatePicker';
import { LocalizationProvider } from '@mui/x-date-pickers/LocalizationProvider';
import { AdapterDayjs } from '@mui/x-date-pickers/AdapterDayjs';
import dayjs, { Dayjs } from 'dayjs';
import { Employee } from '../../types';
import { employeeAPI, leaveReportAPI } from '../../services/api';
import { toast } from 'react-toastify';

type DocumentType = 'leave_summary' | 'leave_record' | "annual_leave_summary";

const LeaveDownloadTab: React.FC = () => {
  const [documentType, setDocumentType] = useState<DocumentType>('leave_summary');
  const [selectedYear, setSelectedYear] = useState<number>(2026);
  const [selectedMonth, setSelectedMonth] = useState<number>(1);
  // const [selectedYear, setSelectedYear] = useState<number>(new Date().getFullYear());
  // const [selectedMonth, setSelectedMonth] = useState<number>(new Date().getMonth() + 1);
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [selectedEmployee, setSelectedEmployee] = useState<Employee | null>(null);
  const [startDate, setStartDate] = useState<Dayjs | null>(dayjs(`${dayjs().year() - 1}-12-24`));
  const [endDate, setEndDate] = useState<Dayjs | null>(dayjs(`${dayjs().year()}-12-23`));
  const [loading, setLoading] = useState(false);
  const [employeesLoading, setEmployeesLoading] = useState(false);

  // Generate year options (current year and past 5 years)
  const currentYear = new Date().getFullYear();
  const yearOptions = Array.from({ length: 6 }, (_, i) => currentYear - i)

  // Load employees when document type changes to leave_record
  useEffect(() => {
    if (documentType === 'leave_record') {
      loadEmployees();
    }
  }, [documentType]);

  const loadEmployees = async () => {
    try {
      setEmployeesLoading(true);
      const response = await employeeAPI.getAll(1, 1000);
      setEmployees(response.data.data.employees);
    } catch (error) {
      console.error('Error loading employees:', error);
      toast.error('無法載入員工列表');
    } finally {
      setEmployeesLoading(false);
    }
  };

  const handleYearQuickSelect = (year: number) => {
    setStartDate(dayjs(`${year - 1}-12-24`));
    setEndDate(dayjs(`${year}-12-23`));
  };

  const handleDownload = async () => {
    try {
      setLoading(true);

      if (documentType === 'leave_summary') {
        const blob = await leaveReportAPI.downloadSummary(selectedYear, selectedMonth);
        const mm = String(selectedMonth).padStart(2, '0');
        downloadBlob(blob, `請假總表_${selectedYear}_${mm}.xlsx`);
        toast.success('請假總表下載成功');
      } else if (documentType === "annual_leave_summary") {
        const blob = await leaveReportAPI.downloadAnnualLeaveSummary(selectedYear, selectedMonth);
        const mm = String(selectedMonth).padStart(2, '0');
        downloadBlob(blob, `特休表_${selectedYear}_${mm}.xlsx`);
        toast.success('特休表下載成功');
      } else {
        if (!selectedEmployee) {
          toast.error('請選擇員工');
          return;
        }
        if (!startDate || !endDate) {
          toast.error('請選擇日期範圍');
          return;
        }

        const blob = await leaveReportAPI.downloadEmployeeReport(
          selectedEmployee.empID,
          startDate.format('YYYY-MM-DD'),
          endDate.format('YYYY-MM-DD')
        );
        downloadBlob(blob, `請假表_${selectedEmployee.empID}_${selectedEmployee.name}_${startDate.format('YYYYMMDD')}_${endDate.format('YYYYMMDD')}.xlsx`);
        toast.success('請假表下載成功');
      }
    } catch (error: any) {
      console.error('Error downloading report:', error);
      toast.error(error.response?.data?.message || '下載失敗');
    } finally {
      setLoading(false);
    }
  };

  const downloadBlob = (blob: Blob, filename: string) => {
    const url = window.URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    window.URL.revokeObjectURL(url);
  };

  return (
    <LocalizationProvider dateAdapter={AdapterDayjs}>
      <Box>
        <Card>
          <CardContent>
            <Typography variant="h6" gutterBottom>
              表單下載
            </Typography>
            <Typography variant="body2" color="text.secondary" sx={{ mb: 3 }}>
              選擇要下載的表單類型和篩選條件
            </Typography>

            <Stack spacing={3}>
              {/* Document Type Selection */}
              <FormControl fullWidth>
                <InputLabel id="document-type-label">表單類型</InputLabel>
                <Select
                  labelId="document-type-label"
                  value={documentType}
                  label="表單類型"
                  onChange={(e) => setDocumentType(e.target.value as DocumentType)}
                >
                  <MenuItem value="leave_summary">請假總表</MenuItem>
                  <MenuItem value="annual_leave_summary">特休表</MenuItem>
                  <MenuItem value="leave_record">請假表</MenuItem>
                </Select>
              </FormControl>

              <Divider />

              {/* Document-specific filters */}
              {documentType === 'leave_summary' && (
                <Box>
                  <Typography variant="subtitle2" gutterBottom>
                    請假總表
                  </Typography>
                  <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
                    匯出所有員工指定月份的假別統計：特休及台幹之返台假的總時數、休餘、已休，以及當月各假別時數（病假、事假、婚假、喪假、生理假、公假、公傷、產假、產檢假、陪產假、安胎假、育嬰留停）
                  </Typography>

                  <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
                    <FormControl fullWidth>
                      <InputLabel id="year-select-label">選擇年份</InputLabel>
                      <Select
                        labelId="year-select-label"
                        value={selectedYear}
                        label="選擇年份"
                        onChange={(e) => setSelectedYear(e.target.value as number)}
                      >
                        {yearOptions.map((year) => (
                          <MenuItem key={year} value={year}>
                            {year} 年
                          </MenuItem>
                        ))}
                      </Select>
                    </FormControl>

                    <FormControl fullWidth>
                      <InputLabel id="month-select-label">選擇月份</InputLabel>
                      <Select
                        labelId="month-select-label"
                        value={selectedMonth}
                        label="選擇月份"
                        onChange={(e) => setSelectedMonth(e.target.value as number)}
                      >
                        {Array.from({ length: 12 }, (_, i) => i + 1).map((m) => (
                          <MenuItem key={m} value={m}>
                            {m} 月
                          </MenuItem>
                        ))}
                      </Select>
                    </FormControl>
                  </Stack>
                </Box>
              )}
              {documentType === 'annual_leave_summary' && (
                <Box>
                  <Typography variant="subtitle2" gutterBottom>
                    特休表
                  </Typography>
                  <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
                    匯出所有員工在指定年份的特休天數
                  </Typography>

                  <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
                    <FormControl fullWidth>
                      <InputLabel id="year-select-label">選擇年份</InputLabel>
                      <Select
                        labelId="year-select-label"
                        value={selectedYear}
                        label="選擇年份"
                        onChange={(e) => setSelectedYear(e.target.value as number)}
                      >
                        {yearOptions.map((year) => (
                          <MenuItem key={year} value={year}>
                            {year} 年
                          </MenuItem>
                        ))}
                      </Select>
                    </FormControl>

                    <FormControl fullWidth sx={{ display: "none" }}>
                      <InputLabel id="month-select-label">選擇月份</InputLabel>
                      <Select
                        labelId="month-select-label"
                        value={selectedMonth}
                        label="選擇月份"
                        onChange={(e) => setSelectedMonth(e.target.value as number)}
                      >
                        {Array.from({ length: 12 }, (_, i) => i + 1).map((m) => (
                          <MenuItem key={m} value={m}>
                            {m} 月
                          </MenuItem>
                        ))}
                      </Select>
                    </FormControl>
                  </Stack>
                </Box>
              )}

              {documentType === 'leave_record' && (
                <Box>
                  <Typography variant="subtitle2" gutterBottom>
                    請假表
                  </Typography>
                  <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
                    匯出單一員工在指定期間內的所有已核准請假紀錄
                  </Typography>

                  <Stack spacing={2}>
                    {/* Employee Selection */}
                    <Autocomplete
                      options={employees}
                      getOptionLabel={(option) => `${option.empID} - ${option.name}`}
                      value={selectedEmployee}
                      onChange={(_, newValue) => setSelectedEmployee(newValue)}
                      loading={employeesLoading}
                      renderInput={(params) => (
                        <TextField
                          {...params}
                          label="選擇員工"
                          InputProps={{
                            ...params.InputProps,
                            endAdornment: (
                              <>
                                {employeesLoading ? <CircularProgress color="inherit" size={20} /> : null}
                                {params.InputProps.endAdornment}
                              </>
                            ),
                          }}
                        />
                      )}
                    />

                    {/* Quick Year Selection */}
                    <Box sx={{ display: "none" }}>
                      <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>
                        快速選擇年份：
                      </Typography>
                      <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap>
                        {yearOptions.slice(0, 1).map((year) => (
                          <Button
                            key={year}
                            variant="outlined"
                            size="small"
                            onClick={() => handleYearQuickSelect(year)}
                          >
                            {year} 年
                          </Button>
                        ))}
                      </Stack>
                    </Box>

                    {/* Date Range */}
                    <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
                      <DatePicker
                        label="開始日期"
                        value={startDate}
                        onChange={(newValue) => setStartDate(newValue)}
                        minDate={dayjs('2025-12-24')}
                        slotProps={{
                          textField: { fullWidth: true }
                        }}
                      />
                      <DatePicker
                        label="結束日期"
                        value={endDate}
                        onChange={(newValue) => setEndDate(newValue)}
                        minDate={dayjs('2025-12-25')}
                        slotProps={{
                          textField: { fullWidth: true }
                        }}
                      />
                    </Stack>
                  </Stack>
                </Box>
              )}

              <Divider />

              {/* Download Button */}
              <Button
                variant="contained"
                size="large"
                startIcon={loading ? <CircularProgress size={20} color="inherit" /> : <DownloadIcon />}
                onClick={handleDownload}
                disabled={loading || (documentType === 'leave_record' && (!selectedEmployee || !startDate || !endDate))}
                sx={{ alignSelf: 'flex-start' }}
              >
                {loading ? '下載中...' : '下載 Excel'}
              </Button>
            </Stack>
          </CardContent>
        </Card>
      </Box>
    </LocalizationProvider>
  );
};

export default LeaveDownloadTab;
