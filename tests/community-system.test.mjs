import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";

const ROOT = process.cwd();
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), "utf8");

test("Community schema enables RLS on all 12 tables and prevents duplicate likes/saves", () => {
  const sql = read("supabase/migrations/0018_community_social.sql");
  const expectedTables = [
    "community_profiles",
    "user_follows",
    "user_blocks",
    "community_posts",
    "community_post_images",
    "community_post_likes",
    "community_post_comments",
    "community_post_saves",
    "collection_followers",
    "creator_applications",
    "community_reports",
    "community_moderation_actions",
  ];

  for (const table of expectedTables) {
    assert.ok(sql.includes(`CREATE TABLE IF NOT EXISTS public.${table}`), `Missing table ${table}`);
    assert.ok(sql.includes(`ALTER TABLE public.${table} ENABLE ROW LEVEL SECURITY`), `Missing RLS on ${table}`);
  }
  assert.ok(sql.includes("UNIQUE (post_id, user_id)"), "Duplicate like/save unique constraint missing");
});

test("Community profile API strictly blocks private profiles for non-owners", () => {
  const profilesApi = read("src/app/api/community/profiles/route.ts");
  assert.ok(profilesApi.includes("403"), "Private profiles must return HTTP 403 to non-owners");
  assert.ok(profilesApi.includes("is_public"), "Visibility check must inspect is_public");
  assert.ok(profilesApi.includes("user_blocks"), "Profile actions must support user blocking");
});

test("Community posts API validates external URLs, disclosures, replies, and appeals", () => {
  const postsApi = read("src/app/api/community/posts/route.ts");
  const coreLib = read("src/lib/community/core.ts");
  assert.ok(postsApi.includes("validateSafeExternalUrl"), "External link validation required on community posts");
  assert.ok(postsApi.includes("parentCommentId"), "Nested comment reply support required");
  assert.ok(postsApi.includes("appeal"), "Post moderation appeal support required");
  assert.ok(coreLib.includes("sponsored") && coreLib.includes("affiliate"), "Sponsorship/affiliate disclosures required");
});

test("Admin community moderation API & panel support creator verification, reports, and appeals", () => {
  const adminApi = read("src/app/api/admin/community/route.ts");
  const adminPanel = read("src/components/AdminCommunityPanel.tsx");
  assert.ok(adminApi.includes("writeAdminAuditLog"), "Admin moderation must emit audit logs");
  assert.ok(adminApi.includes("creator_application") && adminApi.includes("approve_appeal"), "Creator approval and appeal handling required");
  assert.ok(adminPanel.includes("/api/admin/community"), "AdminCommunityPanel must connect to /api/admin/community");
});

test("Community UI components do not leak server secrets or privileged helpers", () => {
  const uiFiles = [
    "src/app/community/page.tsx",
    "src/app/community/[username]/page.tsx",
    "src/app/community/creators/page.tsx",
    "src/components/AdminCommunityPanel.tsx",
  ];
  const forbidden = ["SUPABASE_SERVICE_ROLE_KEY", "OPENAI_API_KEY", "@/lib/supabase/admin", "@/lib/admin/rbac"];
  for (const file of uiFiles) {
    const content = read(file);
    for (const token of forbidden) {
      assert.ok(!content.includes(token), `Forbidden server token ${token} found in ${file}`);
    }
  }
});
