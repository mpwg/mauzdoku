// SPDX-License-Identifier: AGPL-3.0-or-later

declare const __BUILD_ID__: string;

const reloadKey = "mauzdoku:reload";

export function startOffline(ready: (value: boolean) => void, prepare: () => Promise<boolean>) {
  ready(false);
  if (!("serviceWorker" in navigator)) return;
  const scope = new URL("./", location.href).href;
  const workers = navigator.serviceWorker;
  let registration: ServiceWorkerRegistration | undefined;
  let retry: number | undefined;
  let checking = false;
  let switching = false;
  let saving: Promise<boolean> | undefined;

  function safe() {
    saving ??= Promise.resolve()
      .then(prepare)
      .catch(() => false)
      .finally(() => {
        saving = undefined;
      });
    return saving;
  }

  async function reload(version: string) {
    if (switching) return;
    switching = true;
    if (!(await safe())) {
      switching = false;
      window.setTimeout(sync, 1200);
      return;
    }
    try {
      if (sessionStorage.getItem(reloadKey) === version) return;
      sessionStorage.setItem(reloadKey, version);
    } catch {
      // The in-memory guard still prevents duplicate reloads in this document.
    }
    location.reload();
  }

  workers.addEventListener("message", (event) => {
    const source = event.source as ServiceWorker;
    if (source?.scriptURL !== scope + "sw.js") return;
    const message = event.data;
    if (message === "mauzdoku:prepare") {
      void safe().then((value) => event.ports[0]?.postMessage(value));
    } else if (message === "mauzdoku:version") {
      event.ports[0]?.postMessage(__BUILD_ID__);
    } else if (message?.type === "mauzdoku:current" && source === registration?.active) {
      if (message.version !== __BUILD_ID__) {
        if (message.complete) void reload(message.version);
        return;
      }
      ready(message.complete);
      try {
        sessionStorage.removeItem(reloadKey);
      } catch {
        // Session storage is optional.
      }
    }
  });

  function sync() {
    window.clearTimeout(retry);
    registration?.active?.postMessage("mauzdoku:status");
    if (registration?.waiting) {
      registration.waiting.postMessage("mauzdoku:switch");
      retry = window.setTimeout(sync, 1200);
    }
  }

  function watch() {
    registration?.installing?.addEventListener("statechange", sync);
    sync();
  }

  async function check() {
    if (checking) return;
    checking = true;
    try {
      const current = await workers.getRegistration(scope);
      const existing = current?.scope === scope ? current : undefined;
      const next =
        existing ?? (await workers.register("./sw.js", { scope, updateViaCache: "none" }));
      if (registration !== next) {
        registration = next;
        next.addEventListener("updatefound", watch);
      }
      watch();
      if (existing?.active && !existing.installing && !existing.waiting) await existing.update();
    } catch {
      // An offline update check leaves the verified local version available.
    } finally {
      checking = false;
    }
  }

  workers.addEventListener("controllerchange", sync);
  window.addEventListener("online", check);
  window.addEventListener("pageshow", (event) => {
    if (event.persisted) void check();
  });
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden) void check();
  });
  window.setInterval(
    () => {
      if (!document.hidden) void check();
    },
    30 * 60 * 1000,
  );
  void check();
}
