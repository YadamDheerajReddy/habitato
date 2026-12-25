import { expect, test, type Page } from "@playwright/test";
import { addTenant, addWorker, letters, look, newPerson, phonePhoto, setUp } from "./helpers";

test.skip(!process.env.E2E_DATABASE, "Set E2E_DATABASE=1 when a database is running");
test.describe.configure({ timeout: 240_000 });

/** Remembers that this page was never loaded again. A reload would lose the mark. */
const mark = (page: Page) => page.evaluate(() => { (window as { stayed?: boolean }).stayed = true; });
const stayed = (page: Page) => page.evaluate(() => (window as { stayed?: boolean }).stayed === true);

/** Phones show one column at a time. */
async function column(page: Page, name: "New" | "Assigned" | "In progress" | "Resolved") {
  // Everything behind a dialog is hidden until it has closed.
  await expect(page.getByRole("dialog")).toHaveCount(0);
  const button = page.getByRole("group", { name: "Board" }).getByRole("button", { name: new RegExp(`^${name}`) });
  if (await button.isVisible()) await button.click();
  return page.getByRole("region", { name: new RegExp(`^${name} \\d`) });
}
const act = async (page: Page, code: string, action: string) => {
  await page.getByRole("button", { name: `Actions for ${code}` }).click();
  await page.getByRole("menuitem", { name: action, exact: true }).click();
};
async function report(page: Page, slug: string, text: string, { photo = false, category }: { photo?: boolean; category?: string } = {}) {
  await page.goto(`/c/${slug}/report`);
  await page.getByLabel("What is wrong?").fill(text);
  await page.getByLabel("Where is it?").selectOption("Cedar");
  if (category) await page.getByText(category, { exact: true }).click();
  if (photo) {
    await page.locator("input[type=file]").setInputFiles(await phonePhoto(page));
    await expect(page.getByRole("img", { name: "Photo 1" })).toBeVisible();
  }
  await page.getByRole("button", { name: "Report issue" }).click();
  const title = page.getByRole("heading", { name: /^Reported as / });
  await expect(title).toBeVisible();
  if (photo) await expect(page.getByText("Your photo is added.")).toBeVisible();
  return (await title.textContent())!.match(/[A-Z]{4}-\d{4}/)![0];
}

