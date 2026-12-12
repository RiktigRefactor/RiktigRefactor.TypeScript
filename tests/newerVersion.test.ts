import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import * as fs from "node:fs";
import * as http from "node:http";
import type { AddressInfo } from "node:net";
import * as os from "node:os";
import * as path from "node:path";
import { test } from "node:test";
import { promisify } from "node:util";

const newerVersionModule = path.join(__dirname, "..", "src", "newerVersion.js");
const cli = path.join(__dirname, "..", "src", "cli.js");
const installedVersion = (
    JSON.parse(fs.readFileSync(path.join(__dirname, "..", "..", "package.json"), "utf8")) as { version: string }
).version;

// Runs the check the way the command line does, but waits until the registry's answer is written to the cache,
// or the given time has passed, before telling, so the test does not race the registry.
const checkAndWaitForTheRegistry = `
const fs = require("node:fs");
const [modulePath, installedVersion, cacheFile, waitMilliseconds] = process.argv.slice(1);
const { startCheckingForNewerVersion } = require(modulePath);
const cacheWrittenAt = () => (fs.existsSync(cacheFile) ? fs.statSync(cacheFile).mtimeMs : 0);
const cacheWrittenBefore = cacheWrittenAt();
const tellAboutNewerVersion = startCheckingForNewerVersion("riktig-ts", installedVersion);
const giveUpAt = Date.now() + Number(waitMilliseconds);
(function waitForTheRegistry() {
    if (cacheWrittenAt() !== cacheWrittenBefore || Date.now() > giveUpAt) tellAboutNewerVersion();
    else setTimeout(waitForTheRegistry, 10);
})();
`;

interface FakeRegistry {
    url: string;
    distTags: Record<string, string>;
    status: number;
    requestedPaths: string[];
    close(): void;
}

async function startFakeRegistry(): Promise<FakeRegistry> {
    const registry = { distTags: {}, status: 200, requestedPaths: [] as string[] } as Omit<
        FakeRegistry,
        "url" | "close"
    >;
    const server = http.createServer((request, response) => {
        registry.requestedPaths.push(request.url ?? "");
        response.writeHead(registry.status, { "Content-Type": "application/json" });
        response.end(JSON.stringify(registry.distTags));
    });
    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
    const { port } = server.address() as AddressInfo;
    return Object.assign(registry, { url: `http://127.0.0.1:${port}/`, close: () => server.close() });
}

function cacheFileIn(cacheDirectory: string): string {
    return path.join(cacheDirectory, "riktigrefactor", "riktig-ts-dist-tags.json");
}

function environmentForCheck(registry: FakeRegistry, cacheDirectory: string, settings: Record<string, string> = {}) {
    const optOuts = ["CI", "NO_UPDATE_NOTIFIER", "RIKTIG_NO_UPDATE_CHECK"];
    const environmentWithoutOptOuts = Object.fromEntries(
        Object.entries(process.env).filter(([name]) => !optOuts.includes(name)),
    );
    return {
        ...environmentWithoutOptOuts,
        XDG_CACHE_HOME: cacheDirectory,
        npm_config_registry: registry.url,
        ...settings,
    };
}

function writeCache(cacheDirectory: string, distTags: Record<string, string>, checkedHoursAgo: number) {
    const cacheFile = cacheFileIn(cacheDirectory);
    fs.mkdirSync(path.dirname(cacheFile), { recursive: true });
    const checkedAt = Date.now() - checkedHoursAgo * 60 * 60 * 1000;
    fs.writeFileSync(cacheFile, JSON.stringify({ checkedAt, distTags }));
}

async function check(
    registry: FakeRegistry,
    cacheDirectory: string,
    version: string,
    {
        settings = {},
        waitForTheRegistry = true,
    }: { settings?: Record<string, string>; waitForTheRegistry?: boolean } = {},
): Promise<string> {
    let waitMilliseconds = "200";
    if (waitForTheRegistry) waitMilliseconds = "5000";
    const { stdout, stderr } = await promisify(execFile)(
        process.execPath,
        ["-e", checkAndWaitForTheRegistry, newerVersionModule, version, cacheFileIn(cacheDirectory), waitMilliseconds],
        { env: environmentForCheck(registry, cacheDirectory, settings) },
    );
    assert.equal(stdout, "");
    return stderr;
}

async function withRegistry(run: (registry: FakeRegistry, cacheDirectory: string) => Promise<void>) {
    const registry = await startFakeRegistry();
    const cacheDirectory = fs.mkdtempSync(path.join(os.tmpdir(), "riktig-ts-cache-"));
    try {
        await run(registry, cacheDirectory);
    } finally {
        registry.close();
        fs.rmSync(cacheDirectory, { recursive: true, force: true });
    }
}

