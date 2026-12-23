import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Browser, type Page } from "@playwright/test";
import jsQR from "jsqr";

// Real people, real sign-ups, a real database. Runs on GitHub, where Supabase is started for the test.
test.skip(!process.env.E2E_DATABASE, "Set E2E_DATABASE=1 when a database is running");
test.describe.configure({ timeout: 120_000 });

const run = Math.random().toString(36).slice(2, 8);
const letters = (n: number) => Array.from({ length: n }, () => String.fromCharCode(65 + Math.floor(Math.random() * 26))).join("");

/** A new phone, and a new account on it. */
async function newPerson(browser: Browser, name: string, goingTo = "/start") {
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

async function setUp(page: Page, kind: "Gated community" | "Hostel", name: string, blocks: [string, number, number][]) {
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
async function look(page: Page, name: string) {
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

const codeOn = async (page: Page) => (await page.getByText(/^[A-Z0-9]{4}-[A-Z0-9]{4}-[A-Z0-9]{4}$/).first().textContent())!;

test("a hostel is set up; a student joins from a poster, waits, and gets in when approved; a sticker opens its place", async ({ browser }) => {
  const warden = await newPerson(browser, "Farida Warden");
  await expect(warden.getByRole("heading", { name: "Find your community" })).toBeVisible();
  await look(warden, "start");
  const name = `Hostel ${letters(5)}`;
  const slug = await setUp(warden, "Hostel", name, [["North", 3, 4], ["South", 2, 6]]);
  await look(warden, "setup-done");

  await warden.goto(`/c/${slug}/settings/people/posters`);
  await warden.getByLabel("Block").selectOption("North");
  await warden.getByRole("button", { name: "Make the poster" }).click();
  await expect(warden.getByText("Do you live in North?")).toBeVisible();
  await look(warden, "poster");
  const code = await codeOn(warden);

  const student = await newPerson(browser, "Kiran Student", `/join?code=${code}`);
  await expect(student.getByRole("heading", { name: `Join ${name}` })).toBeVisible();
  await student.getByRole("button", { name: "Ask to join" }).click();
  await expect(student.getByText("Choose a room.")).toBeVisible();
  await expect(student.getByLabel("Block").locator("option")).toHaveCount(2); // "Choose" and North: never South.
  await student.getByLabel("Room").selectOption("302");
  await look(student, "join-poster");
  await student.getByRole("button", { name: "Ask to join" }).click();
  await expect(student.getByRole("heading", { name: "Your request is with the office" })).toBeVisible();
  await expect(student.getByText("North 302")).toBeVisible();
  await look(student, "waiting");
  await student.goto(`/c/${slug}`);
  await expect(student).toHaveURL(new RegExp(`/access/${slug}$`));

  await warden.goto(`/c/${slug}/settings/people`);
  await expect(warden.getByText("Kiran Student asks to join as student, North 302")).toBeVisible();
  await expect(warden.getByText("Nobody is registered there yet.")).toBeVisible();
  await look(warden, "people-request");
  await warden.getByRole("button", { name: "Approve" }).click();
  await expect(student.getByRole("heading", { level: 1, name })).toBeVisible({ timeout: 30_000 }); // No reload.
  await look(student, "home-student");

  // Hostels have no gate, no guests and no guards.
  for (const path of ["gate", "guests"]) {
    await warden.goto(`/c/${slug}/${path}`);
    await expect(warden.getByText("We could not find this page.")).toBeVisible();
  }
  await warden.goto(`/c/${slug}/settings/people`);
  await expect(warden.getByLabel("Role").locator("option", { hasText: "Guard" })).toHaveCount(0);

  // Read the sticker the way a camera would.
  await warden.goto(`/c/${slug}/settings/stickers`);
  await look(warden, "stickers");
  const sticker = warden.getByRole("img", { name: "QR code for North, Floor 2" });
  const pixels = await sticker.evaluate(async (svg) => {
    const copy = svg.cloneNode(true) as SVGElement;
    copy.setAttribute("width", "300");
    copy.setAttribute("height", "300");
    const style = getComputedStyle(svg);
    copy.querySelector("rect")!.setAttribute("fill", style.backgroundColor);
    copy.querySelector("path")!.setAttribute("fill", style.color);
    const image = new Image();
    image.src = `data:image/svg+xml,${encodeURIComponent(new XMLSerializer().serializeToString(copy))}`;
    await image.decode();
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 300;
    const context = canvas.getContext("2d")!;
    context.drawImage(image, 0, 0);
    return Array.from(context.getImageData(0, 0, 300, 300).data);
  });
  const address = jsQR(new Uint8ClampedArray(pixels), 300, 300)?.data;
  expect(address).toMatch(/^http:\/\/localhost:3100\/q\/[0-9a-f]{32}$/);
  await student.goto(address!);
  await expect(student.getByText("Place: North, Floor 2")).toBeVisible();

  // Someone from outside learns nothing from the same sticker.
  const stranger = await newPerson(browser, "Stranger", new URL(address!).pathname);
  await expect(stranger.getByText("We could not find this page.")).toBeVisible();
  expect([...warden.broken, ...student.broken, ...stranger.broken]).toEqual([]);
});

test("printing puts eight stickers on each A4 page, and no menus", async ({ browser }) => {
  test.skip(test.info().project.name !== "laptop", "One size is enough for paper");
  const admin = await newPerson(browser, "Print Admin");
  const slug = await setUp(admin, "Gated community", `Print ${letters(5)}`, [["Cedar", 19, 1]]); // 20 stickers: 3 pages
  await admin.goto(`/c/${slug}/settings/stickers`);
  await expect(admin.getByText("20 stickers on 3 pages.")).toBeVisible();
  const pdf = await admin.pdf({ preferCSSPageSize: true, path: "screens/stickers.pdf" });
  expect(pdf.toString("latin1").match(/\/Type\s*\/Page\b/g)).toHaveLength(3);
  await admin.emulateMedia({ media: "print" });
  await expect(admin.getByRole("navigation")).toHaveCount(0);
  const box = (await admin.getByRole("img", { name: "QR code for Cedar", exact: true }).boundingBox())!;
  expect(box.width).toBeGreaterThan(150); // 48 mm is about 181 pixels.
});

test("an owner, a tenant and an electrician join; a moved-out tenant is locked out on the next tap", async ({ browser }) => {
  const admin = await newPerson(browser, "Asha Admin");
  const name = `Meadows ${letters(5)}`;
  const slug = await setUp(admin, "Gated community", name, [["Cedar", 4, 4]]);
  const people = `/c/${slug}/settings/people`;

  async function invite(who: string, choose: (dialog: ReturnType<Page["getByRole"]>) => Promise<void>) {
    const started = Date.now();
    await admin.goto(people);
    await admin.getByRole("button", { name: "Add people" }).click();
    const dialog = admin.getByRole("dialog");
    await dialog.getByRole("button", { name: "Invite one person" }).click();
    await dialog.getByLabel("Their name").fill(who);
    await choose(dialog);
    if (who === "Leela Tenant") await look(admin, "invite-form");
    await dialog.getByRole("button", { name: "Make the invitation" }).click();
    await expect(dialog.getByRole("heading", { name: `Invitation for ${who}` })).toBeVisible();
    if (who === "Leela Tenant") await look(admin, "invite-ready");
    const code = await codeOn(admin);
    const person = await newPerson(browser, who, `/join?code=${code}`);
    if (who === "Leela Tenant") await look(person, "join-personal");
    await person.getByRole("button", { name: `Join ${name}` }).click();
    await person.waitForURL((url) => url.pathname.startsWith(`/c/${slug}`));
    expect(Date.now() - started).toBeLessThan(60_000);
    return person;
  }
  const flat = (number: string, kind: "Owner" | "Tenant") => async (dialog: ReturnType<Page["getByRole"]>) => {
    await dialog.getByLabel("Flat", { exact: true }).selectOption(number);
    await dialog.getByRole("radio", { name: kind }).check();
  };

  const owner = await invite("Omar Owner", async (dialog) => {
    await flat("402", "Owner")(dialog);
    await dialog.getByLabel(/Lives here/).uncheck();
  });
  await expect(owner.getByText("Your place: Cedar 402")).toBeVisible();
  const tenant = await invite("Leela Tenant", async (dialog) => {
    await flat("402", "Tenant")(dialog);
    await expect(dialog.getByText("Cedar 402 has Omar Owner (owner). Is anyone moving out?")).toBeVisible();
    await dialog.getByLabel(/Lease ends/).fill(new Date(Date.now() + 4 * 86_400_000).toISOString().slice(0, 10));
  });
  const electrician = await invite("Ravi Electrician", async (dialog) => {
    await dialog.getByLabel("Role").selectOption("Staff");
    await dialog.getByLabel("Electrical").check();
  });
  await expect(electrician).toHaveURL(new RegExp(`/c/${slug}/jobs`));

  await admin.goto(people);
  await expect(admin.getByRole("heading", { name: "Leaving soon" })).toBeVisible();
  await expect(admin.getByRole("button", { name: /Omar Owner/ })).toContainText("Lives elsewhere");
  await expect(admin.getByRole("button", { name: /Ravi Electrician/ })).toContainText("Electrical");
  await look(admin, "people");

  // The tenant is already inside, with the menu on screen.
  await tenant.goto(`/c/${slug}`);
  await admin.getByRole("button", { name: /Leela Tenant/ }).click();
  await look(admin, "person");
  await admin.getByRole("button", { name: "Move out" }).click();
  
  await expect(admin.getByText("Leela Tenant will lose access now. Their past reports stay.")).toBeVisible();
  await admin.getByRole("button", { name: "Move out" }).click();
  await expect(admin.getByText("Leela Tenant no longer has access.")).toBeVisible();
  await tenant.getByRole("link", { name: "Issues", exact: true }).filter({ visible: true }).click();
  await expect(tenant.getByRole("heading", { name: `You no longer have access to ${name}.` })).toBeVisible();
  await look(tenant, "moved-out");

  // The owner is untouched. The only admin cannot leave.
  await owner.reload();
  await expect(owner.getByRole("heading", { level: 1 })).toContainText(name);
  await admin.goto(people);
  await admin.getByRole("button", { name: /Asha Admin/ }).click();
  await admin.getByRole("button", { name: "End role" }).click();
  await admin.getByRole("button", { name: "End role" }).click();
  await expect(admin.getByText("This is the only admin.")).toBeVisible();

  // The electrician becomes a manager, who can invite residents only.
  await admin.goto(people);
  await admin.getByRole("button", { name: /Ravi Electrician/ }).click();
  await admin.getByRole("dialog").getByLabel("Role").selectOption("Manager");
  await admin.getByRole("button", { name: "Change role" }).click();
  await expect(admin.getByText("Saved")).toBeVisible();
  await electrician.goto(people);
  await electrician.getByRole("button", { name: "Add people" }).click();
  await electrician.getByRole("button", { name: "Invite one person" }).click();
  await expect(electrician.getByRole("dialog").getByLabel("Their name")).toBeVisible();
  await expect(electrician.getByRole("dialog").getByLabel("Role")).toHaveCount(0);
  await electrician.goto(`/c/${slug}/settings`);
  await expect(electrician.getByText("We could not find this page.")).toBeVisible();
  expect([...admin.broken, ...tenant.broken, ...owner.broken, ...electrician.broken]).toEqual([]);
});

test("a list of 50 with three bad rows flags exactly those three", async ({ browser }) => {
  const admin = await newPerson(browser, "List Admin");
  const slug = await setUp(admin, "Gated community", `List ${letters(5)}`, [["Cedar", 5, 10]]);
  await admin.goto(`/c/${slug}/settings/people/import`);
  const rows = Array.from({ length: 50 }, (_, i) => `Person ${i + 1},Cedar,${(Math.floor(i / 10) + 1) * 100 + (i % 10) + 1},tenant,`);
  rows[4] = "Person 5,Cedar,999,tenant,";
  rows[17] = ",Cedar,208,owner,";
  rows[40] = "Person 41,Cedar,501,lodger,";
  await admin.getByLabel(/Save it as CSV/).setInputFiles({ name: "people.csv", mimeType: "text/csv", buffer: Buffer.from(["name,block,flat,type,end_date", ...rows].join("\r\n")) });
  await expect(admin.getByText("3 of 50 rows need fixing.")).toBeVisible();
  await expect(admin.getByText("There is no flat Cedar 999.")).toBeVisible();
  await look(admin, "import");
  await admin.getByRole("button", { name: "Make 47 links" }).click();
  await expect(admin.getByText("47 links are ready")).toBeVisible();
  await expect(admin.getByRole("img", { name: /QR code/ })).toHaveCount(47);
  await look(admin, "import-slips");
  await admin.goto(`/c/${slug}/settings/people`);
  await admin.getByLabel("Status").selectOption("Invited");
  await expect(admin.getByRole("button", { name: /Cancel the invitation for/ })).toHaveCount(47);
  await admin.getByRole("button", { name: "Cancel the invitation for Person 1", exact: true }).click();
  await expect(admin.getByRole("button", { name: /Cancel the invitation for/ })).toHaveCount(46);
});

test("an admin changes places, categories, deadlines, the Safe Desk and their own profile", async ({ browser }) => {
  const admin = await newPerson(browser, "Settings Admin");
  const slug = await setUp(admin, "Gated community", `Set ${letters(5)}`, [["Cedar", 2, 2]]);
  const base = `/c/${slug}/settings`;
  await admin.goto(base);
  await admin.getByRole("button", { name: "Add a place" }).click();
  await admin.getByLabel("Name").fill("Main gate");
  await admin.getByLabel(/This is a gate/).check();
  await admin.getByRole("button", { name: "Add", exact: true }).click();
  await expect(admin.getByRole("button", { name: "Change Main gate" })).toBeVisible();
  await admin.getByRole("button", { name: "Move Main gate up" }).click();
  await expect(admin.getByRole("button", { name: "Move Main gate up" })).toBeDisabled();
  await admin.getByRole("button", { name: /^Cedar/ }).click();
  await look(admin, "settings-places");
  await admin.getByRole("button", { name: "Change Main gate" }).click();
  await admin.getByRole("button", { name: "Remove" }).click();
  await admin.getByRole("button", { name: "Remove" }).click();
  await expect(admin.getByRole("button", { name: "Change Main gate" })).toHaveCount(0);

  await admin.goto(`${base}/categories`);
  await admin.getByRole("button", { name: /Plumbing/ }).click();
  await admin.getByLabel("Name").fill("Water and pipes");
  await admin.getByLabel("Default person").selectOption("Settings Admin");
  await look(admin, "settings-category");
  await admin.getByRole("button", { name: "Save" }).click();
  await expect(admin.getByRole("button", { name: /Water and pipes/ })).toContainText("Settings Admin");
  await admin.getByRole("button", { name: /Conduct/ }).click();
  await expect(admin.getByText("This cannot be turned off.")).toBeVisible();
  await expect(admin.getByLabel(/People can choose this/)).toHaveCount(0);

  await admin.goto(`${base}/deadlines`);
  const reply = admin.getByRole("group", { name: "Reply within" }).first().getByLabel("How many");
  await reply.fill("9999");
  await admin.getByRole("button", { name: "Save" }).click();
  await expect(admin.getByText(/Critical: the fix needs more time/)).toBeVisible();
  await reply.fill("20");
  await admin.getByRole("button", { name: "Save" }).click();
  await expect(admin.getByText("Saved")).toBeVisible();
  await admin.reload();
  await expect(reply).toHaveValue("20");
  await look(admin, "settings-deadlines");

  await admin.goto(`${base}/safe-desk`);
  await expect(admin.getByText(/Choose at least two people, so a report/)).toBeVisible();
  await admin.getByRole("button", { name: "Add a contact" }).click();
  await admin.getByLabel("Who it is").fill("Test helpline");
  await admin.getByLabel("Phone number").fill("call me");
  await admin.getByRole("button", { name: "Save" }).click();
  await expect(admin.getByText("Enter a phone number, digits only.")).toBeVisible();
  await admin.getByLabel("Phone number").fill("1800 000 000");
  await admin.getByRole("button", { name: "Save" }).click();
  await expect(admin.getByText("Saved")).toBeVisible();
  await look(admin, "settings-safe-desk");

  await admin.goto("/me");
  await admin.getByLabel("Your name").fill("Renamed Admin");
  await admin.getByRole("button", { name: "Save" }).click();
  await expect(admin.getByText("Saved")).toBeVisible();
  const picture = await admin.screenshot();
  await admin.locator("input[type=file]").setInputFiles({ name: "me.png", mimeType: "image/png", buffer: picture });
  await expect(admin.getByRole("img", { name: "Your photo" })).toBeVisible();
  await look(admin, "me");
  await admin.getByRole("button", { name: "Sign out" }).click();
  await expect(admin).toHaveURL(/\/login$/);
  await admin.goto(base);
  await expect(admin).toHaveURL(/\/login\?next=/);
  expect(admin.broken).toEqual([]);
});
