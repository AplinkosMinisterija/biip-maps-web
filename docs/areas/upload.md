# upload — area note

The "Įkelti failą arba pridėti koordinates" window: a user draws a geometry by uploading a GeoJSON/Shapefile or pasting coordinates instead of drawing it on the map.

## Files that matter

- `src/components/CoordsUpload.vue` — the window, file/coordinate parsing, fullscreen handling; exposes `open()`
- `src/components/ui/modal/Index.vue` — `UiModal`; emits `close` from every close path (button, backdrop, `close()`)
- `src/routes/edit.vue`, `src/routes/alis/index.vue`, `src/routes/medziokle/edit.vue` — the three maps with an upload button (`uploadRef?.open?.()`)

## Invariants

- The map is almost always an iframe in another app's form (`/edit` is shared by rusys-web, admin-web, uetk-web, zuvinimas-web, zvejyba-web; see `layers.md`). A `position: fixed` modal can never be larger than the iframe, so `CoordsUpload.vue › open` puts the iframe document into fullscreen when embedded.
- Fullscreen is requested only when `window.self !== window.top` and `document.fullscreenEnabled`; otherwise the modal opens in place as before. `requestFullscreen` must run synchronously inside the click, so `open()` must stay a direct click handler call.
- `CoordsUpload.vue › upload` leaves fullscreen and calls `map.updateSize()` **before** `zoomToFeatureCollection`, or the fit uses the fullscreen size and the geometry ends up outside the small map.

## Contract

- Every embedding iframe needs `allowfullscreen` (all current ones have it). Without it `document.fullscreenEnabled` is false and the window stays inside the frame.

## Traps

- Chrome (checked on 136) leaves fullscreen as soon as the native file picker opens, and Esc leaves it before any key handler runs. So a fullscreen exit the browser starts must **not** close the window. The chosen file arrives after the exit, and closing the window unmounts the input and loses the file. The window falls back to the frame instead. Playwright never shows this, because it intercepts the file chooser.
- The window can close before `requestFullscreen` settles, e.g. when a double click lands on the new backdrop. So `open()` leaves fullscreen if the request resolves after the window has closed.
- iPhone Safari has no element fullscreen, so there the window still scrolls inside the frame.
- Local `yarn dev` can die with `ENOSPC` (file watcher limit); `yarn build-only && yarn preview` works.
- To verify by hand, serve a page from another port with `<iframe allowfullscreen src="http://localhost:<port>/edit?types[]=polygon" style="height:300px">` and click the upload button inside the frame.

_Updated 2026-12-01._