test("it names a newer release", () =>
    withRegistry(async (registry, cacheDirectory) => {
        registry.distTags = { latest: "0.2.0", next: "0.2.1-main.5" };

        const notice = await check(registry, cacheDirectory, "0.1.1");

        assert.equal(
            notice,
            "riktig-ts 0.2.0 is available; this is 0.1.1. Update with: npm install --global riktig-ts@latest\n",
        );
        assert.deepEqual(registry.requestedPaths, ["/-/package/riktig-ts/dist-tags"]);
    }));

test("a prerelease hears of a newer prerelease", () =>
    withRegistry(async (registry, cacheDirectory) => {
        registry.distTags = { latest: "0.1.1", next: "0.1.2-main.7" };

        const notice = await check(registry, cacheDirectory, "0.1.2-main.5");

        assert.equal(
            notice,
            "riktig-ts 0.1.2-main.7 is available; this is 0.1.2-main.5. Update with: npm install --global riktig-ts@next\n",
        );
    }));

test("a prerelease hears of its release", () =>
    withRegistry(async (registry, cacheDirectory) => {
        registry.distTags = { latest: "0.1.2", next: "0.1.2-main.7" };

        const notice = await check(registry, cacheDirectory, "0.1.2-main.7");

        assert.equal(
            notice,
            "riktig-ts 0.1.2 is available; this is 0.1.2-main.7. Update with: npm install --global riktig-ts@latest\n",
        );
    }));

test("it says nothing when this is the newest", () =>
    withRegistry(async (registry, cacheDirectory) => {
        registry.distTags = { latest: "0.1.1", next: "0.1.2-main.7" };

        const notice = await check(registry, cacheDirectory, "0.1.1");

        assert.equal(notice, "");
        assert.deepEqual(JSON.parse(fs.readFileSync(cacheFileIn(cacheDirectory), "utf8")).distTags, registry.distTags);
    }));

test("a cached answer from today saves asking", () =>
    withRegistry(async (registry, cacheDirectory) => {
        writeCache(cacheDirectory, { latest: "0.2.0" }, 23);

        const notice = await check(registry, cacheDirectory, "0.1.1", { waitForTheRegistry: false });

        assert.match(notice, /^riktig-ts 0\.2\.0 is available/);
        assert.deepEqual(registry.requestedPaths, []);
    }));

test("a cached answer from yesterday is asked again", () =>
    withRegistry(async (registry, cacheDirectory) => {
        writeCache(cacheDirectory, { latest: "0.1.1" }, 25);
        registry.distTags = { latest: "0.2.0" };

        const notice = await check(registry, cacheDirectory, "0.1.1");

        assert.match(notice, /^riktig-ts 0\.2\.0 is available/);
        assert.deepEqual(registry.requestedPaths, ["/-/package/riktig-ts/dist-tags"]);
    }));

test("a registry error is silent", () =>
    withRegistry(async (registry, cacheDirectory) => {
        registry.status = 500;

        const notice = await check(registry, cacheDirectory, "0.1.1", { waitForTheRegistry: false });

        assert.equal(notice, "");
    }));

for (const optOut of ["CI", "NO_UPDATE_NOTIFIER", "RIKTIG_NO_UPDATE_CHECK"]) {
    test(`it does not ask when ${optOut} is set`, () =>
        withRegistry(async (registry, cacheDirectory) => {
            registry.distTags = { latest: "0.2.0" };

            const notice = await check(registry, cacheDirectory, "0.1.1", {
                settings: { [optOut]: "1" },
                waitForTheRegistry: false,
            });

            assert.equal(notice, "");
            assert.deepEqual(registry.requestedPaths, []);
        }));
}

test("a build from source does not ask", () =>
    withRegistry(async (registry, cacheDirectory) => {
        registry.distTags = { latest: "0.2.0" };

        const notice = await check(registry, cacheDirectory, "0.0.0", { waitForTheRegistry: false });

        assert.equal(notice, "");
        assert.deepEqual(registry.requestedPaths, []);
    }));

test("the command line tells after its work without changing its output", () =>
    withRegistry(async (registry, cacheDirectory) => {
        writeCache(cacheDirectory, { latest: "99.0.0" }, 0);

        const { stdout, stderr } = await promisify(execFile)(process.execPath, [cli, "--help"], {
            env: environmentForCheck(registry, cacheDirectory),
        });

        assert.match(stdout, /^Usage:/);
        assert.doesNotMatch(stdout, /99\.0\.0/);
        assert.equal(
            stderr,
            `riktig-ts 99.0.0 is available; this is ${installedVersion}. Update with: npm install --global riktig-ts@latest\n`,
        );
    }));