test("from report to closed on three screens side by side, and nobody refreshes", async ({ browser }) => {
  const admin = await newPerson(browser, "Asha Admin");
  const slug = await setUp(admin, "Gated community", `Work ${letters(5)}`, [["Cedar", 2, 2]]);
  const meera = await addWorker(browser, admin, slug, "Meera Manager", "Manager");
  const ravi = await addWorker(browser, admin, slug, "Ravi Plumber", "Staff", ["Plumbing"]);
  const ana = await addTenant(browser, admin, slug, "Ana Tenant", "101");

  // Everything Ana's browser receives, live messages included.
  const received: Promise<string>[] = [];
  ana.on("response", (response) => received.push(response.text().catch(() => "")));
  ana.on("websocket", (socket) => socket.on("framereceived", ({ payload }) => received.push(Promise.resolve(String(payload)))));

  await expect(ravi).toHaveURL(new RegExp(`/c/${slug}/jobs\\b`));
  await expect(ravi.getByRole("heading", { name: "How a job works" })).toBeVisible();
  await expect(ravi.getByText("You have no jobs now.")).toBeVisible();
  await look(ravi, "jobs-first");
  await ravi.getByRole("button", { name: "Got it" }).click();
  await mark(ravi);
  await expect(meera).toHaveURL(new RegExp(`/c/${slug}/board\\b`));
  await expect(meera.getByText(/^No open issues in Work/)).toBeVisible();
  await look(meera, "board-empty");
  await mark(meera);

  const code = await report(ana, slug, "Water is dripping from the ceiling. It started this morning.", { photo: true });
  await ana.getByRole("link", { name: "See the issue" }).click();
  await expect(ana.getByText("Nobody has this yet")).toBeVisible();
  await expect(ana.getByRole("button", { name: "Withdraw" })).toBeVisible();
  await expect(ana.getByRole("button", { name: "Assign" })).toHaveCount(0);
  await mark(ana);

  // The board fills by itself. The person who handles plumbing is suggested.
  await expect((await column(meera, "New")).getByText("Water is dripping from the ceiling")).toBeVisible();
  await look(meera, "board");
  await act(meera, code, "Assign");
  const who = meera.getByRole("dialog");
  await expect(who.getByRole("region", { name: "Handles Plumbing" }).getByRole("button", { name: /Ravi Plumber.*No open jobs/ })).toBeVisible();
  await look(meera, "assign");
  await who.getByRole("button", { name: /Ravi Plumber/ }).click();
  await expect((await column(meera, "Assigned")).getByText("Ravi Plumber")).toBeVisible();
  await expect(ana.getByText("Ravi Plumber has this")).toBeVisible();
  await expect(ana.getByRole("button", { name: "Withdraw" })).toHaveCount(0);

  await expect(ravi.getByRole("heading", { name: "Water is dripping from the ceiling" })).toBeVisible();
  await look(ravi, "jobs");
  await ravi.getByRole("button", { name: "Start", exact: true }).click();
  await expect(ana.getByRole("main").getByText("In progress", { exact: true }).first()).toBeVisible();
  await expect((await column(meera, "In progress")).getByText("Water is dripping from the ceiling")).toBeVisible();

  // One tap is enough of a reason, and the reporter reads it.
  await ravi.getByRole("button", { name: "Put on hold" }).click();
  await ravi.getByRole("dialog").getByRole("button", { name: "Put on hold" }).click();
  await expect(ravi.getByText("Add a reason. Everyone who can see this issue will see it.")).toBeVisible();
  await ravi.getByRole("button", { name: "Waiting for a part" }).click();
  await look(ravi, "hold");
  await ravi.getByRole("dialog").getByRole("button", { name: "Put on hold" }).click();
  await expect(ana.getByRole("blockquote").filter({ hasText: "Waiting for a part" })).toBeVisible();
  await ravi.getByRole("button", { name: "Start again" }).click();

  // An internal note, and a comment everyone may read.
  await ravi.getByRole("link", { name: "See everything" }).click();
  await ravi.getByRole("checkbox", { name: "Internal note" }).check();
  await ravi.getByLabel("Write an internal note").fill("The flat above has been told twice");
  await ravi.getByRole("button", { name: "Send", exact: true }).click();
  await expect(ravi.getByRole("listitem").filter({ hasText: "The flat above has been told twice" })).toContainText("Internal note");
  await ravi.getByRole("checkbox", { name: "Internal note" }).uncheck();
  await ravi.getByLabel("Add a comment").fill("I will be back at five with the part");
  await ravi.getByRole("button", { name: "Send", exact: true }).click();
  await expect(ana.getByText("I will be back at five with the part")).toBeVisible();
  await expect(ana.getByRole("checkbox", { name: "Internal note" })).toHaveCount(0);
  await look(ravi, "issue-staff");

  // Fixed, with a photo of the result.
  await ravi.getByRole("button", { name: "Mark fixed" }).click();
  await ravi.getByRole("button", { name: "Repaired" }).click();
  await ravi.getByRole("dialog").getByRole("button", { name: "Mark fixed" }).click();
  await expect(ravi.getByText("Add a photo, or say why there is none.")).toBeVisible();
  await ravi.getByRole("dialog").locator("input[type=file]").setInputFiles(await phonePhoto(ravi));
  await expect(ravi.getByRole("dialog").getByRole("img", { name: "Photo 1" })).toBeVisible();
  await look(ravi, "resolve");
  await ravi.getByRole("dialog").getByRole("button", { name: "Mark fixed" }).click();
  await expect(ravi.getByRole("dialog")).toHaveCount(0);

  await expect(ana.getByRole("heading", { name: "Ravi Plumber says this is fixed. Is it?" })).toBeVisible();
  const slider = ana.getByRole("slider", { name: "Slide between before and after" });
  await expect(slider).toHaveValue("50");
  await slider.press("ArrowRight");
  await expect(slider).toHaveValue("51");
  await ana.getByRole("button", { name: "Show after" }).click();
  await expect(slider).toHaveValue("0");
  await look(ana, "is-it-fixed");

  await ana.getByRole("button", { name: "Not yet" }).click();
  await ana.getByRole("dialog").getByLabel("Reason").fill("It drips again when it rains");
  await ana.getByRole("dialog").getByRole("button", { name: "Reopen issue" }).click();
  await expect(ravi.getByRole("blockquote").filter({ hasText: "It drips again when it rains" })).toBeVisible();
  await expect((await column(meera, "New")).getByText("Reopened")).toBeVisible();
  await ravi.getByRole("button", { name: "Start", exact: true }).click();
  await ravi.getByRole("button", { name: "Mark fixed" }).click();
  // The photo from the first time does not count.
  await ravi.getByRole("dialog").getByLabel("Note").fill("Sealed the pipe above");
  await ravi.getByRole("dialog").getByRole("button", { name: "Mark fixed" }).click();
  await expect(ravi.getByText("Add a photo, or say why there is none.")).toBeVisible();
  await ravi.getByLabel("No photo? Say why").fill("The pipe is behind the wall");
  await ravi.getByRole("dialog").getByRole("button", { name: "Mark fixed" }).click();
  await expect(ana.getByRole("blockquote").filter({ hasText: "No photo: The pipe is behind the wall" })).toBeVisible();

  await ana.getByRole("button", { name: "Yes, fixed" }).click();
  await expect(ana.getByRole("group", { name: "How well was it fixed?" })).toBeVisible();
  await ana.getByRole("radio", { name: "4 stars" }).check({ force: true });
  await ana.getByLabel(/Anything to add/).fill("Quick and tidy");
  await look(ana, "rate");
  await ana.getByRole("button", { name: "Send rating" }).click();
  await expect(ana.getByText("Rated 4 of 5")).toBeVisible();
  await expect(ravi.getByText("Quick and tidy")).toBeVisible();
  await expect(meera.getByText(/^No open issues in Work/)).toBeVisible();
  await look(ana, "issue-closed");

  for (const page of [ana, ravi, meera]) expect(await stayed(page)).toBe(true);
  const everything = (await Promise.all(received)).join("\n");
  expect(everything).toContain("I will be back at five with the part");
  expect(everything).not.toContain("The flat above has been told twice");
  expect([...admin.broken, ...meera.broken, ...ravi.broken, ...ana.broken]).toEqual([]);
});

