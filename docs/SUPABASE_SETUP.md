# BRANDORA — Supabase & Environment Setup Guide

## 1. Create Supabase Project
1. Create a new project in [Supabase Dashboard](https://supabase.com).
2. Copy `.env.example` to `.env.local` in the project root:
   ```bash
   cp .env.example .env.local
   ```
3. Populate `.env.local`:
   * `NEXT_PUBLIC_SUPABASE_URL` — Project API URL
   * `NEXT_PUBLIC_SUPABASE_ANON_KEY` — Project `anon` public key
   * `SUPABASE_SERVICE_ROLE_KEY` — Project `service_role` secret key (**server-only; never expose to browser**)
   * `NEXT_PUBLIC_SITE_URL` — `http://localhost:3000` (or production domain)

## 2. Run Database Migrations & Seed
Run the SQL files in order via the Supabase CLI or SQL Editor:
1. `supabase/migrations/0001_schema.sql`
2. `supabase/migrations/0002_rls_policies.sql`
3. `supabase/migrations/0003_storage_buckets.sql`
4. `supabase/seed.sql`

Using Supabase CLI:
```bash
supabase link --project-ref <your-project-ref>
supabase db push
psql "$DATABASE_URL" -f supabase/seed.sql
```

## 3. Configure Supabase Authentication
In **Authentication → URL Configuration**:
* Set **Site URL** to `http://localhost:3000` (or production origin).
* Add **Redirect URLs**:
  * `http://localhost:3000/auth/callback`
  * `https://your-domain.com/auth/callback`

## 4. Promote Initial Administrator
Because client signups can never self-assign `admin`, promote your first admin directly in the Supabase SQL Editor after registering that user:
```sql
update public.profiles
set role = 'admin'
where email = 'admin@your-domain.com';
```
