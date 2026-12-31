// SPDX-License-Identifier: AGPL-3.0-or-later
const root = "/mauzdoku/";
const server = Bun.serve({
  hostname: "127.0.0.1",
  port: Number(process.env.PORT ?? 4173),
  async fetch(request) {
    const { pathname, search } = new URL(request.url);
    if (pathname === "/" || pathname === root.slice(0, -1)) {
      return new Response(null, { status: 302, headers: { location: root + search } });
    }
    if (/^\/mauzdoku\/[a-zA-Z0-9._/-]*$/.test(pathname) && !pathname.includes("..")) {
      const file = Bun.file("dist" + pathname + (pathname === root ? "index.html" : ""));
      if (await file.exists()) {
        const headers = new Headers({
          "cache-control": "no-cache, no-transform",
          "x-content-type-options": "nosniff",
        });
        if (pathname.endsWith(".webmanifest"))
          headers.set("content-type", "application/manifest+json");
        return new Response(file, { headers });
      }
    }
    return new Response("Not found", { status: 404 });
  },
});
console.log("MauzDoku " + new URL(root, server.url));
