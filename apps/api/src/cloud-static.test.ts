import { mkdtemp, mkdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createCloudApp, type CloudAppType } from "./cloud-app.js";

describe("cloud SPA hosting", () => {
  let directory: string;
  let app: CloudAppType;

  beforeEach(async () => {
    directory = await mkdtemp(join(tmpdir(), "neuron-static-test-"));
    await mkdir(join(directory, "assets"), { recursive: true });
    await writeFile(join(directory, "index.html"), "<html>NEURON</html>");
    await writeFile(join(directory, "assets", "app.js"), "console.log('neuron')");
    app = createCloudApp({ auth: {} as never, db: {} as never, webDistDir: directory });
  });

  afterEach(async () => {
    await rm(directory, { recursive: true, force: true });
  });

  it("serves the SPA for root and auth routes", async () => {
    expect(await (await app.request("/")).text()).toBe("<html>NEURON</html>");
    expect(await (await app.request("/sign-in")).text()).toBe("<html>NEURON</html>");
    expect(await (await app.request("/consent")).text()).toBe("<html>NEURON</html>");
  });

  it("serves assets and keeps API 404s as JSON", async () => {
    expect(await (await app.request("/assets/app.js")).text()).toBe("console.log('neuron')");
    const response = await app.request("/v1/missing");
    expect(response.status).toBe(404);
    expect(await response.text()).toContain("NOT_FOUND");
  });
});
