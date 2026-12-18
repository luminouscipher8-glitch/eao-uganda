import type { Request, Response, NextFunction } from 'express';
import {
  body as expressBody,
  param as expressParam,
  validationResult,
} from 'express-validator';

// express-validator's chain type is structurally compatible at runtime but does not
// satisfy the repository's Express 4 type declarations under strict compilation.
export const body: (...args: Parameters<typeof expressBody>) => any = (...args) =>
  expressBody(...args) as any;

export const param: (...args: Parameters<typeof expressParam>) => any = (...args) =>
  expressParam(...args) as any;

export { validationResult };

export function rejectInvalidRequest(req: Request, res: Response, next: NextFunction): void {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    res.status(400).json({ success: false, error: 'Invalid request', errors: errors.array().map(({ msg, path }: any) => ({ field: path, message: msg })) });
    return;
  }
  next();
}

export function requirePaymentsEnabled(_req: Request, res: Response, next: NextFunction): void {
  if (process.env.ENABLE_PESAPAL?.toLowerCase() === 'false') {
    res.status(503).json({ success: false, error: 'Payment processing is disabled' });
    return;
  }
  next();
}
