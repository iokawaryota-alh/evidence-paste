const { defineConfig } = require("@playwright/test");
const path = require("path");

module.exports = defineConfig({
  testDir: path.join(__dirname, "tests"),
  timeout: 60_000,
  use: {
    baseURL: "http://127.0.0.1:8000",
    screenshot: "only-on-failure",
    trace: "retain-on-failure",
  },
  webServer: {
    command: "server.exe 8000",
    cwd: path.join(__dirname, "..", "app"),
    url: "http://127.0.0.1:8000/index.html",
    reuseExistingServer: true,
    timeout: 30_000,
  },
});
