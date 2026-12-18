import type { NextFunction, Request, Response } from 'express';

/** Accept JSON booleans and their exact string forms, without coercing other values. */
export function normalizeProgramIsActive(req: Request, res: Response, next: NextFunction): void {
  const input = req.body?.is_active;
  if (input === undefined) { next(); return; }
  if (input === true || input === 'true') req.body.is_active = true;
  else if (input === false || input === 'false') req.body.is_active = false;
  else {
    res.status(400).json({ success: false, error: 'Invalid program data', errors: [
      { type: 'field', msg: 'is_active must be a boolean', path: 'is_active', location: 'body' },
    ] });
    return;
  }
  next();
}
