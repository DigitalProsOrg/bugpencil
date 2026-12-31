# Get started

BugPencil is an MIT-licensed screenshot and bug reporting widget. The browser handles capture, annotation and review. Your server handles storage, notifications and issue tracking.

[Try a local-only report in the demo](demo.html). Click **Save trail** to trigger an error, then **Report a bug** to draw on the page and describe the problem together. Choose **Review report** and select **Preview report**. Close the confirmation and choose **View payload** to inspect the JSON and image.

## Install

[Download the browser script](assets/bugpencil.js) and serve it from your site as `/bugpencil.js`. The bundle includes its dependencies, styles and license notices. Add this tag once on each page where you want the reporter. Change the endpoint to a route you control.

```html
<script defer src="/bugpencil.js"
  data-endpoint="/api/bug-reports"
  data-mask=".private-details"
  data-position="middle-right"
  data-mobile='{"variant":"icon","offset":8}'></script>
```

Use HTTPS or localhost. [Customize the launcher](customize.html) to change the button and generate a script tag. A script tag alone cannot receive reports. Set up the [receiver](#receiver-responsibilities) before inviting visitors.

Mark sections that need masking during automatic capture. On pages with sensitive information, leave out the widget altogether.

```html
<section data-bugpencil-private>Private notes</section>
```

## JavaScript module

[Download the ES module](assets/index.js) or build from source with Node.js 22, `npm ci` and `npm run build`. The build writes the module and TypeScript declarations to `dist/`. Import it once on the client after the body exists.

```js
import { mount } from './index.js'

const widget = mount({
  endpoint: '/api/bug-reports',
  exclude: () => /^\/(account|checkout)(\/|$)/.test(location.pathname),
  mask: '.private-details',
  categories: ['environment', 'performance']
})

// After route, permission or account changes
widget.refresh()
// Use widget.open() for a custom trigger.
// Call widget.destroy() when the page unmounts.
```

## Verify the integration

Start with a test receiver and a page with synthetic data. Mark up a screenshot and check both multipart fields. Repeat without a screenshot. Confirm private regions are covered and review the JSON for unintended details. Simulate a timeout, retry with the same ID and confirm the server saves only one report.
