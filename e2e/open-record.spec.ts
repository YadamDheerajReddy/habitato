import { expect, test, type Page } from "@playwright/test";
import { Client } from "pg";
import { addTenant, addWorker, letters, look, newPerson, setUp } from "./helpers";

const lit = (page: Page, block: string, glow?: "open" | "late") => page.getByRole("button", { name: new RegExp(`^${block},`) }).locator(glow ? `[data-window=${glow}]` : "[data-window]");
const places = (page: Page) => page.evaluate(() => [...document.querySelectorAll("[data-window]")].map((item) => `${item.getAttribute("x")},${item.getAttribute("y")}`));

test("windows light up, turn red and go dark one at a time, and stay put between visits", async ({ page }) => {
  await page.goto("/styleguide");
  await expect(lit(page, "Cedar")).toHaveCount(5);
  await expect(lit(page, "Cedar", "late")).toHaveCount(1);
  const first = await places(page);
  await page.reload();
  expect(await places(page)).toEqual(first);

  await page.getByRole("button", { name: "New issue in Cedar" }).click();
  await expect(lit(page, "Cedar")).toHaveCount(6);
  await expect(page.locator(".window-new")).toHaveCount(1);
  expect(await places(page)).toEqual(expect.arrayContaining(first));
  await page.getByRole("button", { name: "One becomes overdue" }).click();
  await expect(lit(page, "Cedar", "late")).toHaveCount(2);
  await expect(lit(page, "Cedar")).toHaveCount(6);
  await page.getByRole("button", { name: "One is confirmed fixed" }).click();
  await expect(lit(page, "Cedar")).toHaveCount(5);
  await expect(page.locator(".window-tick")).toHaveCount(1);
  await expect(page.getByRole("button", { name: "Cedar, 4 open, 2 overdue, 1 to confirm, health 72" })).toBeVisible();
});

test("the first visit of the day lights the windows in turn, and reduced motion skips it", async ({ page }) => {
  await page.goto("/styleguide?wake=1");
  const timing = () => page.evaluate(() => [...document.querySelectorAll(".window-wake")].map((item) => { const style = getComputedStyle(item); return parseFloat(style.animationDelay) * 1000 + parseFloat(style.animationDuration) * 1000; }));
  const ends = await timing();
  expect(new Set(ends).size).toBeGreaterThan(5);
  expect(Math.max(...ends)).toBeLessThanOrEqual(900);
  await page.emulateMedia({ reducedMotion: "reduce" });
  expect(Math.max(...(await timing()))).toBeLessThan(1);
});

test("a block and the list work by keyboard", async ({ page }) => {
  await page.goto("/styleguide");
  const cedar = page.getByRole("button", { name: /^Cedar,/ });
  await cedar.press("Enter");
  await expect(cedar).toHaveAttribute("aria-pressed", "true");
  await cedar.press("Space");
  await expect(cedar).toHaveAttribute("aria-pressed", "false");
  await page.getByRole("button", { name: "List", exact: true }).press("Enter");
  await expect(page.getByRole("row", { name: /^Cedar 4 1 1 72$/ })).toBeVisible();
  expect(await page.getByRole("table").first().evaluate((table) => table.parentElement!.scrollWidth - table.parentElement!.clientWidth)).toBeLessThanOrEqual(0);
});

