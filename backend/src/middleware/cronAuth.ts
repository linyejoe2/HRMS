import { Request, Response, NextFunction } from 'express';
import { createHash, timingSafeEqual } from 'crypto';
import { config } from '../config';

export const CRON_TOKEN_HEADER = 'x-cron-token';

const digest = (value: string) => createHash('sha256').update(value).digest();

/** Constant-time comparison of a presented token with the configured one. */
export const isValidCronToken = (presented: unknown, expected: string): boolean =>
  typeof presented === 'string' && expected.length > 0 && timingSafeEqual(digest(presented), digest(expected));

/**
 * Auth for /api/cron/*: the ofelia scheduler container sends the shared
 * CRON_TOKEN in the x-cron-token header. Fails closed when CRON_TOKEN is unset.
 */
export const authenticateCronToken = (req: Request, res: Response, next: NextFunction): void => {
  if (!config.cronToken) {
    console.error('❌ CRON_TOKEN is not set; rejecting scheduled job trigger', req.originalUrl);
    res.status(503).json({ error: true, message: '排程權杖未設定' });
    return;
  }

  if (!isValidCronToken(req.headers[CRON_TOKEN_HEADER], config.cronToken)) {
    res.status(401).json({ error: true, message: '無效的排程權杖' });
    return;
  }

  next();
};
