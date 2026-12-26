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
    // Checked when it stands still. Half-faded text has no true contrast.
    await expect.poll(() => page.evaluate(() => document.getAnimations().filter((item) => item.playState === "running" && item.effect?.getTiming().iterations !== Infinity).length)).toBe(0);
    // The title arrives just after the page itself. A page that never gets one fails here.
    await expect(page).toHaveTitle(/\S/);
    let { violations } = await new AxeBuilder({ page }).analyze();
    // Next.js swaps the title for a few milliseconds when a live page refreshes. It must be back within a second, and then everything is checked again.
    if (violations.some((v) => v.id === "document-title")) {
      await expect(page).toHaveTitle(/\S/, { timeout: 1000 });
      ({ violations } = await new AxeBuilder({ page }).analyze());
    }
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

/** A large JPEG that says where it was taken, as a phone camera makes them. */
export async function phonePhoto(page: Page) {
  const base64 = await page.evaluate(() => {
    const canvas = document.createElement("canvas");
    canvas.width = 2400;
    canvas.height = 1200;
    const context = canvas.getContext("2d")!;
    for (let x = 0; x < 24; x++) {
      context.fillStyle = `hsl(${x * 15} 60% 50%)`;
      context.fillRect(x * 100, 0, 100, 1200);
    }
    return canvas.toDataURL("image/jpeg").split(",")[1];
  });
  const plain = Buffer.from(base64, "base64");
  const tiff = Buffer.alloc(44);
  tiff.write("II*\0", 0, "latin1");
  tiff.writeUInt32LE(8, 4);
  tiff.writeUInt16LE(1, 8); // One entry: the address of the GPS block.
  tiff.writeUInt16LE(0x8825, 10); tiff.writeUInt16LE(4, 12); tiff.writeUInt32LE(1, 14); tiff.writeUInt32LE(26, 18);
  tiff.writeUInt16LE(1, 26); // One entry: north.
  tiff.writeUInt16LE(1, 28); tiff.writeUInt16LE(2, 30); tiff.writeUInt32LE(2, 32); tiff.write("N\0", 36, "latin1");
  const body = Buffer.concat([Buffer.from("Exif\0\0", "latin1"), tiff]);
  const head = Buffer.from([0xff, 0xe1, 0, 0]);
  head.writeUInt16BE(body.length + 2, 2);
  return { name: "leak.jpg", mimeType: "image/jpeg", buffer: Buffer.concat([plain.subarray(0, 2), head, body, plain.subarray(2)]) };
}

/** Invites someone who works here, and joins as them on a phone of their own. */
export async function addWorker(browser: Browser, admin: Page, slug: string, who: string, role: "Staff" | "Manager", work: string[] = []) {
  await admin.goto(`/c/${slug}/settings/people`);
  await admin.getByRole("button", { name: "Add people" }).click();
  const dialog = admin.getByRole("dialog");
  await dialog.getByRole("button", { name: "Invite one person" }).click();
  await dialog.getByLabel("Role").selectOption(role);
  await dialog.getByLabel("Their name").fill(who);
  for (const item of work) await dialog.getByLabel(item, { exact: true }).check();
  await dialog.getByRole("button", { name: "Make the invitation" }).click();
  await expect(dialog.getByRole("heading", { name: `Invitation for ${who}` })).toBeVisible();
  const person = await newPerson(browser, who, `/join?code=${await codeOn(admin)}`);
  await person.getByRole("button", { name: /^Join / }).click();
  await person.waitForURL((url) => url.pathname.startsWith(`/c/${slug}`));
  return person;
}