test("Verify, the maths, a damaged history, and a copy to tamper with", async ({ page }) => {
  test.setTimeout(120_000); // Three full accessibility checks of a long page.
  await page.goto("/styleguide");
  await page.getByRole("button", { name: "Verify" }).click();
  await expect(page.getByText("History is intact. 4 entries checked, none changed.")).toBeVisible();
  await page.getByRole("button", { name: "Show the maths" }).click();
  await expect(page.getByRole("region", { name: "The maths" }).getByText("They match")).toHaveCount(4);
  await look(page, "ledger-maths");

  await page.getByRole("button", { name: "Try to change a copy" }).click();
  const copy = page.getByRole("region", { name: "This is a copy" });
  await copy.getByLabel("Entry to change").selectOption({ label: "Entry 2: Put on hold" });
  await copy.getByLabel("Change anything in its text").press("Control+End");
  await copy.getByLabel("Change anything in its text").press("x");
  await expect(copy.getByText("Entry 2 does not match. It or something before it was changed.")).toBeVisible();
  await look(page, "ledger-copy");
  for (const entry of [2, 3, 4]) await copy.getByRole("button", { name: `Make a new fingerprint for entry ${entry}` }).click();
  await expect(copy.getByText("The copy fits together again, after every later entry was redone.")).toBeVisible();
  await copy.getByRole("button", { name: "Start again" }).click();
  await expect(copy.getByText("Nothing is changed yet. All entries match.")).toBeVisible();

  await page.getByRole("button", { name: "Check a damaged history" }).click();
  await page.getByRole("button", { name: "Verify" }).click();
  await expect(page.getByText("Entry 3 does not match. It or something before it was changed.").first()).toBeVisible();
  await expect(page.getByLabel("Report for the committee")).toContainText("the history of SKY-0142 does not match");
  await expect(page.getByLabel("Report for the committee")).not.toContainText("motor");
  await look(page, "ledger-broken");
});

