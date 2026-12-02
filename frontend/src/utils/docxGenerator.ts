import PizZip from 'pizzip';
import Docxtemplater from 'docxtemplater';
import dayjs from 'dayjs';
import { LeaveRequest, PostClockRequest, BusinessTripRequest, OfficialBusinessRequest } from '../types';
import { toTaipeiString } from '@/utils/util/utility';
import { employeeAPI } from '@/services/api';

export const generateLeaveRequestDocx = async (leaveRequest: LeaveRequest): Promise<void> => {
  try {
    // Load the template file from public directory
    const templateUrl = '/templates/leaveRequest.docx';
    const response = await fetch(templateUrl);

    if (!response.ok) {
      throw new Error(`無法載入請假單範本 (HTTP ${response.status})`);
    }

    const arrayBuffer = await response.arrayBuffer();

    // Check if we got a valid arrayBuffer
    if (!arrayBuffer || arrayBuffer.byteLength === 0) {
      throw new Error('請假單範本文件為空或無法讀取');
    }

    console.log('Template file size:', arrayBuffer.byteLength, 'bytes');

    const zip = new PizZip(arrayBuffer);
    const options = { linebreaks: true };
    const doc = new Docxtemplater(zip, options);
    // const doc = new Docxtemplater().loadZip(zip);

    // Calculate leave duration in a more readable format
    // const leave = new Date(leaveRequest.leaveStart);
    // const endDate = new Date(leaveRequest.leaveEnd);
    // const duration = `${leaveRequest.hour}小時${leaveRequest.minutes}分鐘`;

    // Only show the manager's name once they've actually approved the request.
    // Resolved from the requester's assigned manager (Employee.manager), not
    // leaveRequest.manager which is only set once a manager has acted.
    let managerName = '';
    if (leaveRequest.managerApproveStatus === 'approved') {
      const requesterEmployee = (await employeeAPI.getByEmpID(leaveRequest.empID)).data.data.employee;
      managerName = requesterEmployee.manager ? await employeeAPI.getNameById(requesterEmployee.manager) : '';
    }
    const templateData = {
      ...leaveRequest,
      day: Number((parseInt(leaveRequest.hour) / 8).toFixed(2)),
      leaveStart: toTaipeiString(leaveRequest.leaveStart),
      leaveEnd: toTaipeiString(leaveRequest.leaveEnd),
      substituteName: await employeeAPI.getNameById(leaveRequest.substitute),
      managerName
    }
    // // Prepare template data
    // const templateData = {
    //   name: leaveRequest.name,
    //   empID: leaveRequest.empID,
    //   department: leaveRequest.department || '',
    //   leaveType: leaveRequest.leaveType,
    //   reason: leaveRequest.reason,
    // };

    // Fill the template with data
    doc.setData(templateData);

    try {
      doc.render();
    } catch (error) {
      console.error('DOCX 渲染錯誤：', error);
      throw new Error('請假單範本處理失敗，請檢查範本格式');
    }

    // Generate the document
    const output = doc.getZip().generate({
      type: 'blob',
      mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    });

    // Create download link
    const link = document.createElement('a');
    link.href = URL.createObjectURL(output);
    link.download = `請假單_${leaveRequest.YYYY}_${leaveRequest.mm}_${leaveRequest.DD}_${leaveRequest.name}.docx`;

    // Trigger download
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);

    // Clean up the object URL
    URL.revokeObjectURL(link.href);

  } catch (error) {
    console.error('生成請假單失敗：', error);
    throw error;
  }
};

