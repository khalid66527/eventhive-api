export type UserRole = 'attendee' | 'organizer';

export type BookingStatus = 'confirmed' | 'cancelled';

export interface AuthPayload {
  id: number;
  role: UserRole;
}

declare global {
  namespace Express {
    interface Request {
      user?: AuthPayload;
    }
  }
}

export {};
