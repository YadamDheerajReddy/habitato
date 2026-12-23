import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

const pages = [
  "/",
  "/login",
  "/styleguide",
  "/styleguide/shell/gated_community/admin",
  "/styleguide/shell/hostel/resident/issues",
  "/no-such-page",
];

async function useTheme(page: Page, theme: "light" | "dark") {
  await page.context().addCookies([{ name: "theme", value: theme, url: test.info().project.use.baseURL! }]);
}

for (const theme of ["light", "dark"] as const) {
  for (const path of pages) {
    test(`${path} is accessible and fits the screen in ${theme}`, async ({ page }) => {
      const errors: string[] = [];
      page.on("pageerror", (error) => errors.push(error.message));
      page.on("console", (message) => {
        // The browser logs the 404 itself, which is right for the not-found page.
        if (message.type() === "error" && !message.text().includes("404")) errors.push(message.text());
      });
      await useTheme(page, theme);
      await page.emulateMedia({ reducedMotion: "reduce" });
      await page.goto(path);
      await expect(page.locator("html")).toHaveClass(new RegExp(`\\b${theme}\\b`));

      const { violations } = await new AxeBuilder({ page }).analyze();
      expect(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(", ")}`)).toEqual([]);

      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      );
      expect(overflow).toBeLessThanOrEqual(0);
      expect(errors).toEqual([]);
    });
  }
}

test("the reason dialog works by keyboard and never accepts an empty reason", async ({ page }) => {
  await page.goto("/styleguide");
  const open = page.getByRole("button", { name: "Put on hold" });
  await open.focus();
  await page.keyboard.press("Enter");
  const dialog = page.getByRole("dialog", { name: "Why is this on hold?" });
  await expect(dialog).toBeVisible();

  await dialog.getByLabel("Reason", { exact: true }).fill("   ");
  await dialog.getByRole("button", { name: "Put on hold" }).press("Enter");
  await expect(dialog.getByRole("alert")).toContainText("Add a reason");

  await dialog.getByRole("button", { name: "Waiting for a part" }).press("Enter");
  await dialog.getByRole("button", { name: "Put on hold" }).press("Enter");
  await expect(dialog).toBeHidden();
  await expect(page.getByText("Last reason given: Waiting for a part")).toBeVisible();
  await expect(open).toBeFocused();
});

test("choosing a theme changes the page and survives a reload", async ({ page }) => {
  await page.goto("/styleguide");
  await page.getByRole("button", { name: "Dark" }).click();
  await expect(page.locator("body")).toHaveCSS("background-color", "rgb(11, 28, 31)");
  await page.reload();
  await expect(page.locator("body")).toHaveCSS("background-color", "rgb(11, 28, 31)");
  await expect(page.getByRole("button", { name: "Dark" })).toHaveAttribute("aria-pressed", "true");
});

test("the shell shows one menu for the screen size, with the current page marked", async ({ page }) => {
  await page.goto("/styleguide/shell/gated_community/manager/board");
  const menus = page.getByRole("navigation", { name: "Main menu" });
  await expect(menus.filter({ visible: true })).toHaveCount(1);

  // The menu must sit beside or below the page, never on top of it.
  const menu = (await menus.filter({ visible: true }).boundingBox())!;
  const heading = (await page.getByRole("heading", { level: 1 }).boundingBox())!;
  const beside = heading.x >= menu.x + menu.width;
  const above = heading.y + heading.height <= menu.y;
  expect(beside || above).toBe(true);
  expect(Math.round(menu.width)).toBe({ phone: 360, tablet: 88, laptop: 232 }[test.info().project.name]);
  await expect(page.getByRole("link", { name: "Board" })).toHaveAttribute("aria-current", "page");
});

test("a hostel has no guard and no gate, even by address", async ({ request }) => {
  expect((await request.get("/styleguide/shell/hostel/guard")).status()).toBe(404);
});

test("every page carries the security headers, with a fresh nonce each time", async ({ request }) => {
  const first = (await request.get("/")).headers();
  const second = (await request.get("/")).headers();
  expect(first["content-security-policy"]).toContain("frame-ancestors 'none'");
  expect(first["content-security-policy"]).not.toBe(second["content-security-policy"]);
  expect(first["x-content-type-options"]).toBe("nosniff");
  expect(first["referrer-policy"]).toBe("strict-origin-when-cross-origin");
  expect(first["x-powered-by"]).toBeUndefined();
});

test("health reports that the database answered", async ({ request }) => {
  test.skip(!process.env.E2E_DATABASE, "Set E2E_DATABASE=1 when a database is running");
  const response = await request.get("/api/health");
  expect(await response.json()).toEqual({ ok: true, database: "answered" });
  expect(response.status()).toBe(200);
});
