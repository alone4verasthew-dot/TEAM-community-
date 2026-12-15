import { test, expect } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";

type RoleFixture = {
  email?: string;
  password?: string;
};

const roles = {
  member: {
    email: process.env.TFY_E2E_MEMBER_EMAIL,
    password: process.env.TFY_E2E_MEMBER_PASSWORD,
    allowed: ["community-one"],
    denied: ["community-two", "community-three"],
  },
  admin: {
    email: process.env.TFY_E2E_ADMIN_EMAIL,
    password: process.env.TFY_E2E_ADMIN_PASSWORD,
    allowed: ["community-one", "community-two", "community-three"],
    denied: [],
  },
  banner: {
    email: process.env.TFY_E2E_BANNER_EMAIL,
    password: process.env.TFY_E2E_BANNER_PASSWORD,
    allowed: ["community-one", "community-three"],
    denied: ["community-two"],
  },
} as const;

const communityPaths = {
  "community-one": "community-theme-tfy",
  "community-two": "community-theme-admins",
  "community-three": "community-theme-banners",
} as const;

async function signIn(page: import("@playwright/test").Page, account: RoleFixture) {
  if (!account.email || !account.password) test.skip(true, "Set TFY_E2E_* role credentials to run authorization checks.");
  await page.goto("/login");
  await page.getByLabel("Email address").fill(account.email!);
  await page.getByLabel("Password").fill(account.password!);
  await page.getByRole("button", { name: /SIGN IN/i }).click();
  await expect(page).toHaveURL(/\/member(?:\?|$)/);
}

test.describe("TFY member/admin/banner community boundaries", () => {
  for (const [role, account] of Object.entries(roles)) {
    test(`${role} can enter only its assigned communities`, async ({ page }) => {
      await signIn(page, account);
      const allowedCommunities = new Set<string>(account.allowed);
      for (const slug of ["community-one", "community-two", "community-three"] as const) {
        await page.goto(`/community/${slug}`);
        if (allowedCommunities.has(slug)) {
          await expect(page.locator(`main.${communityPaths[slug]}`)).toBeVisible();
        } else {
          await expect(page).toHaveURL(/\/member(?:\?|$)/);
        }
      }
    });
  }
});

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const supabaseKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
const mediaCases = [
  {
    role: "member",
    email: process.env.TFY_E2E_MEMBER_EMAIL,
    password: process.env.TFY_E2E_MEMBER_PASSWORD,
    allowedPath: process.env.TFY_E2E_MEDIA_MEMBER_PATH,
    deniedPath: process.env.TFY_E2E_MEDIA_MEMBER_DENIED_PATH,
  },
  {
    role: "admin",
    email: process.env.TFY_E2E_ADMIN_EMAIL,
    password: process.env.TFY_E2E_ADMIN_PASSWORD,
    allowedPath: process.env.TFY_E2E_MEDIA_ADMIN_PATH,
    deniedPath: process.env.TFY_E2E_MEDIA_ADMIN_DENIED_PATH,
  },
  {
    role: "banner",
    email: process.env.TFY_E2E_BANNER_EMAIL,
    password: process.env.TFY_E2E_BANNER_PASSWORD,
    allowedPath: process.env.TFY_E2E_MEDIA_BANNER_PATH,
    deniedPath: process.env.TFY_E2E_MEDIA_BANNER_DENIED_PATH,
  },
] as const;

test.describe("TFY private chat attachment access", () => {
  for (const item of mediaCases) {
    test(`${item.role} can sign a URL only for an accessible seeded attachment`, async () => {
      test.skip(
        !supabaseUrl || !supabaseKey || !item.email || !item.password || !item.allowedPath || !item.deniedPath,
        "Set Supabase public env values, role credentials, and TFY_E2E_MEDIA_*_PATH and TFY_E2E_MEDIA_*_DENIED_PATH fixtures.",
      );
      const client = createClient(supabaseUrl!, supabaseKey!, {
        auth: { persistSession: false, autoRefreshToken: false },
      });
      const { error: signInError } = await client.auth.signInWithPassword({
        email: item.email!,
        password: item.password!,
      });
      expect(signInError, "test account must authenticate").toBeNull();

      const { data, error } = await client.storage
        .from("tfy-chat-media")
        .createSignedUrl(item.allowedPath!, 60);
      expect(error, "authorized member must be able to sign a private attachment URL").toBeNull();
      expect(data?.signedUrl).toContain("/storage/v1/object/sign/tfy-chat-media/");

      const { data: deniedData, error: deniedError } = await client.storage
        .from("tfy-chat-media")
        .createSignedUrl(item.deniedPath!, 60);
      expect(deniedError, "unauthorized attachment must not receive a signed URL").not.toBeNull();
      expect(deniedData?.signedUrl).toBeUndefined();
      await client.auth.signOut();
    });
  }
});
