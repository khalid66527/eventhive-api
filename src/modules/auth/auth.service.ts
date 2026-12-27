import { z } from 'zod';
import { query } from '../../config/db';
import { AppError } from '../../utils/AppError';
import type { UserRole } from '../../utils/express';
import { comparePassword, hashPassword, signToken } from '../../utils/helpers';

export const signupSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, 'Name must be at least 2 characters long')
    .max(150, 'Name must not exceed 150 characters'),
  email: z
    .string()
    .trim()
    .toLowerCase()
    .email('Please provide a valid email address')
    .max(255, 'Email must not exceed 255 characters'),
  password: z
    .string()
    .min(6, 'Password must be at least 6 characters long')
    .max(128, 'Password must not exceed 128 characters'),
  role: z.enum(['attendee', 'organizer']).default('attendee'),
});

export const loginSchema = z.object({
  email: z.string().trim().toLowerCase().email('Please provide a valid email address'),
  password: z.string().min(1, 'Password is required'),
});

export type SignupInput = z.infer<typeof signupSchema>;
export type LoginInput = z.infer<typeof loginSchema>;

interface UserRow {
  id: number;
  name: string;
  email: string;
  password: string;
  role: UserRole;
  created_at: Date;
  updated_at: Date;
}

type PublicUser = Omit<UserRow, 'password'>;

const INVALID_CREDENTIALS_MESSAGE = 'Invalid email or password';

export const authService = {
  async signup(input: SignupInput): Promise<PublicUser> {
    const existing = await query<{ id: number }>(
      `SELECT id FROM users WHERE email = $1 LIMIT 1`,
      [input.email]
    );
    if (existing.rows[0]) {
      throw AppError.conflict('Email is already registered');
    }

    const passwordHash = await hashPassword(input.password);

    try {
      const result = await query<PublicUser>(
        `INSERT INTO users (name, email, password, role)
         VALUES ($1, $2, $3, $4)
         RETURNING id, name, email, role, created_at, updated_at`,
        [input.name, input.email, passwordHash, input.role]
      );
      const created = result.rows[0];
      if (!created) {
        throw new Error('Failed to insert user record');
      }
      return created;
    } catch (error) {
      if (
        typeof error === 'object' &&
        error !== null &&
        'code' in error &&
        (error as { code?: string }).code === '23505'
      ) {
        throw AppError.conflict('Email is already registered');
      }
      throw error;
    }
  },

  async login(input: LoginInput): Promise<{
    token: string;
    user: Pick<UserRow, 'id' | 'name' | 'email' | 'role'>;
  }> {
    const result = await query<UserRow>(
      `SELECT id, name, email, password, role, created_at, updated_at
       FROM users
       WHERE email = $1
       LIMIT 1`,
      [input.email]
    );
    const user = result.rows[0];
    if (!user) {
      throw AppError.unauthorized(INVALID_CREDENTIALS_MESSAGE);
    }

    const isValid = await comparePassword(input.password, user.password);
    if (!isValid) {
      throw AppError.unauthorized(INVALID_CREDENTIALS_MESSAGE);
    }

    const token = signToken({ id: user.id, role: user.role });

    return {
      token,
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role,
      },
    };
  },
};
