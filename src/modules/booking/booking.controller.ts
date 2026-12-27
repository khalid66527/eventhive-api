import type { Request, Response } from 'express';
import { AppError } from '../../utils/AppError';
import { sendSuccess, type IdParam } from '../../utils/helpers';
import { bookingService, type CreateBookingInput } from './booking.service';

export const bookingController = {
  async create(req: Request, res: Response): Promise<void> {
    if (!req.user) {
      throw AppError.unauthorized('Authentication required');
    }

    const booking = await bookingService.create(req.user.id, req.body as CreateBookingInput);
    sendSuccess(res, 201, 'Tickets booked successfully', booking);
  },

  async listMine(req: Request, res: Response): Promise<void> {
    if (!req.user) {
      throw AppError.unauthorized('Authentication required');
    }

    const bookings = await bookingService.listByUser(req.user.id);
    sendSuccess(res, 200, 'Bookings retrieved successfully', bookings);
  },

  async cancel(req: Request, res: Response): Promise<void> {
    if (!req.user) {
      throw AppError.unauthorized('Authentication required');
    }

    const params = res.locals['validatedParams'] as IdParam;
    const cancelled = await bookingService.cancel(params.id, req.user.id);
    sendSuccess(res, 200, 'Booking cancelled successfully', cancelled);
  },
};

