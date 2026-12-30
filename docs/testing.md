# Testing

## Unit Tests

Unit tests use [Vitest](https://vitest.dev/) and live alongside the source in `src/`.

### Run Once

```sh
pnpm run test
```

### Watch Mode

```sh
pnpm run test:watch
```

## Storybook

[Storybook](https://storybook.js.org) is used to build and render components in isolation.

To start Storybook, run:

```sh
pnpm run storybook
```

## E2E Tests

End-to-end tests use [Playwright](https://playwright.dev/) with its Electron integration, running against the **built** app.

Test files live in `e2e/`. Results (JSON, HTML report, failure screenshots) are written to `e2e-results/`.

### Run All Tests

Builds the app first.

```sh
pnpm run test:e2e
```

### Run All Tests Without the Window Appearing

Useful when working in parallel.

```sh
pnpm run test:e2e:headless
```

This passes `--headless-window` to the Electron process, which creates the `BrowserWindow` with `show: false`. Playwright can still interact with the renderer normally. We use a CLI flag instead of an env var because electron-vite bakes `process.env` into the bundle at build time; a runtime env var would require a separate E2E-specific build, which we want to avoid.

### Run All Tests in Parallel

Builds the app first and runs without the window appearing.

```sh
pnpm run test:e2e:parallel
```

This runs four tests at a time. Pass `--workers` for another number, e.g. `pnpm run test:e2e:parallel --workers=6`.

The machine has to stay awake during the run, or tests fail on timeouts. On macOS, `caffeinate -i pnpm run test:e2e:parallel` keeps it awake.

All tests share the system clipboard. A test that copies or pastes does so inside `withSystemClipboard`, which lets one test at a time use it. See the [clipboard lock](../e2e/shared/clipboard-lock/README.md).

### Open the Playwright UI

Shows the test timeline, action logs and attachments.

```sh
pnpm run test:e2e:ui
```

The Playwright UI's browser preview panel does not work for Electron apps — the Electron window itself is the live view.

### Step Through a Test with DevTools

Opens the Playwright Inspector, which pauses before each action.

```sh
pnpm run test:e2e:debug
```

The Inspector pauses before every action, keeping the Electron window open so you can right-click → Inspect or open DevTools from the View menu.

### View the HTML Report

Shows the report of the last run.

```sh
pnpm run test:e2e:report
```
