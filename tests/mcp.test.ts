import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { createInterface } from "node:readline";
import { after, before, describe, test } from "node:test";
import { refactoringNames } from "../src/refactorings.js";

const cliEntryPoint = path.resolve(__dirname, "..", "src", "cli.js");
const source = "const total = 1;\nexport const twice = total + total;\n";

interface Response {
    id: number | null;
    result?: Record<string, unknown>;
    error?: { code: number; message: string };
}

interface ToolResult {
    content: { type: string; text: string }[];
    structuredContent?: Record<string, unknown>;
    isError?: boolean;
}

/** Speaks JSON-RPC to `riktig-ts mcp` run as a process, and keeps every line it writes to stdout. */
function startServer() {
    const server = spawn(process.execPath, [cliEntryPoint, "mcp"], { stdio: ["pipe", "pipe", "pipe"] });
    const waiting = new Map<number, (response: Response) => void>();
    const notMessages: string[] = [];
    let nextId = 1;
    createInterface({ input: server.stdout }).on("line", (line) => {
        let message: (Response & { jsonrpc?: string }) | undefined;
        try {
            message = JSON.parse(line) as Response & { jsonrpc?: string };
        } catch {
            message = undefined;
        }
        if (message?.jsonrpc !== "2.0") notMessages.push(line);
        else if (typeof message.id === "number") waiting.get(message.id)?.(message);
    });
    const exited = new Promise<number | null>((resolve) => server.on("exit", resolve));
    const send = (text: string) => server.stdin.write(`${text}\n`);
    return {
        notMessages,
        send,
        request(method: string, params: object = {}): Promise<Response> {
            const id = nextId++;
            const response = new Promise<Response>((resolve) => waiting.set(id, resolve));
            send(JSON.stringify({ jsonrpc: "2.0", id, method, params }));
            return response;
        },
        /** Ends the server's input, and returns its exit code. */
        close() {
            server.stdin.end();
            return exited;
        },
    };
}

type Server = ReturnType<typeof startServer>;

async function initialize(server: Server) {
    const response = await server.request("initialize", {
        protocolVersion: "2025-11-25",
        capabilities: {},
        clientInfo: { name: "test", version: "1" },
    });
    server.send(JSON.stringify({ jsonrpc: "2.0", method: "notifications/initialized" }));
    return response;
}

function createProject() {
    const directory = fs.mkdtempSync(path.join(os.tmpdir(), "riktig-ts-mcp-"));
    const workspace = path.join(directory, "tsconfig.json");
    fs.writeFileSync(workspace, JSON.stringify({ compilerOptions: { strict: true }, files: ["a.ts"] }));
    const file = path.join(directory, "a.ts");
    fs.writeFileSync(file, source);
    return { workspace, read: () => fs.readFileSync(file, "utf8") };
}

