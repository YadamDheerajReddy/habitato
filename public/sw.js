// Shows pushes, and opens the right page when one is tapped. Saving pages for offline use comes in Phase 11.
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => event.waitUntil(self.clients.claim()));

self.addEventListener("push", (event) => {
  let message = {};
  try {
    message = event.data.json();
  } catch {
    // Browsers insist that every push shows something, even an empty one.
  }
  event.waitUntil(
    self.registration.showNotification("Habitato", {
      body: message.body,
      // A second copy of the same news replaces the first, quietly.
      tag: message.id,
      icon: "/icon-192.png",
      badge: "/badge-96.png",
      data: { url: message.url },
    }),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const home = self.location.origin;
  let target = new URL("/start", home);
  try {
    const asked = new URL(event.notification.data.url, home);
    if (asked.origin === home) target = asked;
  } catch {
    // Keep the start page.
  }
  event.waitUntil(
    (async () => {
      const [open] = await self.clients.matchAll({ type: "window" });
      if (open) {
        try {
          await open.focus();
          await open.navigate(target.href);
          return;
        } catch {
          // This window cannot be moved. Open another.
        }
      }
      await self.clients.openWindow(target.href);
    })(),
  );
});
