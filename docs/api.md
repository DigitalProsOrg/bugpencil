# Widget and receiver contract

## What leaves the browser

The widget renders a preview locally. Rendering may reload existing page assets. It never sends page HTML, a recording, the original image or editable annotation layers to the receiver. A person can review the flattened image and exact JSON, remove the image, or uncheck any diagnostic category. Only the send action posts a report.

Send to a public HTTPS endpoint or a loopback HTTP endpoint during development. Credentials, URL queries, fragments and redirects are disallowed in endpoint configuration. The browser omits cookies and referrer. Requests still expose normal connection information, including the source IP and browser-controlled headers. The site controls its scripts and receives any data submitted. A shadow root isolates styles. Other scripts on the page can still observe data.

### Multipart payload

Each request is a `POST` with browser-generated `multipart/form-data` boundaries. The `report` part is UTF-8 JSON **text**. The optional `screenshot` file is a single PNG named `screenshot.png`. The JSON omits `screenshot` when no file is attached. The following synthetic report illustrates the schema.

```json
{
  "version": 1,
  "id": "89ab5102-ab30-405e-a34e-c203fea7c442",
  "createdAt": "2026-12-20T10:30:00.000Z",
  "title": "Cannot save Cascade Ridge",
  "actual": "Save trail shows an error.",
  "expected": "The trail should appear in my saved list.",
  "diagnostics": {
    "environment": {
      "origin": "https://example.org",
      "viewport": [390, 844]
    },
    "network": [
      { "at": "2026-12-20T10:29:59.000Z", "method": "POST", "local": true, "route": "/trails", "status": 503, "durationMs": 96 }
    ]
  },
  "screenshot": { "name": "screenshot.png", "width": 780, "height": 1688, "bytes": 188020 }
}
```

The required `actual` text is limited to 3,000 characters. Optional `expected` text allows up to 2,000 characters. The widget does not request a reporter email address. Treat all fields, including timestamps, origin, ID, and file metadata, as untrusted. Diagnostic categories and their fields can be absent.

## Receiver responsibilities

1. Accept multipart uploads from the intended sites. Cross-origin responses need an appropriate `Access-Control-Allow-Origin`, including on errors. CORS alone cannot authenticate reports. Validate access server-side and rate-limit by site and client. Never put a secret webhook URL, bearer token or GitHub key in the browser.
2. Enforce limits before buffering. Validate the schema, file signature, decoded dimensions and actual size. Reject malformed or unexpected parts. Keep attachments private, use controlled retention and avoid request-body logs.
3. Deduplicate by site and report ID. Accept identical retries once and return a successful receipt on repeats. Reject conflicting reuse of an already accepted ID. Keep delivery state separate from downstream ticket state.
4. Return 2xx only after durable acceptance. The widget treats any readable 2xx as success and ignores response bodies. Return a non-2xx status for rejection. Use 413 for excessive size. If the browser times out, the first copy might already have arrived. A retry uses the same ID. There is no background queue.
5. Run notifications and issue creation on the receiver. For GitHub, use a server-side GitHub App limited to the target repository and issue creation permissions. Validate and sanitize untrusted Markdown, suppress mentions, and review the summary before forwarding. Keep email, private URLs, raw diagnostics and private screenshots out of public issues. Enforce access checks on private evidence.


### Receiver example

This example uses the Web Request API to show the parsing step. Install request size, authentication and rate limits before this handler. Supply your own validation and durable storage functions. They must reject invalid input and conflicting retries before returning success.

```js
async function receive(request, site, validate, storeOnce) {
  if (request.method !== 'POST') return new Response(null, { status: 405 })
  let report, image
  try {
    const form = await request.formData()
    const json = form.get('report')
    image = form.get('screenshot')
    if (typeof json !== 'string' || form.getAll('report').length !== 1 ||
        form.getAll('screenshot').length > 1 ||
        [...form.keys()].some(k => !['report', 'screenshot'].includes(k))) {
      return new Response(null, { status: 400 })
    }
    report = JSON.parse(json)
    await validate(report, image)
  } catch {
    return new Response(null, { status: 400 })
  }
  // Derive site from the trusted server context.
  const result = await storeOnce(site, report.id, report, image)
  return new Response(null, { status: result === 'conflict' ? 409 : 204 })
}
```

## Options

See [the TypeScript contract](../src/types.ts) for exact signatures. Script tags accept `data-endpoint`, `data-mask`, comma-separated `data-categories` and the appearance options below as kebab-case attributes such as `data-text-color`. Use the module for callbacks.

```js
mount({
  endpoint: '/reports', position: 'middle-right', variant: 'tab',
  background: '#1946a6', textColor: '#ffffff', color: '#ffda48',
  mobile: { variant: 'icon', offset: 8 }, avoid: '#chat-dock'
})
```

Use `previewLauncher(appearance)` from the ES module to create an inert button preview. Append its return value to a positioned container. Supply the merged mobile values yourself for a phone preview. This helper starts no capture, monitoring or delivery.

