import { Request, Response } from 'express';
import { config } from '../config';
import { authenticateCronToken, isValidCronToken } from './cronAuth';

const mockResponse = () => {
  const res: Partial<Response> & { statusCode?: number; body?: unknown } = {};
  res.status = jest.fn((code: number) => { res.statusCode = code; return res as Response; });
  res.json = jest.fn((body: unknown) => { res.body = body; return res as Response; });
  return res;
};

const call = (headers: Record<string, string>) => {
  const req = { headers, originalUrl: '/api/cron/attendance/scan' } as unknown as Request;
  const res = mockResponse();
  const next = jest.fn();
  authenticateCronToken(req, res as Response, next);
  return { res, next };
};

describe('isValidCronToken', () => {
  it('accepts only the exact configured token', () => {
    expect(isValidCronToken('s3cret', 's3cret')).toBe(true);
    expect(isValidCronToken('s3cre', 's3cret')).toBe(false);
    expect(isValidCronToken('S3CRET', 's3cret')).toBe(false);
    expect(isValidCronToken(undefined, 's3cret')).toBe(false);
    expect(isValidCronToken(['s3cret'], 's3cret')).toBe(false);
  });

  it('never accepts anything when no token is configured', () => {
    expect(isValidCronToken('', '')).toBe(false);
  });
});

describe('authenticateCronToken', () => {
  const original = config.cronToken;
  afterEach(() => {
    config.cronToken = original;
    jest.restoreAllMocks();
  });

  it('lets the scheduler through with the right x-cron-token', () => {
    config.cronToken = 's3cret';
    const { res, next } = call({ 'x-cron-token': 's3cret' });

    expect(next).toHaveBeenCalledTimes(1);
    expect(res.status).not.toHaveBeenCalled();
  });

  it('rejects a missing or wrong token with 401', () => {
    config.cronToken = 's3cret';

    const attempts: Record<string, string>[] = [{}, { 'x-cron-token': 'super_secret' }];
    for (const headers of attempts) {
      const { res, next } = call(headers);
      expect(next).not.toHaveBeenCalled();
      expect(res.statusCode).toBe(401);
    }
  });

  it('fails closed with 503 when CRON_TOKEN is not configured', () => {
    config.cronToken = '';
    jest.spyOn(console, 'error').mockImplementation(() => {});

    const { res, next } = call({ 'x-cron-token': '' });

    expect(next).not.toHaveBeenCalled();
    expect(res.statusCode).toBe(503);
  });
});
