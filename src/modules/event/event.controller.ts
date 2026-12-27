import type { Request, Response } from 'express';
import { AppError } from '../../utils/AppError';
import { sendSuccess, type IdParam } from '../../utils/helpers';
import {
  eventService,
  type CreateEventInput,
  type ListEventsQuery,
  type UpdateEventInput,
} from './event.service';

export const eventController = {
  async create(req: Request, res: Response): Promise<void> {
    if (!req.user) {
      throw AppError.unauthorized('Authentication required');
    }

    const event = await eventService.create(req.user.id, req.body as CreateEventInput);
    sendSuccess(res, 201, 'Event created successfully', event);
  },

  async list(_req: Request, res: Response): Promise<void> {
    const query = (res.locals['validatedQuery'] as ListEventsQuery | undefined) ?? {};
    const events = await eventService.list(query.search);
    sendSuccess(res, 200, 'Events retrieved successfully', events);
  },

  async getById(_req: Request, res: Response): Promise<void> {
    const params = res.locals['validatedParams'] as IdParam;
    const event = await eventService.getById(params.id);
    sendSuccess(res, 200, 'Event retrieved successfully', event);
  },

  async update(req: Request, res: Response): Promise<void> {
    if (!req.user) {
      throw AppError.unauthorized('Authentication required');
    }

    const params = res.locals['validatedParams'] as IdParam;
    const updated = await eventService.update(
      params.id,
      req.user.id,
      req.body as UpdateEventInput
    );
    sendSuccess(res, 200, 'Event updated successfully', updated);
  },

  async remove(req: Request, res: Response): Promise<void> {
    if (!req.user) {
      throw AppError.unauthorized('Authentication required');
    }

    const params = res.locals['validatedParams'] as IdParam;
    await eventService.remove(params.id, req.user.id);
    sendSuccess(res, 200, 'Event deleted successfully', null);
  },
};

