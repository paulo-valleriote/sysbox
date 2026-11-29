# Sysbox is a static, fully offline single-page app

No backend, no accounts, no telemetry, no network or AI calls at runtime, and no CDN or web-font dependencies; persistence is IndexedDB plus JSON export/import. New Scenarios are authored outside the app by any LLM using a generated prompt and imported as validated JSON. This makes the project runnable anywhere (including via a plain static server) and rules out features that need a server, such as shared Designs or leaderboards.
