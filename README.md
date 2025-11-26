# Timelyx - Employee Attendance System

A modern, lightweight employee login/logout attendance tracking system built with Next.js, Supabase, and TailwindCSS.

## Features

- ✅ Email/password authentication via Supabase Auth
- ✅ Automatic attendance logging on login
- ✅ Automatic attendance logging on logout
- ✅ Secure database with Row Level Security (RLS)
- ✅ Responsive, modern UI
- ✅ Session persistence

## Tech Stack

- **Frontend:** Next.js 14 (App Router) + React + TypeScript
- **Styling:** TailwindCSS
- **Backend:** Supabase (Auth + PostgreSQL + RLS)
- **SDK:** @supabase/supabase-js + @supabase/ssr

## Getting Started

### Prerequisites

- Node.js 18+ installed
- A Supabase account and project

### Setup Instructions

1. **Clone and install dependencies:**

```bash
npm install
```

2. **Set up Supabase:**

   - Create a new project at [supabase.com](https://supabase.com)
   - Go to SQL Editor and run the SQL from `supabase/schema.sql`
   - Go to Settings → API and copy your:
     - Project URL
     - `anon` public key

3. **Configure environment variables:**

   - Copy `.env.local.example` to `.env.local`
   - Fill in your Supabase credentials:

```env
NEXT_PUBLIC_SUPABASE_URL=your_supabase_project_url
NEXT_PUBLIC_SUPABASE_ANON_KEY=your_supabase_anon_key
```

4. **Run the development server:**

```bash
npm run dev
```

5. **Open your browser:**

   Navigate to [http://localhost:3000](http://localhost:3000)

6. **Create a test user:**

   - Go to your Supabase Dashboard → Authentication → Users
   - Click "Add user" → "Create new user"
   - Enter an email and password
   - Use these credentials to log in to Timelyx

## Project Structure

```
timelyx/
├── app/
│   ├── dashboard/      # Dashboard page (protected)
│   ├── login/          # Login page
│   ├── layout.tsx      # Root layout
│   ├── page.tsx        # Home page (redirects)
│   └── globals.css     # Global styles
├── lib/
│   ├── supabaseClient.ts  # Supabase client setup
│   └── attendance.ts      # Attendance logging functions
├── supabase/
│   └── schema.sql      # Database schema and RLS policies
├── middleware.ts        # Route protection middleware
└── package.json
```

## Database Schema

### `attendance` table

- `id` - Primary key (auto-increment)
- `user_id` - References `auth.users(id)`
- `login_time` - Timestamp of login
- `logout_time` - Timestamp of logout (null until logout)

### Row Level Security (RLS)

- Users can only insert, view, and update their own attendance records
- All policies are enforced at the database level

## User Flow

1. User visits `/login`
2. User enters email/password
3. On successful login:
   - Session is created
   - Attendance record is created with `login_time = now()`
   - User is redirected to `/dashboard`
4. User clicks "Logout"
5. On logout:
   - Latest attendance record is updated with `logout_time = now()`
   - Session is destroyed
   - User is redirected to `/login`

## API Functions

### `logLogin(userId: string)`

Creates a new attendance record with the current timestamp as `login_time`.

### `logLogout(userId: string)`

Updates the most recent attendance record (where `logout_time IS NULL`) with the current timestamp.

### `getCurrentUser()`

Returns the current authenticated user.

### `getTodayLoginTime(userId: string)`

Returns today's login time for the user (if available).

## Deployment

### Vercel (Recommended)

1. Push your code to GitHub
2. Import your repository in Vercel
3. Add environment variables in Vercel dashboard
4. Deploy!

### Environment Variables for Production

Make sure to set:
- `NEXT_PUBLIC_SUPABASE_URL`
- `NEXT_PUBLIC_SUPABASE_ANON_KEY`

## Future Enhancements

- Admin dashboard
- Employee management
- Daily/weekly attendance analytics
- Export to CSV
- Mobile app version
- Biometric/Face ID login

## License

MIT

## Support

For issues or questions, please open an issue on GitHub.


