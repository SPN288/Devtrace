# DevTrace

DevTrace is a frontend API debugging panel for Chrome DevTools. It captures XHR and Fetch requests made by the inspected page and provides a focused interface for reviewing endpoints, headers, payloads, responses, authentication tokens, and exported API definitions.

## Features

- Capture and inspect XHR and Fetch requests
- Filter requests by HTTP method
- Search URLs, headers, request/response bodies, and detected token names
- Switch between list and grouped views
- Review overview, request, response, header, and authentication details
- Mask sensitive headers and token values by default
- Detect bearer tokens, API keys, and JWT values
- Decode JWT claims and show issuer, subject, algorithm, issue time, role, and expiration
- Copy requests and responses, including generated cURL commands
- Pause and resume capture, with configurable in-memory limits
- Persist the latest captured requests in Chrome local storage
- Replay the selected request from the DevTools panel
- Export selected requests as a Postman collection
- Export a matching Postman environment
- Generate API documentation from selected requests

## Tech Stack

- React 19
- TypeScript
- Vite
- Chrome DevTools API
- Lucide React

## Prerequisites

- Node.js 20 or newer
- npm
- Google Chrome or a Chromium-based browser

## Getting Started

Install dependencies:

```powershell
npm install
```

Start the Vite development server:

```powershell
npm run dev
```

Create a production build:

```powershell
npm run build
```

Preview the production output:

```powershell
npm run preview
```

The build output is written to `dist/`.

## Loading as a Chrome Extension

DevTrace uses `chrome.devtools.panels.create()` and therefore must run inside an unpacked Chrome extension that provides a valid extension manifest.

After creating or updating the extension manifest and loading the project folder or `dist/` folder through **Chrome > Extensions > Load unpacked**:

1. Open Chrome DevTools.
2. Select the **DevTrace** panel.
3. Reload or interact with the inspected page.
4. XHR and Fetch requests will appear in the request list.

The development server is not intended to be opened as the primary DevTrace interface; the panel entry is defined in `devtools.html`.

## Using DevTrace

### Capturing Requests

Reload the inspected page or perform an action in the application. `onRequestFinished` captures only network entries with the `xhr` or `fetch` resource type.

### Filtering and Selecting

- Use the search field to match request metadata or content.
- Use the method menu to show GET, POST, PUT, PATCH, DELETE, OPTIONS, HEAD, or all requests.
- Toggle between list and grouped views.
- Select individual requests or use **Select All** for export or documentation actions.
- Use **Clear** to remove the captured requests currently in the panel.

### Inspecting Details

Choose a request to open its details. The available tabs are:

- **Overview:** method, URL, status, duration, resource type, and timestamp
- **Headers:** request and response headers
- **Request:** URL, content type, and formatted request body
- **Response:** formatted response body
- **Auth:** detected tokens and decoded JWT metadata

Sensitive header values and authentication values are masked until **Show sensitive** is enabled.

### Exporting

Select one or more requests and open **Export**. The export dialog supports:

- Grouping requests
- Replacing hosts with `{{baseUrl}}`
- Using `{{token}}` for bearer authentication
- Including authorization tokens, cookies, or API keys
- A Postman collection only
- A Postman collection plus environment

The downloaded collection is `devtrace-postman-collection.json`. When environment export is enabled, the project also downloads `devtrace-postman-environment.json`.

To generate API documentation, select requests and choose **Generate docs**. The downloaded file is `devtrace-api-documentation.md`.

### Capture Controls and Replay

- Use **Pause** or **Resume** to control capture.
- Choose a capture limit of 100, 500, or 1000 requests.
- Captured requests are restored from Chrome local storage when the panel opens.
- Select a request and choose **Replay** to resend it. Sensitive headers are omitted unless **Show sensitive** is enabled.

## Project Structure

```text
src/
  App.tsx                  Main DevTrace panel UI
  devtools.ts              Chrome DevTools panel registration
  networkCollector.ts      XHR and Fetch network capture
  types/                   Shared API and Postman types
  utils/                   API grouping, exports, security, and token helpers
  components/              UI components
public/                    Static extension assets
dist/                      Built production output
devtools.html              Chrome DevTools panel entry page
index.html                 Panel application entry page
vite.config.ts             Vite build and multi-page configuration
```

## Available Scripts

| Command | Description |
| --- | --- |
| `npm run dev` | Start the Vite development server |
| `npm run build` | Run the TypeScript build and create `dist/` |
| `npm run lint` | Run ESLint |
| `npm run preview` | Preview the production build |
| `npm run test` | Run focused Vitest unit tests |

## Security

Captured requests may contain credentials, cookies, bearer tokens, API keys, or personal data.

- Sensitive values are masked in the default UI.
- Enabling sensitive values reveals unmasked data only in the running panel.
- Export sensitive values only when the destination is trusted.
- Do not commit captured requests or exported collections containing real secrets.
- Do not use real production credentials for demonstration or testing exports.

## Development Notes

- The panel listens to Chrome DevTools network events, so it requires the Chrome DevTools APIs supplied by an extension host.
- XHR and Fetch responses are read through `entry.getContent()`.
- Captured request state is held in memory and is cleared by refreshing the panel or pressing **Clear**.
