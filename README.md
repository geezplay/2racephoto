# RacePhoto MERN

Full-stack MERN (MySQL, Express, React, Node.js) migration of RacePhoto Laravel application.

## Project Structure

```
racephoto-mern/
├── backend/          # Express.js + MySQL API
│   ├── config/       # Database & DOKU config
│   ├── middleware/   # Auth & upload middleware
│   ├── models/       # Sequelize models
│   ├── routes/       # API routes
│   ├── seeders/      # Database seeders
│   └── server.js     # Entry point
│
└── frontend/         # React + Vite
    ├── src/
    │   ├── components/
    │   ├── context/  # Auth & Cart providers
    │   ├── pages/    # Page components
    │   └── services/ # API client
    └── index.html
```

## Quick Start

### 1. Create MySQL Database

```sql
CREATE DATABASE racephoto;
```

### 2. Backend Setup

```bash
cd backend
npm install
copy .env.example .env
# Configure .env with MySQL credentials, JWT secret, DOKU keys

# Create super admin
node seeders/createSuperAdmin.js

# Start server
npm run dev
```

Backend runs on http://localhost:5000

### 3. Frontend Setup

```bash
cd frontend
npm install
npm run dev
```

Frontend runs on http://localhost:5173

## Features

- **Event Management**: Create, edit, approve events
- **Photo Catalog**: Browse photos by event and class
- **Shopping Cart**: Add photos, checkout with DOKU
- **Admin Dashboard**: Stats, transactions, storage monitoring
- **Multi-Admin**: Role-based access (Super Admin / Admin)
- **Withdrawal System**: Admin balance and payout requests

## API Endpoints

See `backend/README.md` for full API documentation.

## Environment Variables

### Backend (.env)
- `DB_HOST` - MySQL host (default: localhost)
- `DB_PORT` - MySQL port (default: 3306)
- `DB_NAME` - Database name (default: racephoto)
- `DB_USER` - Database user (default: root)
- `DB_PASSWORD` - Database password
- `JWT_SECRET` - Secret for JWT tokens
- `DOKU_CLIENT_ID` - DOKU merchant client ID
- `DOKU_SECRET_KEY` - DOKU secret key
- `DOKU_IS_PRODUCTION` - Set to 'true' for production
- `DOKU_CALLBACK_URL` - URL redirect after payment success
- `DOKU_CANCEL_URL` - URL redirect after payment cancel
- `MAIL_*` - Email configuration
- `FRONTEND_URL` - Frontend URL for CORS

## Default Login

After running seeder:
- Email: admin@racephoto.com
- Password: password123

⚠️ Change password after first login!

## Database

This project uses **MySQL** with **Sequelize ORM**. Tables are automatically created when the server starts (via `sequelize.sync()`).

To use an existing Laravel database, you may need to adjust the model field names to match your existing schema.
