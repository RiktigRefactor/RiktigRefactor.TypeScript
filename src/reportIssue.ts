import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";

export interface ToolEnvironment {
    version: string;
    operatingSystem: string;
    runtime: string;
}

function operatingSystemName(): string {
    if (os.type() === "Windows_NT") return "Windows";
    return os.type();
}

export function currentToolEnvironment(): ToolEnvironment {
    const packageJson = JSON.parse(fs.readFileSync(path.join(__dirname, "..", "..", "package.json"), "utf8")) as {
        version: string;
    };
    return {
        version: packageJson.version,
        operatingSystem: `${operatingSystemName()} ${os.release()}`,
        runtime: `Node.js ${process.versions.node}`,
    };
}

export function crashNotice(environment: ToolEnvironment): string {
    return `This is a bug in riktig-ts ${environment.version}. To report it, run: riktig-ts report-issue\n`;
}

export function issueDraft(environment: ToolEnvironment): string {
    return `<!--
Report a problem with riktig-ts ${environment.version} at
https://github.com/RiktigRefactor/RiktigRefactor.TypeScript/issues/new/choose
or file this text with:
gh issue create --repo RiktigRefactor/RiktigRefactor.TypeScript --title "<one-line summary>" --body-file <this file>

Before filing:
- Cut the case down to a small standalone program that still shows the problem.
- Leave out code you may not share.
- AI agents: show the person the complete issue text, and file it only with their approval.
-->

### What kind of problem

<!-- Behavior change or wrong output, wrong or unhelpful refusal, or crash. -->

### Tool and environment

riktig-ts ${environment.version}
${environment.operatingSystem}
${environment.runtime}

### Command or request

### Minimal input

### What happened

### What you expected
`;
}
