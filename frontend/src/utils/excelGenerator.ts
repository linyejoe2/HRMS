import * as XLSX from 'xlsx';
import dayjs from 'dayjs';
import { BusinessTripRequest } from '../types';
import { formatClockTime, getClockTimeDisplayRows } from './businessTripClockTimes';

/**
 * One sheet row per trip day with the registered clock-in/out (blank = not registered).
 * Legacy trips list only their recorded entries.
 */
export const buildBusinessTripClockTimesRows = (businessTripRequest: BusinessTripRequest) =>
  getClockTimeDisplayRows(businessTripRequest).map((row, index) => ({
    '編號': `#${businessTripRequest.sequenceNumber || 'N/A'}`,
    '員工編號': businessTripRequest.empID,
    '姓名': businessTripRequest.name,
    '目的地': businessTripRequest.destination,
    '洽辦對象': businessTripRequest.contactPerson || '-',
    '天數': `第 ${index + 1} 天`,
    '日期': row.date.replace(/-/g, '/'),
    '上班時間': formatClockTime(row.clockIn),
    '下班時間': formatClockTime(row.clockOut)
  }));

// Downloads a per-day breakdown of a business trip's registered clock-in/out times.
// No-op when there are no rows (legacy trip with nothing recorded).
export const generateBusinessTripClockTimesExcel = (businessTripRequest: BusinessTripRequest): void => {
  const excelData = buildBusinessTripClockTimesRows(businessTripRequest);
  if (excelData.length === 0) return;

  const worksheet = XLSX.utils.json_to_sheet(excelData);
  worksheet['!cols'] = [
    { wch: 10 }, // 編號
    { wch: 10 }, // 員工編號
    { wch: 10 }, // 姓名
    { wch: 14 }, // 目的地
    { wch: 14 }, // 洽辦對象
    { wch: 8 },  // 天數
    { wch: 12 }, // 日期
    { wch: 10 }, // 上班時間
    { wch: 10 }  // 下班時間
  ];

  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, '上下班時間');

  const startDate = dayjs(businessTripRequest.tripStart).format('YYYY_MM_DD');
  const filename = `因公免刷卡上下班時間_${startDate}_${businessTripRequest.name}.xlsx`;

  XLSX.writeFile(workbook, filename);
};
