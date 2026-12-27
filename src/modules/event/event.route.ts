import { Router } from 'express';
import { authenticate, requireRole } from '../../middleware/auth.middleware';
import { validate } from '../../middleware/validate.middleware';
import { idParamSchema } from '../../utils/helpers';
import { eventController } from './event.controller';
import { createEventSchema, listEventsQuerySchema, updateEventSchema } from './event.service';

const eventRouter = Router();

eventRouter.post(
  '/',
  authenticate,
  requireRole('organizer'),
  validate(createEventSchema),
  eventController.create
);

eventRouter.get('/', validate(listEventsQuerySchema, 'query'), eventController.list);
eventRouter.get('/:id', validate(idParamSchema, 'params'), eventController.getById);

eventRouter.patch(
  '/:id',
  authenticate,
  requireRole('organizer'),
  validate(idParamSchema, 'params'),
  validate(updateEventSchema),
  eventController.update
);

eventRouter.delete(
  '/:id',
  authenticate,
  requireRole('organizer'),
  validate(idParamSchema, 'params'),
  eventController.remove
);

export { eventRouter };