describe("riktig-ts mcp", () => {
    let server: Server;
    before(async () => {
        server = startServer();
        await initialize(server);
    });
    after(async () => {
        assert.equal(await server.close(), 0);
        assert.deepEqual(server.notMessages, [], "Only protocol messages may reach stdout.");
    });

    async function call(name: string, args: object = {}) {
        const response = await server.request("tools/call", { name, arguments: args });
        assert.equal(response.error, undefined, response.error?.message);
        return response.result as unknown as ToolResult;
    }

    function renameArguments(workspace: string, changes: object = {}) {
        return {
            workspace,
            location: { file: "a.ts", selectionPattern: "const (total) =" },
            options: { newName: "sum", experimental: true },
            ...changes,
        };
    }

    test("lists a tool for each refactoring, with a schema that forbids other properties", async () => {
        const response = await server.request("tools/list");
        const tools = response.result!.tools as {
            name: string;
            description: string;
            inputSchema: { additionalProperties: boolean; properties: Record<string, object> };
        }[];
        const names = refactoringNames.map((name) => name.replaceAll("-", "_"));
        assert.deepEqual(
            tools.map((tool) => tool.name).sort(),
            [...names, "explain_refusal", "list_refactorings"].sort(),
        );
        for (const tool of tools) {
            assert.equal(tool.inputSchema.additionalProperties, false, tool.name);
            if (names.includes(tool.name))
                assert.match(tool.description, /^Experimental, needs options\.experimental: true\./, tool.name);
        }
    });

    test("a preview gives the edits and writes nothing", async () => {
        const project = createProject();
        const result = await call("rename", renameArguments(project.workspace));
        assert.equal(result.isError, false, result.content[0].text);
        assert.equal(result.structuredContent!.status, "success");
        assert.equal((result.structuredContent!.edits as unknown[]).length, 3);
        assert.deepEqual(JSON.parse(result.content[0].text), result.structuredContent);
        assert.equal(project.read(), source);
    });

    test("a result always has the commit message", async () => {
        const project = createProject();
        const result = await call("rename", renameArguments(project.workspace));
        const commit = result.structuredContent!.commit as { subject: string; trailer: string };
        assert.equal(commit.subject, ". r Rename `total` -> `sum`");
        assert.match(
            commit.trailer,
            /^Refactor: rename typescript a\.ts:1:7 \{"newName":"sum"\}\nRefactor-Tool: riktig-ts \S+$/,
        );
    });

    test("apply writes the files, and the next call sees them", async () => {
        const project = createProject();
        const result = await call("rename", renameArguments(project.workspace, { apply: true }));
        assert.equal(result.isError, false, result.content[0].text);
        assert.equal(project.read(), source.replaceAll("total", "sum"));
        const again = await call("rename", renameArguments(project.workspace));
        assert.equal((again.structuredContent!.reasons as { code: string }[])[0].code, "pattern-not-found");
    });

    test("a refusal is an error result with the reasons, and writes nothing", async () => {
        const project = createProject();
        const options = { newName: "twice", experimental: true };
        const result = await call("rename", renameArguments(project.workspace, { options, apply: true }));
        assert.equal(result.isError, true);
        assert.equal(result.structuredContent!.status, "refused");
        const [reason] = result.structuredContent!.reasons as { code: string }[];
        assert.equal(reason.code, "conflicting-declaration");
        assert.equal(project.read(), source);
    });

    test("without options.experimental the call is refused, also when options are left out", async () => {
        const project = createProject();
        const location = { file: "a.ts", selectionPattern: "const (total) =" };
        for (const args of [
            { workspace: project.workspace, location, options: { newName: "sum" }, apply: true },
            { workspace: project.workspace, location },
        ]) {
            const tool = "options" in args ? "rename" : "inline_variable";
            const result = await call(tool, args);
            assert.equal(result.isError, true);
            const [reason] = result.structuredContent!.reasons as { code: string; suggestion: string }[];
            assert.equal(reason.code, "experimental-refactoring");
            assert.match(reason.suggestion, /experimental: true` in `options`/);
        }
        assert.equal(project.read(), source);
    });

    test("arguments that do not fit the schema are an error that says what to correct", async () => {
        const project = createProject();
        const misspelled = { newName: "sum", experimental: true, allowDynamicAcces: true };
        for (const changes of [
            { options: misspelled },
            { options: { experimental: true } },
            { location: { file: "a.ts" } },
            { extra: 1 },
        ]) {
            const result = await call("rename", renameArguments(project.workspace, changes));
            assert.equal(result.isError, true, JSON.stringify(changes));
            assert.equal(result.structuredContent, undefined);
            assert.match(result.content[0].text, /Invalid arguments for tool rename/);
        }
    });

    test("a line that is not a message, and an unknown method or tool, leave the server running", async () => {
        server.send("this is not JSON");
        server.send('{"jsonrpc":"2.0","id":');
        assert.equal((await server.request("no/such/method")).error?.code, -32601);
        assert.equal((await server.request("tools/call", { name: "no_such_tool" })).error?.code, -32602);
        assert.ok((await server.request("tools/list")).result);
    });

    test("a file outside the workspace and a missing tsconfig are errors in the request", async () => {
        const project = createProject();
        const outside = { file: "../elsewhere.ts", selectionPattern: "(x)" };
        const results = [
            await call("rename", renameArguments(project.workspace, { location: outside, apply: true })),
            await call("rename", renameArguments(path.join(project.workspace, "missing.json"))),
        ];
        assert.match(results[0].content[0].text, /not part of the workspace/);
        for (const result of results) {
            assert.equal(result.isError, true);
            assert.equal(result.structuredContent, undefined);
            assert.doesNotMatch(result.content[0].text, /This is a bug/);
        }
    });

    test("explain_refusal explains a code, and lists the codes for an unknown one", async () => {
        const known = await call("explain_refusal", { code: "captured-variable" });
        assert.equal(known.isError, false);
        assert.equal(known.structuredContent!.code, "captured-variable");
        assert.ok((known.structuredContent!.nextSteps as string[]).length > 0);
        const unknown = await call("explain_refusal", { code: "nope" });
        assert.equal(unknown.isError, true);
        assert.match(unknown.content[0].text, /no-symbol/);
    });

    test("a further location, `keep`, is given by its pattern", async () => {
        const project = createProject();
        const file = path.join(path.dirname(project.workspace), "a.ts");
        const body = (name: string) => `function ${name}(value: number) {\n    return value * 2;\n}\n`;
        fs.writeFileSync(file, `${body("twice")}${body("double")}export const four = double(2);\n`);
        const result = await call("replace_duplicate_method", {
            workspace: project.workspace,
            location: { file: "a.ts", selectionPattern: "function (double)" },
            options: { keep: { selectionPattern: "function (twice)" }, experimental: true },
            apply: true,
        });
        assert.equal(result.isError, false, result.content[0].text);
        assert.equal(project.read(), `${body("twice")}export const four = twice(2);\n`);
    });

    test("list_refactorings lists every one as experimental", async () => {
        const result = await call("list_refactorings");
        const listed = result.structuredContent!.refactorings as { name: string; experimental: boolean }[];
        assert.equal(listed.length, refactoringNames.length);
        assert.ok(listed.every((refactoring) => refactoring.experimental));
    });
});

test("a client of protocol version 2026-07-28 needs no initialize", async () => {
    const server = startServer();
    const _meta = {
        "io.modelcontextprotocol/protocolVersion": "2026-07-28",
        "io.modelcontextprotocol/clientInfo": { name: "test", version: "1" },
        "io.modelcontextprotocol/clientCapabilities": {},
    };
    const discovered = await server.request("server/discover", { _meta });
    assert.equal(discovered.error, undefined, discovered.error?.message);
    assert.match(JSON.stringify(discovered.result), /2026-07-28/);
    assert.match(discovered.result!.instructions as string, /selectionPattern/);
    const project = createProject();
    const response = await server.request("tools/call", {
        _meta,
        name: "rename",
        arguments: {
            workspace: project.workspace,
            location: { file: "a.ts", selectionPattern: "const (total) =" },
            options: { newName: "sum", experimental: true },
        },
    });
    assert.equal((response.result as unknown as ToolResult).structuredContent!.status, "success");
    assert.equal(await server.close(), 0);
    assert.deepEqual(server.notMessages, []);
});
