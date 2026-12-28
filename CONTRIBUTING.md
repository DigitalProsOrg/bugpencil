# Contributing to BugPencil

Use Node.js 22 and npm. Run `npm ci` and `npm run dev` for the local example. The playground uses synthetic data and never calls a report receiver.

For tests, install Chromium with `npx playwright install chromium` and run `npm test`. An installed Chrome can be used instead with `BROWSER_CHANNEL=chrome npm test`. Tests use loopback port 4189 and an ephemeral port for the receiver. Builds type-check the source and bundle the browser script and module.

Keep changes focused. Include tests for behavior changes, update the API guide for payload changes, and test both keyboard and touch where relevant. Use synthetic data in issues, tests and screenshots. Keep customer integrations and secret values out of the project.

Before requesting review, try the playground at desktop and phone widths. Check drawing, blackout, image removal, category selection, cancellation and the resulting payload. Verify receiver changes against the local test fixture. Include results and gaps in the pull request.

## Before your first commit

Use a GitHub no-reply address for both author and committer. Review the hooks and run `npm run setup:git` with an authenticated GitHub CLI and your Git display name already configured. This sets the email and hook path in this clone only. If you already use custom hooks, integrate these checks into them instead. You can also set your [GitHub no-reply address](https://docs.github.com/en/account-and-profile/how-tos/email-preferences/setting-your-commit-email-address) manually and run `git config --local core.hooksPath .githooks`.

Repeat setup in each new clone. Enable GitHub's [email privacy and push blocking](https://docs.github.com/en/account-and-profile/how-tos/email-preferences/blocking-command-line-pushes-that-expose-your-personal-email-address) for your account. Check your display name and any signing metadata before publishing.

The local hooks check staged files, messages and outgoing history for addresses, local paths and common credentials. They reject binary files, symbolic links, submodules and annotated tags. Use `npm run check:privacy` to check the index and current branch. These checks are limited and can be bypassed. Review every outgoing commit, including names, trailers, fixtures and generated files. Remove sensitive data before the first push, even on a topic branch or fork. A later deletion leaves earlier commits accessible.

## Website

Run `npm run dev:site` and open [the local site](http://127.0.0.1:4178/bugpencil/). Edit the templates in `site/`, the contract in `docs/api.md`, shared demo files in `playground/` and hand-written styles, scripts and mark in `docs/assets/`. Run `npm run build:site` after changes. Review and commit the generated HTML, demo assets, widget bundles and license notices with their sources. GitHub Pages serves `docs/` on main. Everything in this repository is public.