| Option | Behavior |
| --- | --- |
| `endpoint` | Required. Browser-visible receiver URL, resolved relative to the current page. |
| `position` | Combine top, middle or bottom with left or right. Default `middle-right`. |
| `variant`, `icon`, `label` | Vertical `tab` (default), floating `button` or `icon` only. Choose `pencil`, `bug` or `message`. The accessible label defaults to Report a bug and allows 48 characters. |
| `color`, `background`, `textColor` | Six-digit hex accent for actions, launcher fill and launcher text. Fill follows the accent when omitted. Text contrast is automatic unless specified. |
| `size`, `offset`, `radius`, `shadow` | Small, medium (default) or large in lowercase. Edge gap 0–96 px, rounding 0–32 px. Set shadow to false to remove it. |
| `mobile` | Appearance overrides up to 650 px viewport width. For a script use JSON, e.g. `data-mobile='{"position":"middle-left","variant":"icon"}'`. |
| `avoid` | Optional CSS selector for a fixed chat dock. The button moves aside when the dock overlaps and returns when it closes. It hides temporarily if no room remains. |
| `exclude` | Return true to disable capture, reporting and recording for the current context. Call `refresh()` after SPA navigation and authorization changes to erase history, dismiss drafts and update visibility. |
| `mask` | Additional CSS selector used in automatic rendering. |
| `categories` | Defaults to `['environment']`. Pass an empty array to omit all diagnostics. |
| `maxBytes`, `timeoutMs` | Defaults of 5,000,000 bytes for JSON plus PNG before multipart overhead and 15,000 ms to receive HTTP headers. |
| `preview` | Optional local callback receiving the report object and optional PNG Blob in place of HTTP. The host controls what that callback does. |

### Diagnostic controls

Enable collection only after appropriate disclosure and consent. Call `destroy()` to remove the widget and its hooks when consent ends. Histories are held in memory and limited to 30 recent entries per category. They pause during reporting. The user can remove categories from the report. Successful delivery, preview, refresh and teardown clear history.

| Category | What it can include |
| --- | --- |
| `environment` | Origin, browser user agent, platform, viewport, screen and pixel ratio. Omit this category on sensitive hostnames. The route and title require callbacks. |
| `performance` | Navigation response, DOM ready and load timings in milliseconds. |
| `interactions` | Click, submit, back/forward and hash-change events with coarse target types. No keystrokes, field values or DOM replay. |
| `console` | Timestamp and level. The first string argument is eligible for `filterText`. Objects are skipped. |
| `errors` | Script errors and unhandled rejections, line and column when available. Messages and stacks require `filterText`. |
| `network` | Fetch method, status, time and same-origin flag. XHR uses Resource Timing when available. No headers or cookies. |
| `metadata` | Site-selected primitive fields from `metadata()`, such as a release version. |

`route(pathname)` can return a safe route template for the page and local requests. No path is included by default. `filterText(kind, text)` handles console, error, stack or title text. `filterBody(direction, pathname, json)` can extract selected fields from short same-origin fetch JSON. Request bodies must be strings supplied through fetch options. Responses must be uncompressed JSON with a declared length up to 4,096 bytes. Redirects, streaming responses without known lengths and XHR bodies are excluded. Fields are best effort and can be absent if a response has not finished.

Use allowlists. Callbacks receive sensitive input locally. Returning raw strings, an entire object or the original path can disclose private data. For instance, use a fixed operation label and enumerated outcomes.

```js
mount({
  endpoint: '/api/bug-reports',
  categories: ['environment', 'performance', 'interactions', 'console', 'errors', 'network'],
  route: path => /^\/trails\/\d+$/.test(path) ? '/trails/:id' : undefined,
  filterText: (kind, text) => kind === 'error' && text === 'Save failed' ? 'Save failed' : undefined,
  filterBody: (direction, path, json) =>
    direction === 'response' && path === '/api/trails' && json?.code === 'SAVE_FAILED'
      ? { code: 'SAVE_FAILED' } : undefined
})
```

## Image privacy

Automatic rendering masks standard input, select, textarea and contenteditable regions, marked private elements, and unsupported embedded content. Masking is best effort. Closed shadow trees, custom controls, dynamic layout, overflow and CSS drawing can defeat automatic detection. Disable the widget on sensitive pages. Review the target site at desktop and mobile widths.

Native capture prompts the person to select a surface and stops the stream after grabbing a frame. Native images, pasted pictures and uploaded files bypass DOM masking. Use **Redact** or **Crop** before sending. Redaction can be undone in the editor. The outgoing PNG contains only the final pixels. Files are decoded and re-encoded. PNG, JPEG and WebP inputs up to 12 MB are accepted. Images are constrained to 8 megapixels and 4,096 pixels per side.

Some sites restrict inline styles, blob images, frames, third-party assets or outbound requests via CSP. Test with the site's existing policy. Automatic capture may differ from browser rendering. Use the upload or text-only path if needed.

## Host application delivery

The optional editable `title` contains up to 160 characters. If omitted, a receiver can derive the title from the first line of `actual`.

For an authenticated application, specify the public `endpoint` shown to reporters and provide `submit(body, signal)` in the module options. The application sends the supplied FormData to that endpoint through its authenticated client, honors the abort signal and resolves only after confirming acceptance. Reject on errors, unexpected receipts or denied access. Do not set a multipart Content-Type manually. The adapter replaces built-in fetch. There is no fallback post. Preview mode takes precedence over either transport. Keep credentials out of the options and report.
