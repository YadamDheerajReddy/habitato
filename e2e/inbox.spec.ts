import { expect, test, type Page } from "@playwright/test";
import { addTenant, addWorker, letters, look, newPerson, setUp } from "./helpers";

const secret = process.env.WORKER_SECRET ?? "";

test("the worker answers nobody without its secret", async ({ request }) => {
  for (const authorization of [undefined, "", "Bearer ", "Bearer wrong", secret]) {
    const response = await request.post("/api/worker", { headers: authorization === undefined ? {} : { authorization } });
    expect(response.status()).toBe(401);
    expect(await response.json()).toEqual({ code: "FORBIDDEN" });
  }
  expect((await request.get("/api/worker")).status()).toBe(405);
});

test("a push is shown by the service worker, and a tap opens the right page", async ({ page, context }) => {
  await page.goto("/login");
  const cdp = await context.newCDPSession(page);
  const registered = new Promise<string>((found) => cdp.on("ServiceWorker.workerRegistrationUpdated", ({ registrations }) => { if (registrations[0]) found(registrations[0].registrationId); }));
  await cdp.send("ServiceWorker.enable");
  const started = context.waitForEvent("serviceworker");
  await page.evaluate(async () => { await navigator.serviceWorker.register("/sw.js"); await navigator.serviceWorker.ready; });
  const worker = await started;
  // The browser on GitHub has no notification area, so what would be shown and opened is written down instead.
  await worker.evaluate(() => {
    const scope = self as unknown as { shown: unknown[]; opened: string[]; registration: object; clients: object };
    scope.shown = [];
    scope.opened = [];
    Object.defineProperty(Object.getPrototypeOf(scope.registration), "showNotification", { value: async (title: string, options: object) => { scope.shown.push({ title, ...options }); } });
    Object.defineProperty(Object.getPrototypeOf(scope.clients), "matchAll", { value: async () => [] });
    Object.defineProperty(Object.getPrototypeOf(scope.clients), "openWindow", { value: async (url: string) => { scope.opened.push(url); } });
  });
  const push = async (data: string) => cdp.send("ServiceWorker.deliverPushMessage", { origin: test.info().project.use.baseURL!, registrationId: await registered, data });
  const shown = () => worker.evaluate(() => (self as unknown as { shown: { title: string; body?: string; tag?: string; data: { url?: string } }[] }).shown);

  await push(JSON.stringify({ id: "a", body: "SKY-0041: assigned", url: "/i/1" }));
  await expect.poll(shown).toEqual([expect.objectContaining({ title: "Habitato", body: "SKY-0041: assigned", tag: "a", data: { url: "/i/1" } })]);
  await push("not something we sent");
  await expect.poll(async () => (await shown()).length).toBe(2);
  expect((await shown())[1].title).toBe("Habitato");

  const opened = await worker.evaluate(async () => {
    for (const url of ["/i/1", "https://elsewhere.example/x", undefined]) {
      const work: Promise<unknown>[] = [];
      self.dispatchEvent(Object.assign(new Event("notificationclick"), { notification: { close() {}, data: { url } }, waitUntil: (item: Promise<unknown>) => work.push(item) }));
      await Promise.all(work);
    }
    return (self as unknown as { opened: string[] }).opened.map((url) => url.replace(self.location.origin, ""));
  });
  expect(opened.slice(0, 2)).toEqual(["/i/1", "/start"]);
});

test("the app can be added to a Home Screen", async ({ request }) => {
  const manifest = await (await request.get("/manifest.webmanifest")).json();
  expect(manifest).toMatchObject({ name: "Habitato", display: "standalone", start_url: "/start" });
  for (const { src } of manifest.icons) expect((await request.get(src)).headers()["content-type"]).toBe("image/png");
  expect((await request.get("/sw.js")).headers()["content-type"]).toContain("javascript");
});

const bell = (page: Page) => page.getByRole("link", { name: /^Inbox|unread Inbox/ }).filter({ visible: true });

