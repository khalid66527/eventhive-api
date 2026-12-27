import { z } from 'zod';
import { query, withTransaction } from '../../config/db';
import { AppError } from '../../utils/AppError';

const isoDateSchema = z
  .string()
  .trim()
  .refine((val) => !Number.isNaN(Date.parse(val)), {
    message: 'Date must be a valid ISO date string',
  })
  .transform((val) => new Date(val));

export const createEventSchema = z.object({
  title: z
    .string()
    .trim()
    .min(3, 'Title must be at least 3 characters long')
    .max(200, 'Title must not exceed 200 characters'),
  description: z.string().trim().min(5, 'Description must be at least 5 characters long'),
  category: z
    .string()
    .trim()
    .min(2, 'Category must be at least 2 characters long')
    .max(100, 'Category must not exceed 100 characters'),
  date: isoDateSchema,
  location: z
    .string()
    .trim()
    .min(2, 'Location must be at least 2 characters long')
    .max(255, 'Location must not exceed 255 characters'),
  total_seats: z
    .number()
    .int('Total seats must be an integer')
    .positive('Total seats must be greater than 0'),
  price: z
    .number()
    .min(0, 'Price cannot be negative')
    .max(99_999_999.99, 'Price exceeds supported maximum'),
});

export const updateEventSchema = z
  .object({
    title: z
      .string()
      .trim()
      .min(3, 'Title must be at least 3 characters long')
      .max(200, 'Title must not exceed 200 characters')
      .optional(),
    description: z
      .string()
      .trim()
      .min(5, 'Description must be at least 5 characters long')
      .optional(),
    category: z
      .string()
      .trim()
      .min(2, 'Category must be at least 2 characters long')
      .max(100, 'Category must not exceed 100 characters')
      .optional(),
    date: isoDateSchema.optional(),
    location: z
      .string()
      .trim()
      .min(2, 'Location must be at least 2 characters long')
      .max(255, 'Location must not exceed 255 characters')
      .optional(),
    total_seats: z
      .number()
      .int('Total seats must be an integer')
      .positive('Total seats must be greater than 0')
      .optional(),
    price: z
      .number()
      .min(0, 'Price cannot be negative')
      .max(99_999_999.99, 'Price exceeds supported maximum')
      .optional(),
  })
  .refine(
    (payload) => Object.values(payload).some((value) => value !== undefined),
    'At least one field must be provided for update'
  );

export const listEventsQuerySchema = z.object({
  search: z.string().trim().optional(),
});

export type CreateEventInput = z.infer<typeof createEventSchema>;
export type UpdateEventInput = z.infer<typeof updateEventSchema>;
export type ListEventsQuery = z.infer<typeof listEventsQuerySchema>;

export interface EventRow {
  id: number;
  title: string;
  description: string;
  category: string;
  date: Date;
  location: string;
  total_seats: number;
  available_seats: number;
  price: string;
  organizer_id: number;
  created_at: Date;
  updated_at: Date;
}

export interface EventWithOrganizer extends EventRow {
  organizer: {
    id: number;
    name: string;
    email: string;
  };
}

interface EventOrganizerRow extends EventRow {
  organizer_user_id: number;
  organizer_name: string;
  organizer_email: string;
}

const EVENT_COLUMNS = `
  id, title, description, category, date, location,
  total_seats, available_seats, price, organizer_id, created_at, updated_at
`;

const UPDATABLE_COLUMNS: ReadonlyArray<
  readonly [keyof (UpdateEventInput & { available_seats?: number }), string]
> = [
  ['title', 'title'],
  ['description', 'description'],
  ['category', 'category'],
  ['date', 'date'],
  ['location', 'location'],
  ['total_seats', 'total_seats'],
  ['available_seats', 'available_seats'],
  ['price', 'price'],
];

