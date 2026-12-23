import { expect, test } from "@playwright/test";

test("signed out, every private page leads to sign in and remembers where you were going", async ({ page }) => {
  for (const path of ["/join?code=ABCD-EFGH-JKLM", "/new", "/me", "/start", "/c/some-place/settings/people", "/q/0123456789abcdef0123456789abcdef"]) {
    await page.goto(path);
    const url = new URL(page.url());
    expect(url.pathname).toBe("/login");
    expect(url.searchParams.get("next")).toBe(path);
  }
});

test("a sticker's address must look like one", async ({ request }) => {
  expect((await request.get("/q/not-a-sticker")).status()).toBe(404);
});

test("a cancelled Google sign-in returns quietly, and a broken link says so", async ({ page }) => {
  await page.goto("/auth/callback?error=access_denied&next=/join");
  await expect(page).toHaveURL(/\/login\?next=%2Fjoin$/);
  await expect(page.getByRole("alert").filter({ hasText: /\S/ })).toHaveCount(0);
  await page.goto("/auth/callback?next=https://evil.example");
  await expect(page).toHaveURL(/\/login\?problem=link$/);
  await expect(page.getByText("That sign-in link did not work.")).toBeVisible();
});

test("the form says what is wrong beside each field", async ({ page }) => {
  await page.goto("/login");
  await page.getByRole("button", { name: "Create an account" }).click();
  await page.getByLabel("Email").fill("asha");
  await page.getByLabel("Password").fill("short");
  await page.getByRole("button", { name: "Create an account" }).press("Enter");
  await expect(page.getByLabel("Your name")).toHaveAccessibleDescription(/Enter your name/);
  await expect(page.getByLabel("Email")).toHaveAccessibleDescription(/full email address/);
  await expect(page.getByLabel("Password")).toHaveAccessibleDescription(/at least 8/);
});
