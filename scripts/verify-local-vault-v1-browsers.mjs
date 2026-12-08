import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const scriptDirectory = dirname(fileURLToPath(import.meta.url));
const repositoryRoot = resolve(scriptDirectory, "..");
const vectorsPath = resolve(repositoryRoot, "docs/security/vectors/local-vault-v1.json");
const harnessPath = resolve(
  repositoryRoot,
  "packages/local-vault/src/test-support/protocol-v1-webcrypto.js"
);
const playwrightModule = process.env.PLAYWRIGHT_MODULE;

if (!playwrightModule) {
  throw new Error("PLAYWRIGHT_MODULE must point to the installed Playwright ESM entry.");
}

const { chromium, firefox, webkit } = await import(pathToFileURL(playwrightModule).href);
const vectors = JSON.parse(await readFile(vectorsPath, "utf8"));
const harnessSource = await readFile(harnessPath, "utf8");

const server = createServer((request, response) => {
  if (request.url === "/") {
    response.writeHead(200, { "content-type": "text/html; charset=utf-8" });
    response.end(
      '<!doctype html><html><head><meta charset="utf-8"></head><body>NEURON protocol vector runner</body></html>'
    );
    return;
  }

  if (request.url === "/protocol-v1-webcrypto.js") {
    response.writeHead(200, {
      "content-type": "text/javascript; charset=utf-8",
      "cache-control": "no-store"
    });
    response.end(harnessSource);
    return;
  }

  response.writeHead(404);
  response.end("Not found");
});

await new Promise((resolveListen, rejectListen) => {
  server.once("error", rejectListen);
  server.listen(0, "127.0.0.1", resolveListen);
});

const address = server.address();
if (!address || typeof address === "string") {
  throw new Error("Unable to determine the local browser test server address.");
}
const origin = `http://127.0.0.1:${address.port}`;

const engines = [
  ["Chromium", chromium],
  ["Firefox", firefox],
  ["WebKit", webkit]
];

const failures = [];
try {
  for (const [name, engine] of engines) {
    let browser;
    try {
      browser = await engine.launch({ headless: true });
      const page = await browser.newPage();
      await page.goto(origin, { waitUntil: "load" });
      const checks = await page.evaluate(async (vectorDocument) => {
        const module = await import("/protocol-v1-webcrypto.js");
        return module.runProtocolVectorChecks(vectorDocument, globalThis.crypto);
      }, vectors);

      const expected = [
        "rfc5869-hkdf-sha256",
        "rfc4231-hmac-sha256",
        "nist-aes256-gcm",
        "lookup-tokens",
        "jcs-memory-payload",
        "content-encryption",
        "dek-wrapping",
        "packed-nvm1-envelope",
        "recovery-encryption",
        "packed-nvr1-envelope",
        "tamper-rejection"
      ];
      const missing = expected.filter((check) => !checks.includes(check));
      if (missing.length > 0) {
        throw new Error(`Missing checks: ${missing.join(", ")}`);
      }
      process.stdout.write(`PASS ${name}: ${checks.length} protocol checks\n`);
    } catch (error) {
      failures.push(
        `${name}: ${error instanceof Error ? (error.stack ?? error.message) : String(error)}`
      );
      process.stderr.write(`FAIL ${name}\n`);
    } finally {
      await browser?.close();
    }
  }
} finally {
  await new Promise((resolveClose, rejectClose) => {
    server.close((error) => (error ? rejectClose(error) : resolveClose()));
  });
}

if (failures.length > 0) {
  throw new Error(failures.join("\n\n"));
}
