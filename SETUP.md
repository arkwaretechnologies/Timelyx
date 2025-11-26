# Quick Setup Guide

Follow these steps to get Timelyx running:

## 1. Install Dependencies

```bash
npm install
```

## 2. Set Up Supabase

1. Go to [supabase.com](https://supabase.com) and create a new project
2. Wait for your project to be ready (takes ~2 minutes)
3. Go to **SQL Editor** in your Supabase dashboard
4. Copy and paste the entire contents of `supabase/schema.sql`
5. Click **Run** to execute the SQL

## 3. Get Your Supabase Credentials

1. In Supabase dashboard, go to **Settings** → **API**
2. Copy your **Project URL**
3. Copy your **anon public** key

## 4. Configure Environment Variables

1. Copy `.env.local.example` to `.env.local`:
   ```bash
   cp .env.local.example .env.local
   ```

2. Open `.env.local` and fill in your credentials:
   ```env
   NEXT_PUBLIC_SUPABASE_URL=https://your-project.supabase.co
   NEXT_PUBLIC_SUPABASE_ANON_KEY=your-anon-key-here
   ```

## 5. Create a Test User

1. In Supabase dashboard, go to **Authentication** → **Users**
2. Click **Add user** → **Create new user**
3. Enter an email and password
4. Click **Create user**

## 6. Run the Development Server

```bash
npm run dev
```

## 7. Test the Application

1. Open [http://localhost:3000](http://localhost:3000)
2. You should be redirected to `/login`
3. Log in with the test user credentials you created
4. You should see the dashboard with today's login time
5. Click **Logout** to test the logout flow

## Troubleshooting

### "Missing Supabase environment variables"
- Make sure `.env.local` exists and has both variables set
- Restart your dev server after adding environment variables

### "Failed to log attendance"
- Make sure you ran the SQL schema in Supabase
- Check that the `attendance` table exists in your database
- Verify RLS policies are enabled

### Login redirects back to login page
- Check browser console for errors
- Verify your Supabase credentials are correct
- Make sure the user exists in Supabase Auth

## Next Steps

- Customize the UI colors in `tailwind.config.ts`
- Add more features from the PRD
- Deploy to Vercel for production


