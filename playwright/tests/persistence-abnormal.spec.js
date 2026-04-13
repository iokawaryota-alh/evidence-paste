const path = require("path");
const { test, expect } = require("@playwright/test");

const DB_NAME = "webEvidenceToolDB";
const STORE_NAME = "images";
const LOCAL_STORAGE_KEY = "webEvidenceToolProjects_v1";

async function clearBrowserPersistence(page) {
  await page.evaluate(
    async ({ dbName, localStorageKey }) => {
      localStorage.removeItem(localStorageKey);
      await new Promise((resolve) => {
        const req = indexedDB.deleteDatabase(dbName);
        req.onsuccess = () => resolve();
        req.onerror = () => resolve();
        req.onblocked = () => resolve();
      });
    },
    { dbName: DB_NAME, localStorageKey: LOCAL_STORAGE_KEY }
  );
}

async function readStoredProjects(page) {
  return await page.evaluate((localStorageKey) => {
    const raw = localStorage.getItem(localStorageKey);
    return raw ? JSON.parse(raw) : null;
  }, LOCAL_STORAGE_KEY);
}

async function deleteImageKey(page, key) {
  await page.evaluate(
    async ({ dbName, storeName, keyToDelete }) => {
      const db = await new Promise((resolve, reject) => {
        const request = indexedDB.open(dbName);
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
      });

      await new Promise((resolve, reject) => {
        const tx = db.transaction([storeName], "readwrite");
        const store = tx.objectStore(storeName);
        const request = store.delete(keyToDelete);
        request.onsuccess = () => resolve();
        request.onerror = () => reject(request.error);
      });

      db.close();
    },
    { dbName: DB_NAME, storeName: STORE_NAME, keyToDelete: key }
  );
}

async function putOrphanImageKey(page, key) {
  await page.evaluate(
    async ({ dbName, storeName, keyToWrite }) => {
      const blob = new Blob(["orphan"], { type: "text/plain" });
      const db = await new Promise((resolve, reject) => {
        const request = indexedDB.open(dbName);
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
      });

      await new Promise((resolve, reject) => {
        const tx = db.transaction([storeName], "readwrite");
        const store = tx.objectStore(storeName);
        const request = store.put(blob, keyToWrite);
        request.onsuccess = () => resolve();
        request.onerror = () => reject(request.error);
      });

      db.close();
    },
    { dbName: DB_NAME, storeName: STORE_NAME, keyToWrite: key }
  );
}

async function getAllImageKeys(page) {
  return await page.evaluate(
    async ({ dbName, storeName }) => {
      const db = await new Promise((resolve, reject) => {
        const request = indexedDB.open(dbName);
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
      });

      const keys = await new Promise((resolve, reject) => {
        const tx = db.transaction([storeName], "readonly");
        const store = tx.objectStore(storeName);
        const request = store.getAllKeys();
        request.onsuccess = () => resolve(request.result || []);
        request.onerror = () => reject(request.error);
      });

      db.close();
      return keys;
    },
    { dbName: DB_NAME, storeName: STORE_NAME }
  );
}

test.describe("persistence sync abnormal cases", () => {
  test.beforeEach(async ({ page }) => {
    await page.goto("/index.html");
    await clearBrowserPersistence(page);
    await page.reload();
  });

  test("removes broken evidence metadata and cleans orphan image keys on reload", async ({
    page,
  }) => {
    await page.setInputFiles(
      "#globalFileInput",
      path.join(__dirname, "..", "artifacts", "home.png")
    );

    await page.waitForFunction((localStorageKey) => {
      const raw = localStorage.getItem(localStorageKey);
      if (!raw) return false;
      const parsed = JSON.parse(raw);
      return parsed?.projects?.[0]?.evidenceList?.length === 1;
    }, LOCAL_STORAGE_KEY);

    const stored = await readStoredProjects(page);
    const evidenceId = stored.projects[0].evidenceList[0].id;

    await deleteImageKey(page, `${evidenceId}_thumbnail`);
    await page.reload();

    await expect(page.locator(".evidence-item-wrapper")).toHaveCount(0);

    const storedAfterReload = await readStoredProjects(page);
    expect(storedAfterReload.projects[0].evidenceList).toHaveLength(0);

    const remainingKeys = await getAllImageKeys(page);
    expect(remainingKeys.filter((key) => String(key).startsWith(evidenceId))).toEqual([]);
  });

  test("removes orphan indexeddb entries with no matching metadata on reload", async ({
    page,
  }) => {
    await putOrphanImageKey(page, "evidence-orphan_thumbnail");
    await putOrphanImageKey(page, "evidence-orphan_base");

    const keysBeforeReload = await getAllImageKeys(page);
    expect(keysBeforeReload).toEqual(
      expect.arrayContaining(["evidence-orphan_thumbnail", "evidence-orphan_base"])
    );

    await page.reload();

    const keysAfterReload = await getAllImageKeys(page);
    expect(keysAfterReload).not.toEqual(
      expect.arrayContaining(["evidence-orphan_thumbnail", "evidence-orphan_base"])
    );
  });
});
