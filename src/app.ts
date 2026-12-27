import express, { type NextFunction, type Request, type Response } from 'express';
import { checkDatabaseHealth, ensureSchemaReady } from './config/db';
import { errorHandler, notFound } from './middleware/error.middleware';
import { authRouter } from './modules/auth/auth.route';
import { bookingRouter } from './modules/booking/booking.route';
import { eventRouter } from './modules/event/event.route';

const app = express();

app.disable('x-powered-by');
app.use(express.json({ limit: '1mb' }));

app.get('/', (_req: Request, res: Response) => {
  res.status(200).json({
    success: true,
    message: 'EventHive API is running',
    
  });
});

app.get('/health', async (_req: Request, res: Response) => {
  const isHealthy = await checkDatabaseHealth();
  res.status(isHealthy ? 200 : 503).json({
    success: isHealthy,
    message: isHealthy ? 'Database connection healthy' : 'Database connection unavailable',
    data: {
      database: isHealthy ? 'connected' : 'disconnected',
    },
  });
});

app.use('/api/v1', async (_req: Request, _res: Response, next: NextFunction) => {
  try {
    await ensureSchemaReady();
    next();
  } catch (error) {
    next(error);
  }
});

app.use('/api/v1/auth', authRouter);
app.use('/api/v1/events', eventRouter);
app.use('/api/v1/bookings', bookingRouter);

app.use(notFound);
app.use(errorHandler);

export default app;

