# BRANDORA — Backend API Reference

All routes live under `src/app/api/` and enforce input validation, server-side role verification via Supabase Auth + `profiles.role`, and structured JSON error responses (`400`, `401`, `403`, `404`, `503` when Supabase env vars are missing).

## Authentication & Profile
* `POST /api/auth/register` — Registers `customer` or `brand_owner` (`admin` rejected/ignored).
* `POST /api/auth/login` — Signs in with email + password and sets HTTP-only Supabase cookies.
* `POST /api/auth/logout` — Terminates active Supabase session.
* `POST /api/auth/recover` — Sends password recovery email via Supabase Auth.
* `GET /api/auth/me` — Returns `{ configured, user }`.
* `GET / PATCH /api/profile` — Reads or updates own profile (`role` edits rejected with `403`).

## Brands & Verification
* `GET /api/brands?q=&country=&verified=&page=&limit=&mine=` — Paginated approved brands (or caller's own brands when `mine=true`).
* `POST /api/brands` — Registers a brand (`brand_owner` / `admin`, starts `pending` and `is_verified = false`).
* `GET / PATCH /api/brands/[slug]` — Reads single brand + products, or updates own brand.
* `POST /api/brands/[slug]/verify` — Submits a `brand_verification_requests` entry for owned brand.

## Products & Storage
* `GET /api/products?q=&categoryId=&brandId=&minPrice=&maxPrice=&sort=&page=&limit=&mine=` — Paginated/sorted published products.
* `POST /api/products` — Creates product under owned brand (`listing_status = 'pending'`).
* `GET / PATCH / DELETE /api/products/[slug]` — Reads, updates, or deletes own brand product.
* `POST /api/storage/upload` — Multipart upload (`file`, `bucket`, `brandId`) validating MIME type & file size.

## Favourites, Reviews, Ads, Analytics & Admin
* `GET / POST / DELETE /api/favourites` — Manages authenticated user's brand/product favourites.
* `GET / POST /api/reviews` — Reads published reviews or posts customer review.
* `GET /api/advertisements?placement=` — Returns active, approved `SPONSORED` ads (never mixed into organic search).
* `GET / POST /api/campaigns` — Lists or creates brand campaigns + `SPONSORED` advertisement records.
* `POST /api/analytics/track` — Deduplicated hourly click/impression logging via PostgreSQL RPCs.
* `GET /api/analytics/summary?brandId=` — Aggregated clicks, impressions, and CTR.
* `GET /api/admin/overview` — Admin-only pending queues, users, and payments.
* `POST /api/admin/approvals` — Admin-only approve/reject for `brand`, `verification`, `product`, or `advertisement`.
