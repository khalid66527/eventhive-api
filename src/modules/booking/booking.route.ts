import { Router } from 'express';
import { authenticate } from '../../middleware/auth.middleware';
import { validate } from '../../middleware/validate.middleware';
import { idParamSchema } from '../../utils/helpers';
import { bookingController } from './booking.controller';
import { createBookingSchema } from './booking.service';

const bookingRouter = Router();

bookingRouter.use(authenticate);

bookingRouter.post('/', validate(createBookingSchema), bookingController.create);
bookingRouter.get('/', bookingController.listMine);
bookingRouter.patch('/:id/cancel', validate(idParamSchema, 'params'), bookingController.cancel);

export { bookingRouter };

