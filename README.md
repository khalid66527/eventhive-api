# EventHive API

A modular, type-safe REST API backend for **event management and ticket booking**, built with **Node.js**, **TypeScript**, **Express 5**, **Zod**, and **PostgreSQL** (`pg` pool with parameterized raw SQL).

[![Live API](https://img.shields.io/badge/Live_API-eventhive--api--rose.vercel.app-000000?logo=vercel&logoColor=white)](https://eventhive-api-rose.vercel.app)
[![GitHub Repo](https://img.shields.io/badge/GitHub-khalid66527%2Feventhive--api-181717?logo=github&logoColor=white)](https://github.com/khalid66527/eventhive-api)
![Express 5](https://img.shields.io/badge/Express-5.x-000000?logo=express&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178C6?logo=typescript&logoColor=white)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-pg-4169E1?logo=postgresql&logoColor=white)

## Links

- **Live Base URL:** [https://eventhive-api-rose.vercel.app](https://eventhive-api-rose.vercel.app)
- **Health Check:** [https://eventhive-api-rose.vercel.app/health](https://eventhive-api-rose.vercel.app/health)
- **API Prefix:** `https://eventhive-api-rose.vercel.app/api/v1`
- **Repository:** [https://github.com/khalid66527/eventhive-api.git](https://github.com/khalid66527/eventhive-api.git)

---

## Table of Contents

- [Features](#features)
- [Tech Stack](#tech-stack)
- [Project Architecture](#project-architecture)
- [Database Schema](#database-schema)
- [Getting Started](#getting-started)
- [Available Scripts](#available-scripts)
- [API Endpoints](#api-endpoints)
- [Sample Request Payloads](#sample-request-payloads)
- [Authentication Header](#authentication-header)
- [Response Format](#response-format)
- [Deployment](#deployment)
- [Security & Reliability](#security--reliability)

---

## Features

- **Authentication & RBAC:** User signup/login with `bcrypt` password hashing and JWT-based authentication supporting `attendee` and `organizer` roles.
- **Event Management:** Organizers can create, update, and delete their own events with safe seat recalculation; public users can browse and search events (`?search=`).
- **Atomic Ticket Booking:** Transaction-safe ticket booking and cancellation with `SELECT ... FOR UPDATE` row locking to prevent overselling under concurrency.
- **Request Validation:** Schema-based validation for request bodies, query strings, and route params using Zod.
- **Centralized Error Handling:** Consistent JSON responses powered by a custom `AppError` class and 404/error middleware.
- **Automatic Schema Bootstrap:** Idempotent schema creation on startup/first API request (plus a manual `db:migrate` script).

## Tech Stack

| Layer | Technology |
| --- | --- |
| Runtime | Node.js |
| Language | TypeScript (`strict: true`) |
| Framework | Express 5 |
| Database | PostgreSQL (`pg` connection pool + parameterized SQL) |
| Validation | Zod 4 |
| Authentication | JSON Web Token (`jsonwebtoken`) + `bcrypt` |
| Deployment | Vercel (`@vercel/node`) |

## Project Architecture

Feature-based layered architecture following `route → controller → service`:

```text
src/
├── app.ts                       # Express app factory (Vercel entry point)
├── server.ts                    # Local HTTP server with graceful shutdown
├── config/
│   ├── db.ts                    # pg Pool, query/transaction helpers, schema bootstrap
│   └── env.ts                   # Zod-validated environment variables
├── middleware/
│   ├── auth.middleware.ts       # JWT verification (sets req.user) & role guard
│   ├── error.middleware.ts      # 404 handler & centralized error handler
│   └── validate.middleware.ts   # Zod request validation middleware
├── utils/
│   ├── AppError.ts              # Custom HTTP error class
│   ├── express.d.ts             # Express Request type augmentation (req.user)
│   └── helpers.ts               # Response, bcrypt, JWT, and ID validation helpers
└── modules/
    ├── auth/                    # auth.route.ts, auth.controller.ts, auth.service.ts
    ├── event/                   # event.route.ts, event.controller.ts, event.service.ts
    └── booking/                 # booking.route.ts, booking.controller.ts, booking.service.ts
```

## Database Schema

Three relational tables managed in `src/config/db.ts`:

| Table | Key Columns | Notes |
| --- | --- | --- |
| `users` | `id`, `name`, `email` (unique), `password`, `role` | `role` restricted to `'attendee'` or `'organizer'` |
| `events` | `id`, `title`, `description`, `category`, `date`, `location`, `total_seats`, `available_seats`, `price`, `organizer_id` | Enforces `available_seats <= total_seats` and `>= 0` |
| `bookings` | `id`, `event_id`, `attendee_id`, `tickets_booked`, `total_price`, `status` | `status` restricted to `'confirmed'` or `'cancelled'` |

Indexes are created on `events(organizer_id)`, `events(created_at DESC)`, `bookings(attendee_id)`, and `bookings(event_id, status)`.

## Getting Started

### 1. Clone the repository

```bash
git clone https://github.com/khalid66527/eventhive-api.git
cd eventhive-api
```

### 2. Install dependencies

```bash
npm install
```

### 3. Configure environment variables

Copy `.env.example` to `.env` and update the values:

```env
PORT=5800
DATABASE_URL=postgresql://username:password@localhost:5432/eventhive
JWT_SECRET=replace_with_a_long_random_secret
JWT_EXPIRES_IN=7d
NODE_ENV=development
```

| Variable | Required | Default | Description |
| --- | --- | --- | --- |
| `DATABASE_URL` | Yes | — | PostgreSQL connection string (`postgres://` or `postgresql://`) |
| `JWT_SECRET` | Yes | — | Secret key used to sign and verify JWT tokens |
| `JWT_EXPIRES_IN` | No | `7d` | JWT expiration duration |
| `PORT` | No | `5000` | HTTP server port for local runs |
| `NODE_ENV` | No | `development` | `development`, `production`, or `test` |

> **SSL Note:** When `DATABASE_URL` includes `sslmode=require`, `sslmode=verify-ca`, or `sslmode=verify-full`, SSL is automatically enabled on the PostgreSQL pool.

### 4. Migrate database & start the server

```bash
# Run schema migration
npm run db:migrate

# Start development server with hot reload
npm run dev
```

For a production build locally:

```bash
npm run build
npm start
```

## Available Scripts

| Command | Description |
| --- | --- |
| `npm run dev` | Run the server in watch mode with `tsx` |
| `npm run build` | Compile TypeScript into `dist/` |
| `npm start` | Start the compiled production server (`dist/server.js`) |
| `npm run db:migrate` | Create database tables and indexes |
| `npm run typecheck` | Run TypeScript type checking without emitting files |

## API Endpoints

- **Local Base URL:** `http://localhost:5800`
- **Production Base URL:** `https://eventhive-api-rose.vercel.app`
- **API Prefix:** `/api/v1`

### Utility

| Method | Endpoint | Access | Description |
| --- | --- | --- | --- |
| `GET` | `/` | Public | Check if the API service is running |
| `GET` | `/health` | Public | Verify PostgreSQL database connectivity |

### Authentication

| Method | Endpoint | Access | Description |
| --- | --- | --- | --- |
| `POST` | `/api/v1/auth/signup` | Public | Register a new user (`attendee` by default, or `organizer`) |
| `POST` | `/api/v1/auth/login` | Public | Authenticate credentials and receive a JWT token |

### Events

| Method | Endpoint | Access | Description |
| --- | --- | --- | --- |
| `POST` | `/api/v1/events` | `organizer` | Create a new event (`available_seats` initialized to `total_seats`) |
| `GET` | `/api/v1/events` | Public | List events newest-first (supports `?search=`) |
| `GET` | `/api/v1/events/:id` | Public | Get a single event along with organizer details |
| `PATCH` | `/api/v1/events/:id` | Owner `organizer` | Partially update an event with safe seat recalculation |
| `DELETE` | `/api/v1/events/:id` | Owner `organizer` | Delete an event (blocked if `confirmed` bookings exist) |

### Bookings

| Method | Endpoint | Access | Description |
| --- | --- | --- | --- |
| `POST` | `/api/v1/bookings` | Authenticated | Atomically book tickets (organizers cannot book their own event) |
| `GET` | `/api/v1/bookings` | Authenticated | List the authenticated user's bookings newest-first |
| `PATCH` | `/api/v1/bookings/:id/cancel` | Owner | Atomically cancel a booking and restore available seats |

## Sample Request Payloads

<details>
<summary><strong>POST /api/v1/auth/signup</strong></summary>

```json
{
  "name": "John Doe",
  "email": "john@example.com",
  "password": "securePassword123",
  "role": "organizer"
}
```
</details>

<details>
<summary><strong>POST /api/v1/auth/login</strong></summary>

```json
{
  "email": "john@example.com",
  "password": "securePassword123"
}
```
</details>

<details>
<summary><strong>POST /api/v1/events</strong></summary>

```json
{
  "title": "Tech Summit 2026",
  "description": "Annual developer conference covering backend and cloud systems.",
  "category": "Technology",
  "date": "2026-12-30T10:00:00.000Z",
  "location": "Dhaka, Bangladesh",
  "total_seats": 200,
  "price": 500
}
```
</details>

<details>
<summary><strong>POST /api/v1/bookings</strong></summary>

```json
{
  "event_id": 1,
  "tickets_booked": 2
}
```
</details>

## Authentication Header

Protected routes accept either of the following header formats:

```http
Authorization: Bearer <JWT_TOKEN>
Authorization: <JWT_TOKEN>
```

## Response Format

### Success

```json
{
  "success": true,
  "message": "Operation description",
  "data": {}
}
```

### Validation Error (`400`)

```json
{
  "success": false,
  "message": "Validation Error",
  "errors": [
    {
      "field": "tickets_booked",
      "message": "Tickets booked must be greater than 0"
    }
  ]
}
```

### Business / Auth Error (`400` / `401` / `403` / `404` / `409` / `500`)

```json
{
  "success": false,
  "message": "Error explanation"
}
```

## Deployment

This project is deployed on **Vercel** using `vercel.json`, which routes all requests to `src/app.ts` via `@vercel/node`.

- **Live Deployment:** [https://eventhive-api-rose.vercel.app](https://eventhive-api-rose.vercel.app)

Required environment variables on Vercel:
- `DATABASE_URL`
- `JWT_SECRET`
- `JWT_EXPIRES_IN` (optional, defaults to `7d`)
- `NODE_ENV=production`

## Security & Reliability

- Passwords are hashed with `bcrypt` (10 salt rounds) and never returned in API responses.
- All SQL queries use parameterized placeholders (`$1, $2, ...`) to prevent SQL injection.
- `x-powered-by` header is disabled and JSON request payloads are capped at `1mb`.
- Concurrent bookings, cancellations, seat updates, and deletions use row-level locking (`SELECT ... FOR UPDATE`) inside PostgreSQL transactions.
- Stack traces and raw SQL error messages are never exposed to clients.

## License

This project is licensed under the **ISC License**.
