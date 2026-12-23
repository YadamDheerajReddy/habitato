import { expect, test, type Page } from "@playwright/test";
import { addTenant, letters, look, newPerson, setUp } from "./helpers";

test.skip(!process.env.E2E_DATABASE, "Set E2E_DATABASE=1 when a database is running");
test.describe.configure({ timeout: 150_000 });

/** A large JPEG that says where it was taken, as a phone camera makes them. */
async function phonePhoto(page: Page) {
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

const send = (page: Page) => page.getByRole("button", { name: "Report issue" }).click();

/** The signed-in person's id, from their own cookie. */
async function idOf(page: Page) {
  const parts = (await page.context().cookies()).filter((cookie) => /-auth-token(\.\d+)?$/.test(cookie.name)).sort((a, b) => a.name.localeCompare(b.name));
  const value = decodeURIComponent(parts.map((cookie) => cookie.value).join(""));
  const session = JSON.parse(value.startsWith("base64-") ? Buffer.from(value.slice(7), "base64url").toString() : value);
  return JSON.parse(Buffer.from(session.access_token.split(".")[1], "base64url").toString()).sub as string;
}

test("a report reaches a neighbour's phone; photos lose their location; private and anonymous hold", async ({ browser }) => {
  const admin = await newPerson(browser, "Asha Admin");
  const slug = await setUp(admin, "Gated community", `Report ${letters(5)}`, [["Cedar", 3, 2], ["Aster", 1, 1]]);
  const ana = await addTenant(browser, admin, slug, "Ana Tenant", "101");
  const ben = await addTenant(browser, admin, slug, "Ben Tenant", "202");

  await ben.goto(`/c/${slug}/issues`);
  await expect(ben.getByText(/^No open issues in Report/)).toBeVisible();
  await look(ben, "issues-empty");

  // Nothing filled in: each missing answer is named.
  await ana.goto(`/c/${slug}/report`);
  await send(ana);
  await expect(ana.getByText("Add a few more words, so people know what to look for.")).toBeVisible();
  await expect(ana.getByText("Choose where it is.")).toBeVisible();
  await expect(ana.getByLabel("What is wrong?")).toBeFocused();
  await look(ana, "report-errors");

  const photo = await phonePhoto(ana);
  expect(photo.buffer.includes("Exif")).toBe(true);
  await ana.getByLabel("What is wrong?").fill("Water is dripping from the ceiling. It started this morning.");
  await expect(ana.getByRole("radio", { name: "Plumbing" })).toBeChecked();
  await expect(ana.getByRole("radio", { name: "High" })).toBeChecked();
  await expect(ana.getByRole("radio", { name: "Critical" })).toHaveCount(0);
  await ana.getByLabel("Where is it?").selectOption("Cedar");
  await ana.getByLabel("Where in Cedar?").selectOption("Floor 2");
  await expect(ana.getByRole("radio", { name: /^Community/ })).toBeChecked();
  await ana.locator("input[type=file]").setInputFiles(photo);
  await expect(ana.getByRole("img", { name: "Photo 1" })).toBeVisible();
  await look(ana, "report-filled");
  await send(ana);
  const title = ana.getByRole("heading", { name: /^Reported as [A-Z]{4}-0001\.$/ });
  await expect(title).toBeVisible();
  await expect(ana.getByText(/^Someone will reply by /)).toBeVisible();
  await expect(ana.getByText("Your photo is added.")).toBeVisible();
  await look(ana, "report-sent");

  // The neighbour finds it, opens the photo and says Me too.
  await ben.reload();
  await ben.getByRole("link", { name: /Water is dripping from the ceiling/ }).click();
  await expect(ben.getByRole("heading", { level: 1, name: "Water is dripping from the ceiling" })).toBeVisible();
  await expect(ben.getByText("It started this morning.")).toBeVisible();
  await expect(ben.getByText("Cedar, Floor 2")).toBeVisible();
  await ben.getByRole("button", { name: /Me too/ }).click();
  await expect(ben.getByRole("button", { name: /Me too/ })).toHaveAttribute("aria-pressed", "true");
  await look(ben, "issue");
  await ben.getByRole("button", { name: /Photo of the issue/ }).click();
  const full = ben.getByRole("dialog").getByRole("img");
  await expect.poll(() => full.evaluate((image: HTMLImageElement) => image.naturalWidth)).toBe(1600);
  const file = await (await ben.request.get((await full.getAttribute("src"))!)).body();
  expect(file.length).toBeGreaterThan(500);
  expect(file.toString("latin1")).not.toMatch(/exif|gps/i);

  // Their own flat is private from the start, and does not exist for the neighbour.
  await ana.getByRole("button", { name: "Report something else" }).click();
  await ana.getByLabel("What is wrong?").fill("Kitchen tap leaks");
  await ana.getByLabel("Where is it?").selectOption({ label: "My place (Cedar 101)" });
  await expect(ana.getByRole("radio", { name: /^Private/ })).toBeChecked();
  await expect(ana.getByRole("radio", { name: "Plumbing" })).toBeChecked();
  await send(ana);
  await expect(ana.getByRole("heading", { name: /-0002\.$/ })).toBeVisible();
  await ben.goto(`/c/${slug}/issues/2`);
  await expect(ben.getByText("This issue does not exist, or you do not have access.")).toBeVisible();
  await look(ben, "issue-hidden");
  await ben.goto(`/c/${slug}/issues/999`);
  await expect(ben.getByText("This issue does not exist, or you do not have access.")).toBeVisible();

  // Anonymous: nothing that reaches the neighbour's browser says who.
  await ana.getByRole("button", { name: "Report something else" }).click();
  await ana.getByLabel("What is wrong?").fill("Loud music every night");
  await ana.getByLabel("Where is it?").selectOption("Aster");
  await ana.getByLabel(/Hide my name/).check();
  await expect(ana.getByRole("radio", { name: "Noise" })).toBeChecked();
  await send(ana);
  await expect(ana.getByRole("heading", { name: /-0003\.$/ })).toBeVisible();
  const reporter = await idOf(ana);
  expect(reporter).toMatch(/^[0-9a-f-]{36}$/);
  const bodies: Promise<string>[] = [];
  ben.on("response", (response) => bodies.push(response.text().catch(() => "")));
  await ben.goto(`/c/${slug}/issues`);
  await expect(ben.getByRole("link", { name: /Loud music/ })).toBeVisible();
  await expect(ben.getByRole("link", { name: /Kitchen tap/ })).toHaveCount(0);
  await look(ben, "issues");
  await ben.goto(`/c/${slug}/issues/3`);
  await expect(ben.getByRole("heading", { level: 1, name: "Loud music every night" })).toBeVisible();
  await expect(ben.getByText("Reporter,")).toBeVisible();
  const received = (await Promise.all(bodies)).join("\n");
  expect(received).toContain("Loud music every night");
  expect(received).not.toContain(reporter);
  expect(received).not.toContain("Ana Tenant");

  // Finding things again.
  await ben.goto(`/c/${slug}/issues`);
  await ben.getByLabel("Search words or code").fill("dripping");
  await ben.getByRole("button", { name: "Search", exact: true }).click();
  await expect(ben.getByRole("link", { name: /Loud music/ })).toHaveCount(0);
  await expect(ben.getByRole("link", { name: /Water is dripping/ })).toBeVisible();
  await ben.getByLabel("Block").selectOption("Aster");
  await expect(ben.getByText("No issue matches this.")).toBeVisible();
  await ben.getByRole("link", { name: "Clear filters" }).click();
  await expect(ben.getByLabel("Search words or code")).toHaveValue("");
  await expect(ben.getByRole("link", { name: /Loud music/ })).toBeVisible();
  await ben.goto(`/c/${slug}/mine`);
  await expect(ben.getByText("You have not reported anything yet.")).toBeVisible();
  await ben.getByRole("link", { name: "Me too" }).click();
  await expect(ben.getByRole("link", { name: /Water is dripping/ })).toBeVisible();
  await ana.goto(`/c/${slug}/mine`);
  await expect(ana.getByRole("main").getByRole("listitem").filter({ hasText: /-000\d/ })).toHaveCount(3);
  await look(ana, "mine");
  expect([...admin.broken, ...ana.broken, ...ben.broken]).toEqual([]);
});

test("a lost answer makes one issue, a lost photo can be sent again, and conduct cannot be sent", async ({ browser }) => {
  const admin = await newPerson(browser, "Signal Admin");
  const slug = await setUp(admin, "Hostel", `Signal ${letters(5)}`, [["North", 2, 2]]);
  await admin.goto(`/c/${slug}/report`);
  await admin.getByLabel("What is wrong?").fill("Corridor light is broken");
  await admin.getByLabel("Where is it?").selectOption("North");
  await expect(admin.getByRole("radio", { name: "Electrical" })).toBeChecked();

  // The report arrives, but the answer never comes back.
  let cut = 0;
  await admin.route(`**/c/${slug}/report*`, async (route) => {
    if (route.request().method() !== "POST" || cut) return route.fallback();
    cut += 1;
    await route.fetch();
    await route.abort("connectionreset");
  });
  await send(admin);
  await expect(admin.getByText(/^We could not reach Habitato/)).toBeVisible();
  expect(cut).toBe(1);

  // Closing the app and opening it again keeps the text. Sending again makes no second issue.
  await admin.reload();
  await expect(admin.getByText("We kept what you wrote last time.")).toBeVisible();
  await expect(admin.getByLabel("What is wrong?")).toHaveValue("Corridor light is broken");
  await admin.locator("input[type=file]").setInputFiles(await phonePhoto(admin));
  await expect(admin.getByRole("img", { name: "Photo 1" })).toBeVisible();
  await admin.route("**/object/upload/sign/**", (route) => route.abort());
  await send(admin);
  await expect(admin.getByRole("heading", { name: /-0001\.$/ })).toBeVisible();
  await expect(admin.getByText("1 photo did not upload. Try again.")).toBeVisible();
  await look(admin, "report-photo-failed");
  await admin.unroute("**/object/upload/sign/**");
  await admin.getByRole("button", { name: "Try again, photo 1" }).click();
  await expect(admin.getByText("Your photo is added.")).toBeVisible();
  await admin.goto(`/c/${slug}/issues`);
  await expect(admin.getByRole("link", { name: /Corridor light is broken/ })).toHaveCount(1);

  // Personal matters: explained, never sent, never kept.
  await admin.goto(`/c/${slug}/report`);
  await expect(admin.getByLabel("What is wrong?")).toHaveValue("");
  await admin.getByLabel("What is wrong?").fill("Something private happened");
  const kept = () => admin.evaluate(() => Object.keys(localStorage).filter((key) => key.startsWith("habitato:report:")).length);
  await expect.poll(kept).toBe(1);
  await admin.getByText("Conduct", { exact: true }).click();
  await expect(admin.getByRole("heading", { name: "The Safe Desk is not open yet" })).toBeVisible();
  await expect(admin.getByRole("button", { name: "Report issue" })).toHaveCount(0);
  await expect.poll(kept).toBe(0);
  await look(admin, "report-conduct");
  expect(admin.broken).toEqual([]);
});
