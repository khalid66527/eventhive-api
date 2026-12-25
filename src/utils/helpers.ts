import bcrypt from 'bcrypt';
import type { Response } from 'express';
import jwt, { type SignOptions } from 'jsonwebtoken';
import { z } from 'zod';
import { env } from '../config/env';
import type { AuthPayload, UserRole } from './express';

const SALT_ROUNDS = 10;
const VALID_ROLES = new Set<UserRole>(['attendee', 'organizer']);

export const idParamSchema = z.object({
  id: z
    .string()
    .trim()
    .regex(/^[1-9]\d*$/, 'ID must be a positive integer')
    .transform((val) => Number(val))
    .refine((val) => Number.isSafeInteger(val), 'ID is out of safe integer range'),
});

export type IdParam = z.infer<typeof idParamSchema>;

export function sendSuccess<T>(
  res: Response,
  statusCode: number,
  message: string,
  data: T
): Response {
  return res.status(statusCode).json({
    success: true,
    message,
    data,
  });
}

export async function hashPassword(plainPassword: string): Promise<string> {
  return bcrypt.hash(plainPassword, SALT_ROUNDS);
}

export async function comparePassword(
  plainPassword: string,
  hashedPassword: string
): Promise<boolean> {
  return bcrypt.compare(plainPassword, hashedPassword);
}

export function signToken(payload: AuthPayload): string {
  const options: SignOptions = {
    expiresIn: env.jwtExpiresIn as SignOptions['expiresIn'],
  };
  return jwt.sign({ id: payload.id, role: payload.role }, env.jwtSecret, options);
}

export function verifyToken(token: string): AuthPayload {
  const decoded = jwt.verify(token, env.jwtSecret);

  if (typeof decoded !== 'object' || decoded === null) {
    throw new Error('Invalid token payload');
  }

  const { id, role } = decoded as { id?: unknown; role?: unknown };

  if (
    typeof id !== 'number' ||
    !Number.isInteger(id) ||
    id <= 0 ||
    typeof role !== 'string' ||
    !VALID_ROLES.has(role as UserRole)
  ) {
    throw new Error('Malformed token claims');
  }

  return { id, role: role as UserRole };
}