test.describe("with a database", () => {
  test.skip(!process.env.E2E_DATABASE, "Set E2E_DATABASE=1 when a database is running");
  test.describe.configure({ timeout: 240_000 });

  test("news reaches the inbox by itself, pushes are asked for once, and nothing depends on them", async ({ browser, request }) => {
    const admin = await newPerson(browser, "Asha Admin");
    const slug = await setUp(admin, "Gated community", `Inbox ${letters(5)}`, [["Cedar", 2, 2]]);
    const meera = await addWorker(browser, admin, slug, "Meera Manager", "Manager");
    const ana = await addTenant(browser, admin, slug, "Ana Tenant", "101");

    // This test's browser has no push service behind it, so its answer is made up. Ours is real.
    await ana.context().addInitScript(() => {
      const make = () => {
        let live = true;
        return { endpoint: "https://web.push.apple.com/e2e-" + crypto.randomUUID(), options: {}, unsubscribe: async () => { live = false; return true; }, get live() { return live; },
          toJSON() { return { endpoint: this.endpoint, keys: { p256dh: "A".repeat(87), auth: "B".repeat(22) } }; } };
      };
      let phone: ReturnType<typeof make> | null = null;
      let allowed: NotificationPermission = "default";
      Object.defineProperty(Notification, "permission", { get: () => allowed });
      Notification.requestPermission = async () => (allowed = "granted");
      PushManager.prototype.subscribe = async () => (phone = make()) as unknown as PushSubscription;
      PushManager.prototype.getSubscription = async () => (phone?.live ? (phone as unknown as PushSubscription) : null);
    });

    await meera.goto(`/c/${slug}/inbox`);
    await expect(meera.getByRole("heading", { name: "Inbox", level: 1 })).toBeVisible();

    await ana.goto(`/c/${slug}/report`);
    await expect(ana.getByText("Want to know when this is fixed?")).toHaveCount(0);
    await ana.getByLabel("What is wrong?").fill("The lamp by the stairs is broken and flickers");
    await ana.getByLabel("Where is it?").selectOption("Cedar");
    await ana.getByRole("button", { name: "Report issue" }).click();
    await expect(ana.getByRole("heading", { name: "Want to know when this is fixed?" })).toBeVisible();
    await look(ana, "push-ask");
    await ana.getByRole("button", { name: "Yes, tell me" }).click();
    await expect(ana.getByText("Done. We will tell you here on this phone.")).toBeVisible();

    // Nobody loads Meera's page again.
    const news = meera.getByRole("main").getByRole("link", { name: /New: [A-Z]{4}-0001/ });
    await expect(news).toBeVisible();
    await expect(bell(meera)).toHaveAccessibleName(/\d+ unread/);
    await look(meera, "inbox");
    await news.click();
    await expect(meera.getByRole("heading", { name: "The lamp by the stairs is broken and flickers" })).toBeVisible();
    await meera.goto(`/c/${slug}/inbox`);
    await expect(meera.getByRole("main").getByRole("link", { name: /-0001/ }).first()).toBeVisible();
    await expect(news).toHaveCount(0);

    // Opening an issue any other way reads its news too.
    await ana.getByRole("link", { name: "See the issue" }).click();
    await expect(ana.getByText("Nobody has this yet")).toBeVisible();
    await meera.getByRole("link", { name: "Board" }).filter({ visible: true }).click();
    await meera.getByRole("button", { name: /^Actions for / }).first().click();
    await meera.getByRole("menuitem", { name: "Assign", exact: true }).click();
    await meera.getByRole("dialog").getByRole("button", { name: /Meera Manager/ }).click();
    await expect(ana.getByText("Meera Manager has this")).toBeVisible();
    await ana.goto(`/c/${slug}/inbox`);
    await expect(ana.getByRole("main").getByRole("link", { name: /-0001: / }).first()).toBeVisible();
    await expect(ana.getByRole("main").getByRole("link", { name: /New: [A-Z]{4}-0001/ })).toHaveCount(0);

    // Me shows it is on, and turns it off. The inbox stays.
    await admin.goto(`/c/${slug}/inbox`);
    await expect(admin.getByRole("button", { name: "Mark all as read" }).or(admin.getByText("Nothing here yet."))).toBeVisible();
    await ana.goto("/me");
    await expect(ana.getByRole("heading", { name: "Notifications" })).toBeVisible();
    await expect(ana.getByRole("button", { name: "Turn on for this device" })).toBeVisible();
    await ana.getByRole("button", { name: "Turn on for this device" }).click();
    await expect(ana.getByText("This device gets a notification when something changes.")).toBeVisible();
    await look(ana, "me-push");
    await ana.getByRole("button", { name: "Turn off for this device" }).click();
    await expect(ana.getByText("This device gets no notifications.")).toBeVisible();

    // With its secret, the worker empties the queue.
    const response = await request.post("/api/worker", { headers: { authorization: `Bearer ${secret}` } });
    expect(response.status()).toBe(200);
    expect(await response.json()).toEqual({ sent: expect.any(Number), failed: expect.any(Number) });
    expect([...admin.broken, ...meera.broken, ...ana.broken]).toEqual([]);
  });
});
