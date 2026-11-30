import type { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import { Prisma } from './db';
export interface Account {
  user_id: number;
  role_id: number;
  username: string;
  email: string;
  full_name: string;
}
declare global {
  namespace Express {
    interface Request {
      user: Account;
      tokenHash: string;
      tokenExpiry: number;
    }
  }
}
export class HttpError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}
export const required = (condition: unknown, message = 'Record not found.'): asserts condition => {
  if (!condition) throw new HttpError(404, message);
};
export function errorHandler(error: unknown, _req: Request, res: Response, next: NextFunction) {
  if (res.headersSent) return next(error);
  if (error instanceof z.ZodError)
    return res.status(400).json({
      success: false,
      message: error.issues[0]?.message || 'Invalid input.',
      issues: error.issues.map((i) => ({ path: i.path.join('.'), message: i.message })),
    });
  if (error instanceof HttpError)
    return res.status(error.status).json({ success: false, message: error.message });
  if (error instanceof Prisma.PrismaClientKnownRequestError) {
    const status =
      error.code === 'P2002' ? 409 : ['P2003', 'P2004', 'P2000'].includes(error.code) ? 400 : 500;
    return res.status(status).json({
      success: false,
      message:
        status === 409
          ? 'Email, username or location is already registered.'
          : status === 400
            ? 'Check the details and try again.'
            : 'The request could not be completed. Please try again.',
    });
  }
  const type = error && typeof error === 'object' && 'type' in error ? error.type : '';
  console.error('Request failed:', error instanceof Error ? error.name : 'Unknown');
  return res
    .status(
      type === 'entity.parse.failed'
        ? 400
        : type === 'entity.too.large'
          ? 413
          : type === 'encoding.unsupported'
            ? 415
            : 500,
    )
    .json({
      success: false,
      message:
        type === 'entity.parse.failed'
          ? 'Invalid JSON body'
          : type === 'entity.too.large'
            ? 'Request body is too large.'
            : type === 'encoding.unsupported'
              ? 'Compressed request bodies are not supported.'
              : 'The request could not be completed. Please try again.',
    });
}