export const eventService = {
  async create(organizerId: number, input: CreateEventInput): Promise<EventRow> {
    const result = await query<EventRow>(
      `INSERT INTO events (
         title, description, category, date, location,
         total_seats, available_seats, price, organizer_id
       )
       VALUES ($1, $2, $3, $4, $5, $6, $6, $7, $8)
       RETURNING ${EVENT_COLUMNS}`,
      [
        input.title,
        input.description,
        input.category,
        input.date,
        input.location,
        input.total_seats,
        input.price,
        organizerId,
      ]
    );
    const created = result.rows[0];
    if (!created) {
      throw new Error('Failed to create event record');
    }
    return created;
  },

  async list(search?: string): Promise<EventRow[]> {
    if (search && search.length > 0) {
      const result = await query<EventRow>(
        `SELECT ${EVENT_COLUMNS}
         FROM events
         WHERE title ILIKE $1 OR description ILIKE $1
         ORDER BY created_at DESC, id DESC`,
        [`%${search}%`]
      );
      return result.rows;
    }

    const result = await query<EventRow>(
      `SELECT ${EVENT_COLUMNS}
       FROM events
       ORDER BY created_at DESC, id DESC`
    );
    return result.rows;
  },

  async getById(eventId: number): Promise<EventWithOrganizer> {
    const result = await query<EventOrganizerRow>(
      `SELECT
         e.id, e.title, e.description, e.category, e.date, e.location,
         e.total_seats, e.available_seats, e.price, e.organizer_id,
         e.created_at, e.updated_at,
         u.id AS organizer_user_id,
         u.name AS organizer_name,
         u.email AS organizer_email
       FROM events e
       INNER JOIN users u ON u.id = e.organizer_id
       WHERE e.id = $1
       LIMIT 1`,
      [eventId]
    );

    const row = result.rows[0];
    if (!row) {
      throw AppError.notFound('Event not found');
    }

    return {
      id: row.id,
      title: row.title,
      description: row.description,
      category: row.category,
      date: row.date,
      location: row.location,
      total_seats: row.total_seats,
      available_seats: row.available_seats,
      price: row.price,
      organizer_id: row.organizer_id,
      created_at: row.created_at,
      updated_at: row.updated_at,
      organizer: {
        id: row.organizer_user_id,
        name: row.organizer_name,
        email: row.organizer_email,
      },
    };
  },

  async update(
    eventId: number,
    organizerId: number,
    input: UpdateEventInput
  ): Promise<EventRow> {
    return withTransaction(async (client) => {
      const existingResult = await query<EventRow>(
        `SELECT ${EVENT_COLUMNS} FROM events WHERE id = $1 FOR UPDATE`,
        [eventId],
        client
      );
      const existing = existingResult.rows[0];
      if (!existing) {
        throw AppError.notFound('Event not found');
      }

      if (existing.organizer_id !== organizerId) {
        throw AppError.forbidden('You can only update your own events');
      }

      const fields: UpdateEventInput & { available_seats?: number } = { ...input };

      if (input.total_seats !== undefined) {
        const soldResult = await query<{ sold: string }>(
          `SELECT COALESCE(SUM(tickets_booked), 0)::text AS sold
           FROM bookings
           WHERE event_id = $1 AND status = 'confirmed'`,
          [eventId],
          client
        );
        const soldTickets = Number(soldResult.rows[0]?.sold ?? 0);
        const nextAvailable = input.total_seats - soldTickets;

        if (nextAvailable < 0) {
          throw AppError.badRequest(
            `Total seats cannot be less than already sold tickets (${soldTickets})`
          );
        }

        fields.available_seats = nextAvailable;
      }

      const assignments: string[] = [];
      const values: unknown[] = [];

      for (const [key, column] of UPDATABLE_COLUMNS) {
        const value = fields[key];
        if (value !== undefined) {
          values.push(value);
          assignments.push(`${column} = $${values.length}`);
        }
      }

      assignments.push('updated_at = NOW()');
      values.push(eventId);

      const updatedResult = await query<EventRow>(
        `UPDATE events
         SET ${assignments.join(', ')}
         WHERE id = $${values.length}
         RETURNING ${EVENT_COLUMNS}`,
        values,
        client
      );
      const updated = updatedResult.rows[0];
      if (!updated) {
        throw new Error('Failed to update event record');
      }
      return updated;
    });
  },

  async remove(eventId: number, organizerId: number): Promise<void> {
    await withTransaction(async (client) => {
      const existingResult = await query<EventRow>(
        `SELECT ${EVENT_COLUMNS} FROM events WHERE id = $1 FOR UPDATE`,
        [eventId],
        client
      );
      const existing = existingResult.rows[0];
      if (!existing) {
        throw AppError.notFound('Event not found');
      }

      if (existing.organizer_id !== organizerId) {
        throw AppError.forbidden('You can only delete your own events');
      }

      const confirmedResult = await query<{ exists: boolean }>(
        `SELECT EXISTS (
           SELECT 1 FROM bookings WHERE event_id = $1 AND status = 'confirmed'
         ) AS exists`,
        [eventId],
        client
      );
      if (confirmedResult.rows[0]?.exists) {
        throw AppError.badRequest('Cannot delete an event with confirmed bookings');
      }

      await query(`DELETE FROM events WHERE id = $1`, [eventId], client);
    });
  },
};
