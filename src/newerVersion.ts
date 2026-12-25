// Tells the caller, on stderr, when npm has a newer version of riktig-ts.
// The same as npm/newer-version.js in the other tools' repos, except that the registry is asked from a worker
// thread, because riktig-ts runs in the launcher's own thread and keeps it busy.
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { Worker } from "node:worker_threads";

type DistTags = Record<string, string>;

interface ParsedVersion {
    major: number;
    minor: number;
    patch: number;
    isPrerelease: boolean;
    prereleaseNumber: number;
}

const oneDayInMilliseconds = 24 * 60 * 60 * 1000;

const askTheRegistryAndCacheTheAnswer = `
const fs = require("node:fs");
const path = require("node:path");
const { workerData } = require("node:worker_threads");
(async () => {
    try {
        const response = await fetch(workerData.url);
        if (!response.ok) return;
        const distTags = await response.json();
        if (typeof distTags !== "object" || distTags === null) return;
        fs.mkdirSync(path.dirname(workerData.cacheFile), { recursive: true });
        // Renamed into place, so that a reader never sees a half-written cache.
        const unfinishedCacheFile = workerData.cacheFile + "." + process.pid;
        fs.writeFileSync(unfinishedCacheFile, JSON.stringify({ checkedAt: Date.now(), distTags }));
        // Retried because Windows refuses to replace a file while another process has it open.
        for (let attempt = 1; ; attempt++) {
            try {
                fs.renameSync(unfinishedCacheFile, workerData.cacheFile);
                break;
            } catch (error) {
                if (attempt === 10) throw error;
                await new Promise((resolve) => setTimeout(resolve, 7 * attempt));
            }
        }
    } catch {
        // Silent on any network or registry error.
    }
})();
`;

/** Why there is no check, or undefined when there is one. */
export function reasonToSkipCheck(installedVersion: string, environment: NodeJS.ProcessEnv): string | undefined {
    if (environment.CI) return "CI is set";
    if (environment.NO_UPDATE_NOTIFIER) return "NO_UPDATE_NOTIFIER is set";
    if (environment.RIKTIG_NO_UPDATE_CHECK) return "RIKTIG_NO_UPDATE_CHECK is set";
    if (installedVersion === "0.0.0") return "this is a build from source (version 0.0.0)";
    return undefined;
}

function distTagsUrl(packageName: string, environment: NodeJS.ProcessEnv): string {
    const registry = (environment.npm_config_registry ?? "https://registry.npmjs.org/").replace(/\/?$/, "/");
    return `${registry}-/package/${packageName}/dist-tags`;
}

export type NewerVersionCheck =
    | { status: "skipped"; reason: string }
    | { status: "up-to-date" }
    | { status: "available"; tag: string; version: string }
    | { status: "error"; message: string };

async function fetchDistTags(url: string): Promise<DistTags> {
    const response = await fetch(url, { signal: AbortSignal.timeout(10000) });
    if (!response.ok) throw new Error(`The registry answered ${response.status} ${response.statusText} for ${url}`);
    const distTags: unknown = await response.json();
    if (typeof distTags !== "object" || distTags === null)
        throw new Error(`The registry's answer for ${url} was not a set of dist-tags`);
    return distTags as DistTags;
}

/** Asks the registry now and waits for the answer, ignoring the cache; unlike the notice, it reports errors. */
export async function checkForNewerVersionNow(
    packageName: string,
    installedVersion: string,
    environment: NodeJS.ProcessEnv = process.env,
    askRegistry: (url: string) => Promise<DistTags> = fetchDistTags,
): Promise<NewerVersionCheck> {
    const reason = reasonToSkipCheck(installedVersion, environment);
    if (reason) return { status: "skipped", reason };
    try {
        const newer = newerVersion(installedVersion, await askRegistry(distTagsUrl(packageName, environment)));
        if (!newer) return { status: "up-to-date" };
        return { status: "available", ...newer };
    } catch (error) {
        return { status: "error", message: error instanceof Error ? error.message : String(error) };
    }
}

function parseVersion(text: string | undefined): ParsedVersion | undefined {
    const match = /^(\d+)\.(\d+)\.(\d+)(?:-main\.(\d+))?$/.exec(text ?? "");
    if (!match) return undefined;
    const [major, minor, patch] = [match[1], match[2], match[3]].map(Number);
    if (match[4] === undefined) return { major, minor, patch, isPrerelease: false, prereleaseNumber: 0 };
    return { major, minor, patch, isPrerelease: true, prereleaseNumber: Number(match[4]) };
}

function isNewer(candidateText: string | undefined, installedText: string): boolean {
    const candidate = parseVersion(candidateText);
    const installed = parseVersion(installedText);
    if (!candidate || !installed) return false;
    for (const part of ["major", "minor", "patch"] as const) {
        if (candidate[part] !== installed[part]) return candidate[part] > installed[part];
    }
    if (candidate.isPrerelease !== installed.isPrerelease) return installed.isPrerelease;
    return candidate.prereleaseNumber > installed.prereleaseNumber;
}

export function newerVersion(
    installedVersion: string,
    distTags: DistTags,
): { tag: string; version: string } | undefined {
    const tagsToCompare = ["latest"];
    if (parseVersion(installedVersion)?.isPrerelease) tagsToCompare.push("next");
    let newest: { tag: string; version: string } | undefined;
    for (const tag of tagsToCompare) {
        const version = distTags[tag];
        if (version === undefined || !isNewer(version, installedVersion)) continue;
        if (newest && !isNewer(version, newest.version)) continue;
        newest = { tag, version };
    }
    return newest;
}

function cacheFileOf(packageName: string, environment: NodeJS.ProcessEnv): string {
    let cacheDirectory = path.join(os.homedir(), ".cache");
    if (environment.XDG_CACHE_HOME) cacheDirectory = environment.XDG_CACHE_HOME;
    else if (process.platform === "win32" && environment.LOCALAPPDATA) cacheDirectory = environment.LOCALAPPDATA;
    return path.join(cacheDirectory, "riktigrefactor", `${packageName}-dist-tags.json`);
}

function readCache(cacheFile: string): { checkedAt: number; distTags: DistTags } | undefined {
    try {
        return JSON.parse(fs.readFileSync(cacheFile, "utf8")) as { checkedAt: number; distTags: DistTags };
    } catch {
        return undefined;
    }
}

// Call before running the tool; call the function it returns after the tool is done.
export function startCheckingForNewerVersion(
    packageName: string,
    installedVersion: string,
    environment: NodeJS.ProcessEnv = process.env,
): () => void {
    if (reasonToSkipCheck(installedVersion, environment)) return () => {};
    const cacheFile = cacheFileOf(packageName, environment);
    const cached = readCache(cacheFile);
    let worker: Worker | undefined;
    if (!cached || Date.now() - cached.checkedAt >= oneDayInMilliseconds) {
        worker = new Worker(askTheRegistryAndCacheTheAnswer, {
            eval: true,
            workerData: { url: distTagsUrl(packageName, environment), cacheFile },
        });
        worker.unref();
    }
    return function tellAboutNewerVersion() {
        void worker?.terminate();
        const distTags = readCache(cacheFile)?.distTags;
        if (!distTags) return;
        const newer = newerVersion(installedVersion, distTags);
        if (!newer) return;
        process.stderr.write(
            `${packageName} ${newer.version} is available; this is ${installedVersion}. ` +
                `Update with: npm install --global ${packageName}@${newer.tag}\n`,
        );
    };
}
