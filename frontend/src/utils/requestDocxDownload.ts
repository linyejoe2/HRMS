import { toast } from 'react-toastify';
import {
  BusinessTripRequest,
  LeaveRequest,
  OfficialBusinessRequest,
  PendingManagerRequestType,
  PostClockRequest
} from '../types';
import {
  generateBusinessTripRequestDocx,
  generateLeaveRequestDocx,
  generateOfficialBusinessRequestDocx,
  generatePostClockRequestDocx
} from './docxGenerator';

// One entry point for downloading any request's DOCX form, used by the 審核中心
// lists' 下載 action (forms kept for 備查).

export type RequestDocxType = PendingManagerRequestType;

export interface RequestByType {
  leave: LeaveRequest;
  postClock: PostClockRequest;
  businessTrip: BusinessTripRequest;
  officialBusiness: OfficialBusinessRequest;
}

export const REQUEST_FORM_NAMES: Record<RequestDocxType, string> = {
  leave: '請假單',
  postClock: '補單申請單',
  businessTrip: '因公免刷卡申請單',
  officialBusiness: '外出申請單'
};

export const getDownloadLabel = (type: RequestDocxType) => `下載${REQUEST_FORM_NAMES[type]}`;

const generators: { [K in RequestDocxType]: (request: RequestByType[K]) => Promise<void> } = {
  leave: generateLeaveRequestDocx,
  postClock: generatePostClockRequestDocx,
  businessTrip: generateBusinessTripRequestDocx,
  officialBusiness: generateOfficialBusinessRequestDocx
};

/** Generates and downloads the form; reports the outcome with a toast. Resolves true on success. */
export const downloadRequestDocx = async <K extends RequestDocxType>(type: K, request: RequestByType[K]): Promise<boolean> => {
  const generate = generators[type] as (request: RequestByType[K]) => Promise<void>;
  try {
    await generate(request);
    toast.success(`${REQUEST_FORM_NAMES[type]}下載成功`);
    return true;
  } catch (error) {
    console.error(`Error downloading ${type} request:`, error);
    toast.error('下載失敗: ' + (error as Error).message);
    return false;
  }
};