test.describe("with a database", () => {
  test.skip(!process.env.E2E_DATABASE, "Set E2E_DATABASE=1 when a database is running");
  test.describe.configure({ timeout: 240_000 });

  test("a confirmed fix darkens a window on another phone, and the history proves itself", async ({ browser }) => {
    const admin = await newPerson(browser, "Asha Admin");
    const slug = await setUp(admin, "Gated community", `Lights ${letters(5)}`, [["Cedar", 4, 3], ["Aster", 3, 4]]);
    const ravi = await addWorker(browser, admin, slug, "Ravi Plumber", "Staff", ["Plumbing"]);
    const ana = await addTenant(browser, admin, slug, "Ana Tenant", "101");

    await admin.goto(`/c/${slug}`);
    await expect(admin.getByRole("heading", { name: "Every window is dark." })).toBeVisible();
    await look(admin, "home-dark");
    await admin.evaluate(() => { (window as { stayed?: boolean }).stayed = true; });

    await ana.goto(`/c/${slug}/report`);
    await ana.getByLabel("What is wrong?").fill("Water is dripping in the corridor");
    await ana.getByLabel("Where is it?").selectOption("Cedar");
    await ana.getByRole("button", { name: "Report issue" }).click();
    await expect(ana.getByRole("heading", { name: /^Reported as / })).toBeVisible();
    await expect(lit(admin, "Cedar", "open")).toHaveCount(1);
    await expect(admin.getByRole("heading", { name: "1 window is lit" })).toBeVisible();
    await expect(admin.getByRole("link", { name: /Water is dripping in the corridor/ })).toBeVisible();
    await expect(lit(admin, "Aster")).toHaveCount(0);

    // Ravi marks it fixed, with an awkward note. The window stays lit, because Ana has not agreed yet.
    await admin.context().newPage().then(async (page) => {
      await page.goto(`/c/${slug}/issues/1`);
      await page.getByRole("button", { name: "Assign" }).click();
      await page.getByRole("dialog").getByRole("button", { name: /Ravi Plumber/ }).click();
      await expect(page.getByText("Ravi Plumber has this")).toBeVisible();
      await page.close();
    });
    await ravi.goto(`/c/${slug}/issues/1`);
    await ravi.getByRole("button", { name: "Start", exact: true }).click();
    await ravi.getByRole("button", { name: "Mark fixed" }).click();
    await ravi.getByRole("dialog").getByLabel("Note").fill("Sealed a|b\\c 🔧 पाइप ठीक है పైపు బాగుంది");
    await ravi.getByLabel("No photo? Say why").fill("It is behind the wall");
    await ravi.getByRole("dialog").getByRole("button", { name: "Mark fixed" }).click();
    await expect(admin.getByText("1 is marked as fixed and waits for the reporter to agree.")).toBeVisible();
    await expect(lit(admin, "Cedar", "open")).toHaveCount(1);
    await look(admin, "home-lit");

    await ana.goto(`/c/${slug}`);
    await expect(ana.getByRole("heading", { name: "Needs you" })).toBeVisible();
    await look(ana, "home-needs-you");
    await ana.getByRole("link", { name: /Water is dripping/ }).first().click();
    await ana.getByRole("button", { name: "Yes, fixed" }).click();
    await expect(ana.getByRole("group", { name: "How well was it fixed?" })).toBeVisible();
    await expect(lit(admin, "Cedar")).toHaveCount(0);
    await expect(admin.getByRole("heading", { name: "Every window is dark." })).toBeVisible();
    await expect(admin.getByText("1 was fixed in the last 7 days.")).toBeVisible();
    expect(await admin.evaluate(() => (window as { stayed?: boolean }).stayed)).toBe(true);

    // The list says the same, filters the same, and is remembered.
    await admin.getByRole("button", { name: "List", exact: true }).click();
    await admin.getByRole("button", { name: "Cedar", exact: true }).click();
    await expect(admin).toHaveURL(/\?block=/);
    await expect(admin.getByRole("heading", { name: "Behind the lit windows in Cedar" })).toBeVisible();
    await admin.reload();
    await expect(admin.getByRole("table")).toBeVisible();
    await look(admin, "home-list");

    await ana.getByRole("button", { name: "Verify" }).click();
    await expect(ana.getByText(/^History is intact\. \d+ entries checked, none changed\.$/)).toBeVisible();
    await look(ana, "verify");

    // Someone with full access to the database rewrites one entry. This database is thrown away afterwards.
    const database = new Client({ connectionString: "postgresql://postgres:postgres@127.0.0.1:54322/postgres" });
    await database.connect();
    try {
      await database.query("begin");
      await database.query("alter table public.issue_events disable trigger keep_ledger");
      const changed = await database.query("update public.issue_events set note = 'All good' where seq = 4 and issue_id = (select i.id from public.issues i join public.communities c on c.id = i.community_id where c.slug = $1 and i.number = 1)", [slug]);
      expect(changed.rowCount).toBe(1);
      await database.query("alter table public.issue_events enable trigger keep_ledger");
      await database.query("commit");
    } finally {
      await database.end();
    }
    await ana.getByRole("button", { name: "Verify" }).click();
    await expect(ana.getByText("Entry 4 does not match. It or something before it was changed.").first()).toBeVisible();

    await admin.goto(`/c/${slug}/transparency`);
    await expect(admin.getByText("In the last 30 days, 1 of 1 issue was fixed on time.")).toBeVisible();
    await expect(admin.getByRole("heading", { name: "Nothing is overdue now." })).toBeVisible();
    await expect(admin.getByRole("row", { name: /^Plumbing/ })).toBeVisible();
    await look(admin, "transparency");
    await admin.getByRole("link", { name: "7 days" }).click();
    await expect(admin.getByText("In the last 7 days, 1 of 1 issue was fixed on time.")).toBeVisible();
    expect([...admin.broken, ...ravi.broken, ...ana.broken]).toEqual([]);
  });

  test("the public page holds days, numbers and fingerprints, and nothing else", async ({ request }) => {
    const response = await request.get("/api/ledger/root");
    expect(response.status()).toBe(200);
    const { fingerprints } = await response.json();
    expect(fingerprints.length).toBeGreaterThan(0);
    for (const row of fingerprints) {
      expect(Object.keys(row).sort()).toEqual(["date", "entries", "fingerprint"]);
      expect(row.fingerprint).toMatch(/^[0-9a-f]{64}$/);
    }
  });
});
