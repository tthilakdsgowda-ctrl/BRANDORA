# BRANDORA Community System

## Overview
BRANDORA Community connects customers, creators, and brands across a moderated social discovery feed integrated with customer profiles, custom collections, affiliate disclosures, rewards eligibility, and admin governance.

## Architecture & Routes
- **Community Homepage (`/community`)**: Visual discovery feed surfacing trending discoveries, popular collections, creator recommendations, community posts, trending brands, and popular products (`/api/community/feed`).
- **Member Profiles (`/community/[username]`)**: Public/private customer and creator profiles showing bios, follower/following counts, public collections, and published posts. Private profiles enforce HTTP `403` access restrictions to non-owners (`/api/community/profiles`).
- **BRANDORA Creators (`/community/creators`)**: Creator application intake, real post/engagement analytics, and active affiliate network transparency (`/api/community/creators`).
- **Media Upload (`/api/community/upload`)**: Authenticated image upload validated against `community-images` bucket size/MIME signature rules.
- **Collection Following (`/api/community/collections`)**: Follow/unfollow public customer collections.
- **Admin Moderation (`/api/admin/community` & `AdminCommunityPanel`)**: RBAC-protected KPIs, creator application review/badge assignment, reported content triage, post removal & appeals workflow, comment hiding, member suspension, and audit logging.

## Compliance & Safety Controls
1. **Mandatory Sponsorship & Affiliate Disclosures**: Community posts support explicit `organic`, `sponsored`, `affiliate`, and `paid_partnership` disclosures (`DISCLOSURE_BADGES`).
2. **Privacy & Block Enforcement**: Blocked accounts (`user_blocks`) are excluded from feed responses; private profiles (`is_public = false`) return `403` to non-owners.
3. **Database RLS**: All 12 community tables created in `supabase/migrations/0018_community_social.sql` enable Row Level Security.
4. **URL & Upload Hygiene**: External links require `validateSafeExternalUrl`, and uploaded media enforces magic-byte signature validation (`validateUploadedFileSignature`).
