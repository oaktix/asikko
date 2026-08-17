/* Asikko service worker — hand-written for Next.js 16 reliability.
 *
 * Strategy:
 *   - Precache a minimal app shell (offline fallback page + key icons).
 *   - Navigations: NetworkFirst, fall back to `/offline` when offline.
 *   - /_next/static + images: StaleWhileRevalidate.
 *   - NEVER cache /api/*, Supabase auth, or anything carrying Authorization /
 *     Set-Cookie (auth tokens must never live in the cache).
 *   - Honor a SKIP_WAITING postMessage (driven by the update-manager).
 *   - Push + notificationclick handlers (used from Phase 3).
 *
 * Bump CACHE_VERSION on every deploy that changes the shell.
 */

const CACHE_VERSION = "v2";
const SHELL_CACHE = `asikko-shell-${CACHE_VERSION}`;
const RUNTIME_CACHE = `asikko-runtime-${CACHE_VERSION}`;
const IMAGE_CACHE = `asikko-images-${CACHE_VERSION}`;

// Cross-origin image hosts we StaleWhileRevalidate (event images + QR codes
// served from Supabase Storage public buckets). Match by hostname suffix.
const IMAGE_HOST_SUFFIXES = ["supabase.co", "supabase.in"];

// App shell precache list. Keep small + resilient — a single failed entry must
// not abort install, so we add them individually and ignore failures.
const SHELL_ASSETS = [
  "/",
  "/offline",
  "/icon-192.png",
  "/icon-512.png",
  "/favicon.svg",
  "/logo-header.svg",
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(SHELL_CACHE);
      await Promise.all(
        SHELL_ASSETS.map((url) =>
          cache.add(new Request(url, { cache: "reload" })).catch(() => {})
        )
      );
    })()
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      // Drop old versioned caches.
      const keys = await caches.keys();
      await Promise.all(
        keys
          .filter(
            (k) =>
              (k.startsWith("asikko-shell-") && k !== SHELL_CACHE) ||
              (k.startsWith("asikko-runtime-") && k !== RUNTIME_CACHE) ||
              (k.startsWith("asikko-images-") && k !== IMAGE_CACHE)
          )
          .map((k) => caches.delete(k))
      );
      await self.clients.claim();
    })()
  );
});

self.addEventListener("message", (event) => {
  if (event.data && event.data.type === "SKIP_WAITING") {
    self.skipWaiting();
  }
});

function isCacheableResponse(response) {
  if (!response) return false;
  // Opaque cross-origin responses (type "opaque") are cacheable for images —
  // we can't read their headers but they're safe public assets.
  if (response.type === "opaque") return true;
  if (!response.ok) return false;
  // Never cache responses that carry auth state.
  if (response.headers.get("set-cookie")) return false;
  return true;
}

/** True for cross-origin image hosts we explicitly opt into caching. */
function isCacheableImageHost(url) {
  return IMAGE_HOST_SUFFIXES.some(
    (suffix) => url.hostname === suffix || url.hostname.endsWith(`.${suffix}`)
  );
}

/** True for an image request we StaleWhileRevalidate (same-origin or opted-in host). */
function isImageRequest(url) {
  // Next/image optimizer endpoint (same-origin, no file extension).
  if (url.origin === self.location.origin && url.pathname === "/_next/image") {
    return true;
  }
  // Same-origin image files.
  if (
    url.origin === self.location.origin &&
    /\.(?:png|jpg|jpeg|gif|webp|svg|ico|avif)$/.test(url.pathname)
  ) {
    return true;
  }
  // Cross-origin Supabase storage public images (event images, qr_code_url).
  if (isCacheableImageHost(url)) {
    return /\.(?:png|jpg|jpeg|gif|webp|svg|avif)$/.test(url.pathname) ||
      url.pathname.includes("/storage/v1/object/public/");
  }
  return false;
}

function shouldBypass(url, request) {
  if (request.method !== "GET") return true;
  // Cross-origin: only handle opted-in image hosts (Supabase storage).
  if (url.origin !== self.location.origin) {
    return !isCacheableImageHost(url);
  }
  // Never touch API or auth routes (auth tokens must never live in the cache).
  if (url.pathname.startsWith("/api/")) return true;
  if (url.pathname.startsWith("/auth/")) return true;
  // Requests carrying an Authorization header are session-bound.
  if (request.headers.get("authorization")) return true;
  return false;
}

self.addEventListener("fetch", (event) => {
  const { request } = event;
  const url = new URL(request.url);

  if (shouldBypass(url, request)) return; // let the network handle it

  // Navigations → NetworkFirst with offline fallback.
  if (request.mode === "navigate") {
    event.respondWith(networkFirstNavigation(request));
    return;
  }

  // Images (event images, QR codes, /_next/image) → SWR in a dedicated cache.
  if (isImageRequest(url)) {
    event.respondWith(staleWhileRevalidate(request, IMAGE_CACHE));
    return;
  }

  // Next static assets + same-origin assets → StaleWhileRevalidate.
  const isStatic =
    url.pathname.startsWith("/_next/static/") ||
    /\.(?:js|css|woff2?)$/.test(url.pathname);

  if (isStatic) {
    event.respondWith(staleWhileRevalidate(request, RUNTIME_CACHE));
  }
});

async function networkFirstNavigation(request) {
  const cache = await caches.open(RUNTIME_CACHE);
  try {
    const response = await fetch(request);
    if (isCacheableResponse(response)) {
      cache.put(request, response.clone());
    }
    return response;
  } catch {
    // Offline: try the cached page, then the cached app shell root, then the
    // dedicated offline page.
    const cached = await cache.match(request);
    if (cached) return cached;
    const shell = await caches.open(SHELL_CACHE);
    return (
      (await shell.match("/offline")) ||
      (await shell.match("/")) ||
      new Response("You are offline.", {
        status: 503,
        headers: { "Content-Type": "text/plain" },
      })
    );
  }
}

async function staleWhileRevalidate(request, cacheName = RUNTIME_CACHE) {
  const cache = await caches.open(cacheName);
  const cached = await cache.match(request);
  const network = fetch(request)
    .then((response) => {
      if (isCacheableResponse(response)) {
        cache.put(request, response.clone());
      }
      return response;
    })
    .catch(() => undefined);
  return cached || (await network) || Response.error();
}

/* ---- Push (Phase 3) -------------------------------------------------- */

self.addEventListener("push", (event) => {
  if (!event.data) return; // nothing to show
  let payload = {};
  try {
    payload = event.data.json();
  } catch {
    payload = { title: "Asikko", body: event.data.text() };
  }
  const title = payload.title || "Asikko";
  const options = {
    body: payload.body || "",
    icon: payload.icon || "/icon-192.png",
    badge: payload.badge || "/icon-192.png",
    data: payload.data || {},
    tag: payload.tag,
  };
  event.waitUntil(self.registration.showNotification(title, options));
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const targetUrl =
    (event.notification.data && event.notification.data.url) || "/";
  event.waitUntil(
    (async () => {
      const allClients = await self.clients.matchAll({
        type: "window",
        includeUncontrolled: true,
      });
      for (const client of allClients) {
        const clientUrl = new URL(client.url);
        if (clientUrl.pathname === targetUrl && "focus" in client) {
          return client.focus();
        }
      }
      if (self.clients.openWindow) {
        return self.clients.openWindow(targetUrl);
      }
    })()
  );
});