export const generatePostClockRequestDocx = async (postClockRequest: PostClockRequest): Promise<void> => {
  try {
    // Load the template file from public directory
    const templateUrl = '/templates/postClockRequest.docx';
    const response = await fetch(templateUrl);

    if (!response.ok) {
      throw new Error(`無法載入補單申請範本 (HTTP ${response.status})`);
    }

    const arrayBuffer = await response.arrayBuffer();

    // Check if we got a valid arrayBuffer
    if (!arrayBuffer || arrayBuffer.byteLength === 0) {
      throw new Error('補單申請範本文件為空或無法讀取');
    }

    console.log('Template file size:', arrayBuffer.byteLength, 'bytes');

    const zip = new PizZip(arrayBuffer);
    const doc = new Docxtemplater().loadZip(zip);

    const createdDate = dayjs(postClockRequest.createdAt || undefined);
    const clockTypeLabel = postClockRequest.clockType === 'in'
      ? '上班'
      : postClockRequest.clockType === 'out'
        ? '下班'
        : '上下班';
    // Only show the manager's name once they've actually approved the request.
    // Resolved from the requester's assigned manager (Employee.manager), not
    // postClockRequest.manager which is only set once a manager has acted.
    let managerName = '';
    if (postClockRequest.managerApproveStatus === 'approved') {
      const requesterEmployee = (await employeeAPI.getByEmpID(postClockRequest.empID)).data.data.employee;
      managerName = requesterEmployee.manager ? await employeeAPI.getNameById(requesterEmployee.manager) : '';
    }
    const templateData = {
      ...postClockRequest,
      time: postClockRequest.clockType != 'out' ? `上班: ${dayjs(postClockRequest.time).format('YYYY/MM/DD HH:mm')}` : `下班: ${dayjs(postClockRequest.time).format('YYYY/MM/DD HH:mm')}`,
      time2: postClockRequest.time2 ? `下班: ${dayjs(postClockRequest.time2).format('YYYY/MM/DD HH:mm')}` : "",
      // time: dayjs(postClockRequest.time).format('YYYY/MM/DD HH:mm'),
      // date2: postClockRequest.date2 ? dayjs(postClockRequest.date2).format('YYYY/MM/DD') : '',
      // time2: postClockRequest.time2 ? "-" + dayjs(postClockRequest.time2).format('HH:mm') : '',
      type: clockTypeLabel,
      sequenceNumber: `#${postClockRequest.sequenceNumber || 'N/A'}`,
      YYYY: createdDate.format('YYYY'),
      mm: createdDate.format('MM'),
      DD: createdDate.format('DD'),
      witnessName: await employeeAPI.getNameById(postClockRequest.witness),
      managerName
    };

    // if (postClockRequest.time2) templateData.time2 = `下班: ${dayjs(postClockRequest.time2).format('YYYY/MM/DD HH:mm')}`

    // Fill the template with data
    doc.setData(templateData);

    try {
      doc.render();
    } catch (error) {
      console.error('DOCX 渲染錯誤：', error);
      throw new Error('補單申請範本處理失敗，請檢查範本格式');
    }

    // Generate the document
    const output = doc.getZip().generate({
      type: 'blob',
      mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    });

    // Create download link
    const link = document.createElement('a');
    link.href = URL.createObjectURL(output);
    const dateStr = dayjs(postClockRequest.date).format('YYYY_MM_DD');
    link.download = `補單_${dateStr}_${postClockRequest.name}.docx`;

    // Trigger download
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);

    // Clean up the object URL
    URL.revokeObjectURL(link.href);

  } catch (error) {
    console.error('生成補單申請失敗：', error);
    throw error;
  }
};

export const generateBusinessTripRequestDocx = async (businessTripRequest: BusinessTripRequest): Promise<void> => {
  try {
    // Load the template file from public directory
    const templateUrl = '/templates/businessTripRequest.docx';
    const response = await fetch(templateUrl);

    if (!response.ok) {
      throw new Error(`無法載入因公免刷卡申請範本 (HTTP ${response.status})`);
    }

    const arrayBuffer = await response.arrayBuffer();

    // Check if we got a valid arrayBuffer
    if (!arrayBuffer || arrayBuffer.byteLength === 0) {
      throw new Error('因公免刷卡申請範本文件為空或無法讀取');
    }

    console.log('Template file size:', arrayBuffer.byteLength, 'bytes');

    const zip = new PizZip(arrayBuffer);
    const doc = new Docxtemplater().loadZip(zip);

    const createdDate = new Date(businessTripRequest.createdAt || Date.now());
    // Only show the manager's name once they've actually approved the request.
    // Resolved from the requester's assigned manager (Employee.manager), not
    // businessTripRequest.manager which is only set once a manager has acted.
    let managerName = '';
    if (businessTripRequest.managerApproveStatus === 'approved') {
      const requesterEmployee = (await employeeAPI.getByEmpID(businessTripRequest.empID)).data.data.employee;
      managerName = requesterEmployee.manager ? await employeeAPI.getNameById(requesterEmployee.manager) : '';
    }
    const templateData = {
      ...businessTripRequest,
      YYYY: createdDate.getFullYear(),
      transportation: businessTripRequest.transportation ? businessTripRequest.transportation : "",
      mm: String(createdDate.getMonth() + 1).padStart(2, '0'),
      DD: String(createdDate.getDate()).padStart(2, '0'),
      start: new Date(businessTripRequest.tripStart).toLocaleString('zh-TW'),
      end: new Date(businessTripRequest.tripEnd).toLocaleString('zh-TW'),
      estimatedCost: businessTripRequest.estimatedCost
        ? `NT$ ${businessTripRequest.estimatedCost.toLocaleString()}`
        : '-',
      sequenceNumber: `#${businessTripRequest.sequenceNumber || 'N/A'}`,
      managerName
    };

    // Fill the template with data
    doc.setData(templateData);

    try {
      doc.render();
    } catch (error) {
      console.error('DOCX 渲染錯誤：', error);
      throw new Error('因公免刷卡申請範本處理失敗，請檢查範本格式');
    }

    // Generate the document
    const output = doc.getZip().generate({
      type: 'blob',
      mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    });

    // Create download link
    const link = document.createElement('a');
    link.href = URL.createObjectURL(output);
    const startDate = new Date(businessTripRequest.tripStart).toLocaleDateString('zh-TW').replace(/\//g, '_');
    link.download = `因公免刷卡單_${startDate}_${businessTripRequest.name}.docx`;

    // Trigger download
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);

    // Clean up the object URL
    URL.revokeObjectURL(link.href);

  } catch (error) {
    console.error('生成因公免刷卡申請失敗：', error);
    throw error;
  }
};

