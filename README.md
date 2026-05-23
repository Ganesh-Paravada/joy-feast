# Joy Feast

Joy Feast is a full-stack food donation platform that connects donors with receivers in real time.

## Features

- User signup and login with hashed passwords
- JWT-protected donation APIs
- Donor and receiver dashboards
- Create food donations
- Request available food
- Mark donations as received
- Cancel requests
- Real-time dashboard updates with Socket.IO
- Persistent notification bell with unread counts
- Real-time toast notifications for donation activity
- Donor donation history and receiver request history
- MongoDB-backed users, donations, stats, and top donors
- Responsive frontend based on the Joy Feast design

## Run App

```bash
cd server
npm install
npm run dev
```

Open:

```text
http://localhost:5000
```

## Environment

Create `server/.env`:

```env
PORT=5000
MONGO_URI=your_mongodb_connection_string
JWT_SECRET=your_jwt_secret
```

## API Summary

```text
POST /api/auth/register
POST /api/auth/login
GET  /api/auth/me
GET  /api/donations/dashboard/stats
GET  /api/donations
POST /api/donations
PATCH /api/donations/:id/request
PATCH /api/donations/:id/complete
PATCH /api/donations/:id/cancel
GET  /api/notifications
PATCH /api/notifications/read
```

Donation APIs require:

```text
Authorization: Bearer <token>
```

## Deploy

This project is ready for a single Node service deployment.

Render settings:

```text
Build Command: npm install --prefix server
Start Command: npm start --prefix server
```

Environment variables:

```text
MONGO_URI=your_mongodb_connection_string
JWT_SECRET=your_jwt_secret
```

After deploy, open:

```text
https://your-service-name.onrender.com
```

## Next Production Upgrades

- Replace image URLs with real image upload storage
- Add email or OTP verification
- Add password reset
- Add admin dashboard and moderation
- Add geolocation and a real map provider
- Add receiver organization profiles
- Add request approval workflow
- Add automated tests
- Move secrets to deployment environment variables
