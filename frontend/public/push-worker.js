self.addEventListener("push", event => {
  event.waitUntil(self.registration.showNotification("DeepStep", {
    body: "Есть новые уведомления. Нажми, чтобы посмотреть.",
    icon: "/app-192.png", tag: "deepstep-updates"
  }));
});

self.addEventListener("notificationclick", event => {
  event.notification.close();
  event.waitUntil((async () => {
    const url = new URL("/notifications", self.location.origin).href;
    const tabs = await self.clients.matchAll({type:"window"});
    const tab = tabs.find(client => client.url === url);
    if (tab) return tab.focus();
    return self.clients.openWindow(url);
  })());
});
