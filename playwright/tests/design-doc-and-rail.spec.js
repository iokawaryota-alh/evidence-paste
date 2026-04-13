const { test, expect } = require("@playwright/test");

const LOCAL_STORAGE_KEY = "webEvidenceToolProjects_v1";

async function clearPersistence(page) {
  await page.evaluate(async ({ localStorageKey }) => {
    localStorage.removeItem(localStorageKey);
    await new Promise((resolve) => {
      const request = indexedDB.deleteDatabase("webEvidenceToolDB");
      request.onsuccess = () => resolve();
      request.onerror = () => resolve();
      request.onblocked = () => resolve();
    });
  }, { localStorageKey: LOCAL_STORAGE_KEY });
}

test.describe("design document url and action rail", () => {
  test.beforeEach(async ({ page }) => {
    await page.goto("/index.html");
    await clearPersistence(page);
    await page.reload();
  });

  test("saves and restores design document url for the current project", async ({ page }) => {
    await page.fill("#designDocUrlInput", "example.com/spec");
    await page.click("#saveDesignDocUrlButton");

    await expect(page.locator("#openDesignDocLink")).toHaveAttribute(
      "href",
      "https://example.com/spec"
    );

    await page.reload();

    await expect(page.locator("#designDocUrlInput")).toHaveValue("https://example.com/spec");
    await expect(page.locator("#openDesignDocLink")).toHaveAttribute(
      "href",
      "https://example.com/spec"
    );
  });

  test("keeps the main action rail visible", async ({ page }) => {
    await expect(page.locator("#floatingActionRail")).toBeVisible();
    await expect(page.locator("#addTestCaseButton")).toBeVisible();
    await expect(page.locator("#saveDataButton")).toBeVisible();
    await expect(page.locator("#bulkDownloadImages")).toBeVisible();
    await expect(page.locator("#disableTimestampToggle")).toBeVisible();
  });

  test("persists hidden test case state and collapses the section", async ({ page }) => {
    await page.click("#addTestCaseButton");
    await page.fill("#startTestNo", "1");
    await page.fill("#endTestNo", "1");
    await page.click("#bulkAddConfirmBtn");

    const container = page.locator(".test-case-section-container").first();
    const toggle = page.locator(".test-case-hidden-checkbox").first();

    await toggle.check();

    await expect(container).toHaveClass(/test-case-section-container-hidden/);
    await expect(page.locator(".test-case-collapsed-bar").first()).toBeVisible();

    const stored = await page.evaluate((localStorageKey) => {
      const raw = localStorage.getItem(localStorageKey);
      return raw ? JSON.parse(raw) : null;
    }, LOCAL_STORAGE_KEY);

    expect(stored.projects[0].testCases[0].isHidden).toBe(true);

    await page.reload();

    await expect(page.locator(".test-case-section-container").first()).toHaveClass(
      /test-case-section-container-hidden/
    );
    await expect(page.locator(".test-case-hidden-checkbox").first()).toBeChecked();
  });
});