test("two managers at once, reasons that cannot be skipped, an appeal, and a handover", async ({ browser }) => {
  const admin = await newPerson(browser, "Asha Admin");
  const slug = await setUp(admin, "Gated community", `Board ${letters(5)}`, [["Cedar", 2, 2]]);
  const meera = await addWorker(browser, admin, slug, "Meera Manager", "Manager");
  await addWorker(browser, admin, slug, "Ravi Plumber", "Staff", ["Plumbing"]);
  const ana = await addTenant(browser, admin, slug, "Ana Tenant", "101");
  const tap = await report(ana, slug, "Garden tap leaks all day");
  const paint = await report(ana, slug, "Paint the hall pink please", { category: "Other" });
  const pipe = await report(ana, slug, "Water pipe is loud at night");

  // Meera's screen has lost its live connection, so it still shows the old version.
  await meera.routeWebSocket(/\/realtime\//, () => {});
  await meera.goto(`/c/${slug}/board`);
  await expect(meera.getByRole("button", { name: `Actions for ${tap}` })).toBeEnabled();
  await admin.goto(`/c/${slug}/board`);
  await act(admin, tap, "Assign");
  await admin.getByRole("dialog").getByRole("button", { name: /Ravi Plumber/ }).click();
  await expect((await column(admin, "Assigned")).getByText("Garden tap leaks all day")).toBeVisible();
  await act(meera, tap, "Assign");
  await meera.getByRole("dialog").getByRole("button", { name: /Meera Manager/ }).click();
  await expect(meera.getByText("Asha Admin changed this first: Assigned to Ravi Plumber. Here is the latest version.")).toBeVisible();
  await expect((await column(meera, "Assigned")).getByText("Ravi Plumber")).toBeVisible();

  // Dragging opens the same steps as the menu.
  if (test.info().project.name === "laptop") {
    const card = (title: string) => admin.getByRole("listitem").filter({ hasText: title });
    const to = (name: string) => admin.getByRole("region", { name: new RegExp(`^${name} \\d`) });
    await card("Water pipe").dragTo(to("In progress"));
    await expect(admin.getByText("Choose who fixes it first.")).toBeVisible();
    await card("Water pipe").dragTo(to("Assigned"));
    await admin.getByRole("dialog").getByRole("button", { name: /Ravi Plumber/ }).click();
    await expect(to("Assigned").getByText("Water pipe is loud at night")).toBeVisible();
    // It can move again once the server has answered.
    await expect(card("Water pipe").getByRole("button")).toBeEnabled();
    await card("Water pipe").dragTo(to("In progress"));
    await expect(to("In progress").getByText("Water pipe is loud at night")).toBeVisible();
    await expect(card("Water pipe").getByRole("button")).toBeEnabled();
    await card("Water pipe").dragTo(to("Resolved"));
    await expect(admin.getByRole("dialog", { name: "What was done?" })).toBeVisible();
    await admin.getByRole("dialog").getByRole("button", { name: "Mark fixed" }).click();
    await expect(admin.getByText("Add a reason. Everyone who can see this issue will see it.")).toBeVisible();
    await admin.keyboard.press("Escape");
    await expect(to("In progress").getByText("Water pipe is loud at night")).toBeVisible();
  } else {
    await column(admin, "New");
    await act(admin, pipe, "Assign");
    await admin.getByRole("dialog").getByRole("button", { name: /Ravi Plumber/ }).click();
    await expect((await column(admin, "Assigned")).getByText("Water pipe is loud at night")).toBeVisible();
  }

  // The new deadline is shown before it is chosen.
  await column(admin, "New");
  await act(admin, paint, "Change priority");
  await admin.getByRole("dialog").getByText("Critical", { exact: true }).click();
  await expect(admin.getByRole("dialog").getByRole("radio", { name: "Critical" })).toBeChecked();
  await expect(admin.getByText(/^New deadline: .* The time is counted from when it was reported\.$/)).toBeVisible();
  await look(admin, "priority");
  await admin.getByRole("dialog").getByLabel("Reason").fill("The mayor visits tomorrow");
  await admin.getByRole("dialog").getByRole("button", { name: "Change priority" }).click();
  await expect(admin.getByRole("dialog")).toHaveCount(0);

  // Declined with a reason. The reporter appeals, once.
  await act(admin, paint, "Decline");
  await admin.getByRole("dialog").getByLabel("Reason").fill("The hall was painted last month");
  await admin.getByRole("dialog").getByRole("button", { name: "Decline issue" }).click();
  await expect(admin.getByRole("button", { name: `Actions for ${paint}` })).toHaveCount(0);
  await ana.goto(`/c/${slug}/issues/2`);
  await expect(ana.getByRole("blockquote")).toHaveText("The hall was painted last month");
  await ana.getByRole("button", { name: "Appeal" }).click();
  await ana.getByRole("dialog").getByLabel("Reason").fill("Only one wall was painted");
  await ana.getByRole("dialog").getByRole("button", { name: "Appeal" }).click();
  await expect(ana.getByRole("main").getByText("Reopened", { exact: true }).first()).toBeVisible();
  await expect(ana.getByRole("button", { name: "Appeal" })).toHaveCount(0);

  // The command box finds an issue, then a person.
  await admin.keyboard.press("Control+k");
  await admin.getByPlaceholder("Type a name, a code or a page").fill("garden tap");
  await expect(admin.getByRole("option", { name: /Garden tap leaks/ })).toBeVisible();
  await look(admin, "command-box");
  await admin.getByRole("option", { name: /Garden tap leaks/ }).click();
  await expect(admin.getByRole("heading", { level: 1, name: "Garden tap leaks all day" })).toBeVisible();
  await admin.keyboard.press("Control+k");
  await admin.getByPlaceholder("Type a name, a code or a page").fill("ravi");
  await admin.getByRole("option", { name: "Ravi Plumber" }).click();

  // Ravi leaves with two open jobs. Someone must take them, and both move.
  const sheet = admin.getByRole("dialog");
  await sheet.getByRole("button", { name: "End role" }).click();
  await sheet.getByRole("button", { name: "End role" }).click();
  await expect(sheet.getByText("Choose one.")).toBeVisible();
  await look(admin, "handover");
  await sheet.getByRole("combobox").selectOption("Meera Manager (Manager)");
  await sheet.getByRole("button", { name: "End role" }).click();
  await expect(sheet).toHaveCount(0);
  await admin.goto(`/c/${slug}/board`);
  await expect(admin.getByText("Ravi Plumber")).toHaveCount(0);
  await expect(admin.locator("li[draggable]").filter({ hasText: "Meera Manager" })).toHaveCount(2);
  expect([...admin.broken, ...meera.broken, ...ana.broken]).toEqual([]);
});
