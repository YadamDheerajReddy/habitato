import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Browser, type Page } from "@playwright/test";

const run = Math.random().toString(36).slice(2, 8);
export const letters = (n: number) => Array.from({ length: n }, () => String.fromCharCode(65 + Math.floor(Math.random() * 26))).join("");

/** A new phone, and a new account on it. */
export async function newPerson(browser: Browser, name: string, goingTo = "/start") {
  const { viewport, baseURL } = test.info().project.use;
  const context = await browser.newContext({ viewport, baseURL, reducedMotion: "reduce", hasTouch: false });
  const page = await context.newPage();
  const broken: string[] = [];
  page.on("pageerror", (error) => broken.push(error.message));
  await page.goto(goingTo);
  await page.getByRole("button", { name: "Create an account" }).click();
  await page.getByLabel("Your name").fill(name);
  await page.getByLabel("Email").fill(`${name.toLowerCase().replace(/\W/g, "")}-${run}-${letters(6).toLowerCase()}@e2e.example.com`);
  await page.getByLabel("Password").fill(`e2e-${letters(12)}`);
  await page.getByRole("button", { name: "Create an account" }).click();
  await page.waitForURL((url) => url.pathname !== "/login");
  return Object.assign(page, { broken });
}

export async function setUp(page: Page, kind: "Gated community" | "Hostel", name: string, blocks: [string, number, number][]) {
  await page.goto("/new");
  await page.getByRole("radio", { name: new RegExp(kind) }).check();
  await page.getByRole("button", { name: "Next" }).click();
  await page.getByLabel(/^Name of the/).fill(name);
  await page.getByLabel("Code for issues").fill(letters(4));
  await page.getByRole("button", { name: "Next" }).click();
  for (const [index, [block, floors, each]] of blocks.entries()) {
    if (index) await page.getByRole("button", { name: "Add a block" }).click();
    await page.getByLabel("Block name").nth(index).fill(block);
    await page.getByLabel("Floors", { exact: true }).nth(index).fill(String(floors));
    await page.getByLabel(/per floor$/).nth(index).fill(String(each));
  }
  await look(page, "setup-blocks");
  await page.getByRole("button", { name: "Create community" }).click();
  await expect(page.getByRole("heading", { name: `${name} is ready` })).toBeVisible();
  const slug = (await page.getByRole("link", { name: "Add your people" }).getAttribute("href"))!.split("/")[2];
  return slug;
}

/** Accessible, fits the screen, in both themes. Leaves a picture for people to look at. */
export async function look(page: Page, name: string) {
  await expect(page.locator("h1, [role=dialog] h2").first()).toBeVisible();
  for (const theme of ["light", "dark"] as const) {
    await page.evaluate((value) => { document.documentElement.classList.remove("light", "dark"); document.documentElement.classList.add(value); }, theme);
    const { violations } = await new AxeBuilder({ page }).analyze();
    expect.soft(violations.map((v) => `${name} ${theme} ${v.id}: ${v.nodes.map((n) => n.target).join(", ")}`)).toEqual([]);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect.soft(overflow, `${name} is too wide`).toBeLessThanOrEqual(0);
    await page.screenshot({ path: `screens/${test.info().project.name}/${name}-${theme}.png`, fullPage: name !== "person" });
  }
}

export const codeOn = async (page: Page) => (await page.getByText(/^[A-Z0-9]{4}-[A-Z0-9]{4}-[A-Z0-9]{4}$/).first().textContent())!;

/** Invites someone into a flat, and joins as them on a phone of their own. */
export async function addTenant(browser: Browser, admin: Page, slug: string, who: string, flat: string) {
  await admin.goto(`/c/${slug}/settings/people`);
  await admin.getByRole("button", { name: "Add people" }).click();
  const dialog = admin.getByRole("dialog");
  await dialog.getByRole("button", { name: "Invite one person" }).click();
  await dialog.getByLabel("Their name").fill(who);
  await dialog.getByLabel("Block").selectOption("Cedar");
  await dialog.getByLabel("Flat", { exact: true }).selectOption(flat);
  await dialog.getByRole("radio", { name: "Tenant" }).check();
  await dialog.getByRole("button", { name: "Make the invitation" }).click();
  await expect(dialog.getByRole("heading", { name: `Invitation for ${who}` })).toBeVisible();
  const person = await newPerson(browser, who, `/join?code=${await codeOn(admin)}`);
  await person.getByRole("button", { name: /^Join / }).click();
  await person.waitForURL((url) => url.pathname.startsWith(`/c/${slug}`));
  return person;
}
