# Stockroom of Signals

A local-first inventory tracker for cataloging items, monitoring stock thresholds, recording movements, archiving records, and exporting CSV data.

The included dataset is fictional. The application runs entirely in the browser, stores changes in local storage, and has no backend, login, or shared synchronization.

## Features

- Search, filter, and sort inventory records
- Track healthy, low, and out-of-stock items
- Record inbound, outbound, and absolute stock adjustments
- Archive and restore items without losing movement history
- Export the current inventory view as CSV
- Reset or clear only the application's own local data
- Keyboard-accessible dialogs and controls

## Local development

```sh
npm install
npm run dev -- --host 127.0.0.1 --port 4310
npm test
npm run lint
npm run build
```

## Live version

https://esthon.com/stockroom-of-signals/

## Static publication

Vite uses a relative base, so the production output can be hosted safely below `/stockroom-of-signals/`.
