import { z } from 'zod';
import { query, withTransaction } from '../../config/db';
import { AppError } from '../../utils/AppError';
import type { BookingStatus } from '../../utils/express';

export const createBookingSchema = z.object({
  event_id: z
    .number()
    .int('Event ID must be an integer')
    .positive('Event ID must be greater than 0'),
  tickets_booked: z
    .number()
    .int('Tickets booked must be an integer')
    .positive('Tickets booked must be greater than 0'),
});

export type CreateBookingInput = z.infer<typeof createBookingSchema>;

export interface BookingRow {
  id: number;
  event_id: number;
  attendee_id: number;
  tickets_booked: number;
  total_price: string;
  status: BookingStatus;
  created_at: Date;
  updated_at: Date;
}

export interface UserBookingView {
  id: number;
  event: {
    id: number;
    title: string;
    date: Date;
    location: string;
  };
  tickets_booked: number;
  total_price: string;
  status: BookingStatus;
  created_at: Date;
}

interface EventLockRow {
  id: number;
  date: Date;
  available_seats: number;
  price: string;
  organizer_id: number;
}

interface UserBookingJoinRow {
  id: number;
  tickets_booked: number;
  total_price: string;
  status: BookingStatus;
  created_at: Date;
  event_id: number;
  event_title: string;
  event_date: Date;
  event_location: string;
}

const BOOKING_COLUMNS = `
  id, event_id, attendee_id, tickets_booked, total_price, status, created_at, updated_at
`;

function calculateTotalPrice(unitPrice: string, quantity: number): string {
  const unitCents = Math.round(Number(unitPrice) * 100);
  return ((unitCents * quantity) / 100).toFixed(2);
}

export const bookingService = {
  async create(userId: number, input: CreateBookingInput): Promise<BookingRow> {
    return withTransaction(async (client) => {
      const eventResult = await query<EventLockRow>(
        `SELECT id, date, available_seats, price, organizer_id
         FROM events
         WHERE id = $1
         FOR UPDATE`,
        [input.event_id],
        client
      );
      const event = eventResult.rows[0];
      if (!event) {
        throw AppError.notFound('Event not found');
      }

      if (event.organizer_id === userId) {
        throw AppError.forbidden('Organizers cannot book tickets for their own events');
      }

      if (new Date(event.date).getTime() <= Date.now()) {
        throw AppError.badRequest('Cannot book tickets for a past event');
      }

      if (event.available_seats < input.tickets_booked) {
        throw AppError.badRequest('Insufficient available seats for this event');
      }

      const totalPrice = calculateTotalPrice(event.price, input.tickets_booked);

      await query(
        `UPDATE events
         SET available_seats = available_seats - $1,
             updated_at = NOW()
         WHERE id = $2`,
        [input.tickets_booked, event.id],
        client
      );

      const bookingResult = await query<BookingRow>(
        `INSERT INTO bookings (event_id, attendee_id, tickets_booked, total_price, status)
         VALUES ($1, $2, $3, $4, 'confirmed')
         RETURNING ${BOOKING_COLUMNS}`,
        [event.id, userId, input.tickets_booked, totalPrice],
        client
      );
      const created = bookingResult.rows[0];
      if (!created) {
        throw new Error('Failed to create booking record');
      }
      return created;
    });
  },

  async listByUser(userId: number): Promise<UserBookingView[]> {
    const result = await query<UserBookingJoinRow>(
      `SELECT
         b.id,
         b.tickets_booked,
         b.total_price,
         b.status,
         b.created_at,
         e.id AS event_id,
         e.title AS event_title,
         e.date AS event_date,
         e.location AS event_location
       FROM bookings b
       INNER JOIN events e ON e.id = b.event_id
       WHERE b.attendee_id = $1
       ORDER BY b.created_at DESC, b.id DESC`,
      [userId]
    );

    return result.rows.map((row) => ({
      id: row.id,
      event: {
        id: row.event_id,
        title: row.event_title,
        date: row.event_date,
        location: row.event_location,
      },
      tickets_booked: row.tickets_booked,
      total_price: row.total_price,
      status: row.status,
      created_at: row.created_at,
    }));
  },

  async cancel(bookingId: number, userId: number): Promise<BookingRow> {
    return withTransaction(async (client) => {
      const bookingResult = await query<BookingRow>(
        `SELECT ${BOOKING_COLUMNS} FROM bookings WHERE id = $1 FOR UPDATE`,
        [bookingId],
        client
      );
      const booking = bookingResult.rows[0];
      if (!booking) {
        throw AppError.notFound('Booking not found');
      }

      if (booking.attendee_id !== userId) {
        throw AppError.forbidden('You can only cancel your own bookings');
      }

      if (booking.status === 'cancelled') {
        throw AppError.conflict('Booking is already cancelled');
      }

      const eventResult = await query<EventLockRow>(
        `SELECT id, date, available_seats, price, organizer_id
         FROM events
         WHERE id = $1
         FOR UPDATE`,
        [booking.event_id],
        client
      );
      const event = eventResult.rows[0];
      if (!event) {
        throw AppError.notFound('Associated event not found');
      }

      if (new Date(event.date).getTime() <= Date.now()) {
        throw AppError.badRequest('Cannot cancel a booking for an event that has already passed');
      }

      const cancelledResult = await query<BookingRow>(
        `UPDATE bookings
         SET status = 'cancelled',
             updated_at = NOW()
         WHERE id = $1
         RETURNING ${BOOKING_COLUMNS}`,
        [booking.id],
        client
      );

      await query(
        `UPDATE events
         SET available_seats = available_seats + $1,
             updated_at = NOW()
         WHERE id = $2`,
        [booking.tickets_booked, event.id],
        client
      );

      const cancelled = cancelledResult.rows[0];
      if (!cancelled) {
        throw new Error('Failed to cancel booking record');
      }
      return cancelled;
    });
  },
};
