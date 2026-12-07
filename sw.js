const CACHE_PREFIX = "jiwol-bus-";
const BUILD_ID = "local";
const CACHE_NAME = `${CACHE_PREFIX}v3-${BUILD_ID}`;
const ASSETS = ["./index.html", "./style.css", "./app.js", "./schedule.js", "./favicon.svg", "./data/schedule.json"];
const assetUrls = new Set([...ASSETS, "./data/holidays.json"].map((path) => new URL(path, self.location.href).href));

self.addEventListener("install", (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_NAME);
    await cache.addAll(ASSETS.map((path) => new Request(new URL(path, self.location.href), { cache: "reload" })));
    // 공휴일 자료를 못 읽어도 평일 시간표를 오프라인에서 사용할 수 있습니다.
    await cache.add("./data/holidays.json").catch(() => {});
    await self.skipWaiting();
  })());
});

self.addEventListener("activate", (event) => {
  event.waitUntil((async () => {
    const names = await caches.keys();
    await Promise.all(names.filter((name) => name.startsWith(CACHE_PREFIX) && name !== CACHE_NAME).map((name) => caches.delete(name)));
    await self.clients.claim();
  })());
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET") return;
  const navigation = request.mode === "navigate" &&
    [self.registration.scope, new URL("./index.html", self.location.href).href].includes(request.url.split(/[?#]/)[0]);
  if (!navigation && !assetUrls.has(request.url)) return;
  event.respondWith((async () => {
    const cacheKey = navigation ? new URL("./index.html", self.location.href).href : request;
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 5_000);
    try {
      const response = await fetch(request, { signal: controller.signal });
      if (response.ok) {
        // 저장 실패가 정상적인 온라인 응답을 막지 않도록 합니다.
        const copy = response.clone();
        event.waitUntil(caches.open(CACHE_NAME).then((cache) => cache.put(cacheKey, copy)).catch(() => {}));
        return response;
      }
      return await savedResponse(cacheKey) || response;
    } catch (error) {
      const saved = await savedResponse(cacheKey);
      if (saved) return saved;
      throw error;
    } finally {
      clearTimeout(timeout);
    }
  })());
});

async function savedResponse(key) {
  try {
    const cache = await caches.open(CACHE_NAME);
    return await cache.match(key);
  } catch {
    return undefined;
  }
}
