# BugPencil

**Draw the bug. Send the details.** BugPencil is a browser widget for reporting problems on the page where they happen. Annotate the visible page, review the screenshot and diagnostics, and send them to an API you control.

[Website](https://digitalprosorg.github.io/bugpencil/) · [Live demo](https://digitalprosorg.github.io/bugpencil/demo.html) · [Customize](https://digitalprosorg.github.io/bugpencil/customize.html) · [Documentation](https://digitalprosorg.github.io/bugpencil/guide.html)

BugPencil is an open-source alpha by Digital Pros. Your receiver controls storage, notifications and issue tracking. No account, hosted service or session replay. Self-host [the browser script](https://digitalprosorg.github.io/bugpencil/assets/bugpencil.js) or build it from source. There is no npm release.

## Try it locally

With Node.js 22 and npm, run the following from the project root.

```sh
npm ci
npm run dev
```

Open [the playground](http://127.0.0.1:4178/). Click **Save trail** to trigger a synthetic error, then **Report a bug**. Describe the problem while drawing an arrow. Choose **Review report** and expand **Review exact JSON**. Choose **Preview report**, **Done**, then **View payload**. The playground keeps the latest preview in memory in that tab. Reload to clear it.

The server builds once at startup. Run `npm run build` again and refresh after source changes. Set `PORT` to use a different local port.

## Embed on a site

Build the project and serve `dist/bugpencil.js` from your site. The script includes the renderer, icons, styles and license notices. Use one installation per page.

```html
<script defer src="/bugpencil.js"
  data-endpoint="/api/bug-reports"
  data-position="middle-right"
  data-variant="tab"
  data-mobile='{"variant":"icon","offset":8}'
  data-color="#ffda48"
  data-label="Report a bug"></script>
```

The endpoint is visible to visitors. Keep credentials and integrations on the receiver. Serve the page over HTTPS or localhost. Set `data-mask` to an additional CSS selector for sensitive regions. Use `data-bugpencil-private` on elements you want masked. Check real pages before enabling screenshots for visitors.

For a bundled application, import `mount` from the built ES module instead. Call it on the client after the document body exists.

```js
import { mount } from './dist/index.js'

const widget = mount({
  endpoint: '/api/bug-reports',
  mask: '.personal-details',
  exclude: () => ['/login', '/checkout'].some(path => location.pathname.startsWith(path)),
  categories: ['environment', 'performance', 'metadata'],
  metadata: () => ({ release: 'demo-1' })
})

// Call widget.refresh() when the route, user, site or permissions change.
// Call widget.destroy() on teardown. widget.open() opens the reporter.
```

See the [API and privacy guide](docs/api.md) before enabling advanced diagnostics or accepting reports.

## What works today

- Automatic viewport rendering with masked fields, plus upload, paste, native screen capture where supported, or text alone.
- Draw and write together. The screenshot fits beside the fields on desktop and above them on narrow screens. Only the preview scales down.
- Red, green and blue annotations, arrows, outlines, freehand, text, opaque blackout, crop, undo, redo and clear. Use Ctrl/Cmd+Z or add Shift to redo. These shortcuts apply to text when typing and to marks when drawing.
- Optional diagnostic categories, explicit JSON review, one flattened PNG and manual retry with a stable report ID.
- A self-contained script and ES module with TypeScript declarations.

The frozen view is a local rendering. The page underneath keeps running. Cross-origin resources, complex styles and embedded media may be missing or differ. Always review the image. Drafts survive failed requests while the widget stays open. Closing, navigating away or refreshing can discard them.

## Development

| Directory | Contents |
| --- | --- |
| `src/` | Widget, image editor, capture, diagnostics, transport and types |
| `playground/` | Self-contained synthetic example and payload inspector |
| `scripts/` | Bundler and loopback-only demo server |
| `tests/` | Browser tests with synthetic pages and a temporary loopback receiver |
| `site/` | Page templates and setup guide |
| `docs/` | Published site, assets and Markdown API reference |

See [Contributing](CONTRIBUTING.md) for setup and tests and [Security](SECURITY.md) for sensitive reports. The project uses the [MIT license](LICENSE). The build includes the licenses for html2canvas-pro and Lucide in each bundle and in `dist/NOTICE.txt`.
