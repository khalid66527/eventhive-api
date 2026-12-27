# EventHive API

EventHive API is a layered REST backend for event management and ticket booking built with **Node.js**, **TypeScript (`strict: true`)**, **Express 5**, and **PostgreSQL** (`pg` pool with parameterized raw SQL).

## Architecture

Feature-based modular architecture (`route → controller → service`):

```text
src/
  app.ts                 Express app factory (Vercel entry point)
  server.ts              Local HTTP server with graceful shutdown
  config/
    db.ts                pg Pool, query/transaction helpers, schema bootstrap
    env.ts               Validated environment variables
  middleware/
    auth.middleware.ts   JWT auth (sets req.user) and role guard
    error.middleware.ts  404 and centralized error handler (AppError)
    validate.middleware.ts Zod request validation middleware
  utils/
    AppError.ts          Custom AppError class
    express.d.ts         Express Request augmentation (req.user)
    helpers.ts           Response, bcrypt, JWT, and ID validation helpers
  modules/
    auth/                auth.route.ts, auth.controller.ts, auth.service.ts
    event/               event.route.ts, event.controller.ts, event.service.ts
    booking/             booking.route.ts, booking.controller.ts, booking.service.ts
```

## Setup

### 1. Install dependencies
```bash
npm install
```

### 2. Configure environment
Copy `.env.example` to `.env` and fill in your values:

```env
PORT=5800
DATABASE_URL=postgresql://username:password@localhost:5432/eventhive
JWT_SECRET=your_random_secret_at_least_16_chars
JWT_EXPIRES_IN=7d
NODE_ENV=development
```

### 3. Migrate & run
```bash
# Run schema migration
npm run db:migrate

# Start development server
npm run dev

# Type-check and compile
npm run build

# Start compiled production server
npm start
```

## API Endpoints

Base path: `/api/v1`

### Utility
| Method | Endpoint | Access | Description |
| --- | --- | --- | --- |
| `GET` | `/` | Public | Service status |
| `GET` | `/health` | Public | PostgreSQL connectivity check |

### Authentication
| Method | Endpoint | Access | Description |
| --- | --- | --- | --- |
| `POST` | `/api/v1/auth/signup` | Public | Register as `attendee` (default) or `organizer` |
| `POST` | `/api/v1/auth/login` | Public | Authenticate and receive a JWT token |

### Events
| Method | Endpoint | Access | Description |
| --- | --- | --- | --- |
| `POST` | `/api/v1/events` | `organizer` | Create a new event (`available_seats = total_seats`) |
| `GET` | `/api/v1/events` | Public | List events newest-first, supports `?search=` |
| `GET` | `/api/v1/events/:id` | Public | Fetch single event with organizer details |
| `PATCH` | `/api/v1/events/:id` | Owner `organizer` | Partial update with safe seat recalculation |
| `DELETE` | `/api/v1/events/:id` | Owner `organizer` | Delete event if no `confirmed` bookings exist |

### Bookings
| Method | Endpoint | Access | Description |
| --- | --- | --- | --- |
| `POST` | `/api/v1/bookings` | Authenticated | Atomically book tickets (cannot book own event) |
| `GET` | `/api/v1/bookings` | Authenticated | List authenticated user's bookings newest-first |
| `PATCH` | `/api/v1/bookings/:id/cancel` | Owner | Atomically cancel booking and restore seats |

## Authentication Header

Protected endpoints accept either header format:
- `Authorization: Bearer <JWT_TOKEN>`
- `Authorization: <JWT_TOKEN>`

## Response Format

Success:
```json
{
  "success": true,
  "message": "Operation description",
  "data": {}
}
```

Validation Error (`400`):
```json
{
  "success": false,
  "message": "Validation Error",
  "errors": [
    { "field": "tickets_booked", "message": "Tickets booked must be greater than 0" }
  ]
}
```

Business / Auth Error (`400` / `401` / `403` / `404` / `409` / `500`):
```json
{
  "success": false,
  "message": "Error explanation"
}
```

## Security Notes
- Passwords are hashed with `bcrypt` (10 salt rounds) and never returned in responses.
- All SQL queries are parameterized (`$1, $2, ...`).
- Concurrent ticket bookings, cancellations, seat updates, and deletions lock rows using `SELECT ... FOR UPDATE` inside transactions.
- Stack traces and raw SQL error messages are never exposed to clients.