export const generateOfficialBusinessRequestDocx = async (officialBusinessRequest: OfficialBusinessRequest): Promise<void> => {
  try {
    // Load the template file from public directory
    const templateUrl = '/templates/officialBusiness.docx';
    const response = await fetch(templateUrl);

    if (!response.ok) {
      throw new Error(`無法載入外出申請範本 (HTTP ${response.status})`);
    }

    const arrayBuffer = await response.arrayBuffer();

    // Check if we got a valid arrayBuffer
    if (!arrayBuffer || arrayBuffer.byteLength === 0) {
      throw new Error('外出申請範本文件為空或無法讀取');
    }

    console.log('Template file size:', arrayBuffer.byteLength, 'bytes');

    const zip = new PizZip(arrayBuffer);
    const doc = new Docxtemplater().loadZip(zip);

    const createdDate = dayjs(officialBusinessRequest.createdAt || undefined);
    // Only show the manager's name once they've actually approved the request.
    // Resolved from the applicant's assigned manager (Employee.manager), not
    // officialBusinessRequest.manager which is only set once a manager has acted.
    let managerName = '';
    if (officialBusinessRequest.managerApproveStatus === 'approved') {
      const requesterEmployee = (await employeeAPI.getByEmpID(officialBusinessRequest.applicant)).data.data.employee;
      managerName = requesterEmployee.manager ? await employeeAPI.getNameById(requesterEmployee.manager) : '';
    }
    const templateData = {
      name: officialBusinessRequest.applicantName,
      members: officialBusinessRequest.participantNames.join("\n"),
      licensePlate: officialBusinessRequest.licensePlate || '-',
      startTime: dayjs(officialBusinessRequest.startTime).format('YYYY/MM/DD HH:mm'),
      endTime: officialBusinessRequest.endTime ? dayjs(officialBusinessRequest.endTime).format('YYYY/MM/DD HH:mm') : '',
      reason: officialBusinessRequest.purpose,
      YYYY: createdDate.format('YYYY'),
      mm: createdDate.format('MM'),
      DD: createdDate.format('DD'),
      managerName
    };

    // Fill the template with data
    doc.setData(templateData);

    try {
      doc.render();
    } catch (error) {
      console.error('DOCX 渲染錯誤：', error);
      throw new Error('外出申請範本處理失敗，請檢查範本格式');
    }

    // Generate the document
    const output = doc.getZip().generate({
      type: 'blob',
      mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    });

    // Create download link
    const link = document.createElement('a');
    link.href = URL.createObjectURL(output);
    const startDate = dayjs(officialBusinessRequest.startTime).format('YYYY_MM_DD');
    link.download = `外出申請_${startDate}_${officialBusinessRequest.applicantName}.docx`;

    // Trigger download
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);

    // Clean up the object URL
    URL.revokeObjectURL(link.href);

  } catch (error) {
    console.error('生成外出申請失敗：', error);
    throw error;
  }
};

// const getStatusText = (status: string): string => {
//   switch (status) {
//     case 'created':
//       return '待審核';
//     case 'approved':
//       return '已核准';
//     case 'rejected':
//       return '已拒絕';
//     default:
//       return status;
//   }
// };