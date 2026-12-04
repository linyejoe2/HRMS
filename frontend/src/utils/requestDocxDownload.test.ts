import { describe, it, expect, vi, beforeEach } from 'vitest';

vi.mock('./docxGenerator', () => ({
  generateLeaveRequestDocx: vi.fn(),
  generatePostClockRequestDocx: vi.fn(),
  generateBusinessTripRequestDocx: vi.fn(),
  generateOfficialBusinessRequestDocx: vi.fn()
}));
vi.mock('react-toastify', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

import { toast } from 'react-toastify';
import * as generator from './docxGenerator';
import { REQUEST_FORM_NAMES, RequestDocxType, downloadRequestDocx, getDownloadLabel } from './requestDocxDownload';

const generatorFor: Record<RequestDocxType, ReturnType<typeof vi.fn>> = {
  leave: vi.mocked(generator.generateLeaveRequestDocx),
  postClock: vi.mocked(generator.generatePostClockRequestDocx),
  businessTrip: vi.mocked(generator.generateBusinessTripRequestDocx),
  officialBusiness: vi.mocked(generator.generateOfficialBusinessRequestDocx)
};

beforeEach(() => {
  vi.clearAllMocks();
  vi.spyOn(console, 'error').mockImplementation(() => {});
});

describe('downloadRequestDocx', () => {
  it.each(Object.keys(generatorFor) as RequestDocxType[])('routes %s to its own form generator', async (type) => {
    const request = { _id: `id-${type}`, sequenceNumber: 7 } as any;
    generatorFor[type].mockResolvedValue(undefined);

    await expect(downloadRequestDocx(type, request)).resolves.toBe(true);

    expect(generatorFor[type]).toHaveBeenCalledWith(request);
    for (const [other, fn] of Object.entries(generatorFor)) {
      if (other !== type) expect(fn).not.toHaveBeenCalled();
    }
    expect(toast.success).toHaveBeenCalledWith(`${REQUEST_FORM_NAMES[type]}下載成功`);
  });

  it('reports a failed download instead of throwing', async () => {
    generatorFor.businessTrip.mockRejectedValue(new Error('無法載入因公免刷卡申請範本 (HTTP 404)'));

    await expect(downloadRequestDocx('businessTrip', {} as any)).resolves.toBe(false);

    expect(toast.error).toHaveBeenCalledWith('下載失敗: 無法載入因公免刷卡申請範本 (HTTP 404)');
    expect(toast.success).not.toHaveBeenCalled();
  });
});

describe('getDownloadLabel', () => {
  it('names the form being downloaded', () => {
    expect(getDownloadLabel('leave')).toBe('下載請假單');
    expect(getDownloadLabel('postClock')).toBe('下載補單申請單');
    expect(getDownloadLabel('businessTrip')).toBe('下載因公免刷卡申請單');
    expect(getDownloadLabel('officialBusiness')).toBe('下載外出申請單');
  });
});
