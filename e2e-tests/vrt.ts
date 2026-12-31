import { expect, type Locator } from '@playwright/test'

/**
 * `toHaveScreenshot`, but first waits — best-effort — for every image inside
 * the captured element to finish loading.
 *
 * The VRT surfaces contain remote thumbnails (YouTube frames via next/image).
 * Playwright's built-in screenshot waits cover element stability and web
 * fonts, but not image completion, so under parallel load a thumbnail can
 * resolve *after* the capture and the baseline diffs randomly. Waiting for
 * `img.complete` removes that race; the wait is best-effort so a permanently
 * broken image still fails loudly at the screenshot assertion itself.
 */
export async function expectScreenshot(
  locator: Locator,
  name: string,
  options: { mask?: Locator[] } = {},
): Promise<void> {
  try {
    await expect
      .poll(
        () =>
          locator
            .locator('img')
            .evaluateAll(
              (imgs) =>
                (imgs as HTMLImageElement[]).every((img) => img.complete),
            ),
        { timeout: 10_000 },
      )
      .toBe(true)
  } catch {
    // Best-effort: let toHaveScreenshot report any still-missing imagery.
  }
  await expect(locator).toHaveScreenshot(name, options)
}