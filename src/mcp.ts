import { fromJsonSchema, McpServer, type CallToolResult, type JsonSchemaType } from "@modelcontextprotocol/server";
import { serveStdio } from "@modelcontextprotocol/server/stdio";
import { descriptions } from "./descriptions.js";
import { explainCode, unknownCodeMessage } from "./explain.js";
import { refactoringNames, refactorings, type OptionSpecification, type RefactoringName } from "./refactorings.js";
import { crashNotice, type ToolEnvironment } from "./reportIssue.js";
import { runRequest, type Request } from "./request.js";
import { RequestError } from "./workspace.js";
import { writeEdits } from "./writeEdits.js";

const instructions = `riktig-ts makes behavior-preserving refactorings of TypeScript, or refuses.
Prefer it to editing by hand for the refactorings it has; list_refactorings lists them.
Every one is experimental: tell the user, set options.experimental to true, then review the diff and run the tests.

Locations: \`workspace\` is the absolute path of a tsconfig.json, and \`file\` is relative to its directory.
Give \`selectionPattern\` with one capturing group around the target, such as \`const (total) =\`, and leave out \`start\` and \`end\`.
Line and column numbers are easy to get wrong, and a wrong location can still succeed while changing the wrong code.

Without \`apply: true\` nothing is written. Read the warnings and tell the user about them.

A refusal means something in the code may depend on what you want to change. Do what its suggestion says; explain_refusal says more.
Never loosen the pattern to make it match, set an \`allow…\` option only when the user agrees,
and do not make the same change by hand without telling the user that nothing has checked it.

Commit a refactoring by itself, separate from behavior changes, with the message in the result's \`commit\`.`;

/** The specification asks for these words. */
const selectionPatternDescription = `It is important to specify accurately the thing to be refactored: serious mistakes have been made by getting this wrong.
A wrong location can still succeed, preserving behavior while changing the wrong code.
Line and column numbers are easy to get wrong.
In \`selectionPattern\`, give a regex for the code you intend to change: the whole identifier or keyword for a cursor, or the whole selection for a range.
Write it from what you mean to change, not by reading back what is at your line and column, or it checks nothing.
To say which occurrence you mean, include the surrounding code and put a group around the target, as in \`var (count) = 0;\`.
Prefer to leave out the line and column: with a group around the target, the tool finds it, and refuses unless the regex matches exactly one place in the file.
If you do give the line and column, they point at the target, not at the surrounding code.
Use only one capturing group; write any others as \`(?:…)\`.
Escape regex characters such as \`(\`, \`.\` and \`[\`.
If the call is refused for a mismatch, correct the line and column or leave them out; do not loosen the regex to something like \`.*\`.
It is a JavaScript regular expression with the \`msu\` flags; \`(?<![\\s\\S])\` and \`(?![\\s\\S])\` are the start and end of the file.`;

/** An object schema that forbids other properties, so that a misspelled one is an error. */
function objectSchema(properties: Record<string, object>, required: string[] = []): JsonSchemaType {
    return { type: "object", properties, required, additionalProperties: false };
}

const position = (what: string) => ({
    ...objectSchema(
        {
            line: { type: "integer", minimum: 1, description: "1-based line." },
            column: { type: "integer", minimum: 1, description: "1-based column, counted in Unicode scalar values." },
        },
        ["line", "column"],
    ),
    description: what,
});

function locationSchema(description: string, required: string[]) {
    const properties = {
        file: { type: "string", description: "The file, relative to the workspace root, or absolute." },
        selectionPattern: { type: "string", description: selectionPatternDescription },
        start: position("Where the selection starts, or the cursor. Optional."),
        end: position("Just after the selection. Only for a range, together with `start`."),
    };
    return { ...objectSchema(properties, required), description };
}

function optionSchema(option: OptionSpecification) {
    const { description, values } = option;
    switch (option.type) {
        case "boolean":
            return { type: "boolean", description };
        case "text":
            return { type: "string", description };
        case "string":
            if (values) return { type: "string", enum: [...values], description };
            return { type: "string", minLength: 1, description };
        case "string-list":
            return { type: "array", items: { type: "string", minLength: 1 }, minItems: 1, description };
        case "location":
            return locationSchema(`${description} Its file defaults to that of \`location\`.`, ["selectionPattern"]);
    }
}

function refactoringSchema(name: RefactoringName) {
    const { options, location } = refactorings[name];
    const properties: Record<string, object> = {
        experimental: { type: "boolean", description: "Must be true: the refactoring is experimental." },
    };
    for (const option of options) properties[option.name] = optionSchema(option);
    const requiredOptions = options.filter((option) => option.required).map((option) => option.name);
    const required = ["workspace", "location"];
    if (requiredOptions.length > 0) required.push("options");
    let covers = "A range.";
    if (location === "cursor") covers = "A cursor.";
    return objectSchema(
        {
            workspace: { type: "string", description: "The absolute path of the tsconfig.json." },
            location: locationSchema(`${covers} ${descriptions[name].location}`, ["file", "selectionPattern"]),
            options: objectSchema(properties, requiredOptions),
            apply: {
                type: "boolean",
                description: "Write the changes to disk. By default false: nothing is written.",
            },
        },
        required,
    );
}

function toolName(refactoring: string) {
    return refactoring.replaceAll("-", "_");
}

function toolDescription(name: RefactoringName) {
    const { summary, useWhen, location, preconditions, commonRefusals } = descriptions[name];
    return [
        `Experimental, needs options.experimental: true. ${summary}`,
        `Use it when ${useWhen}`,
        `Location: ${location}`,
        `Preconditions: ${preconditions}`,
        `Common refusals: ${commonRefusals.join(", ")}.`,
    ].join("\n");
}

function structured(value: object, isError = false): CallToolResult {
    return {
        content: [{ type: "text", text: JSON.stringify(value) }],
        structuredContent: value as Record<string, unknown>,
        isError,
    };
}

function failed(text: string): CallToolResult {
    return { content: [{ type: "text", text }], isError: true };
}

interface RefactoringArguments extends Omit<Request, "refactoring"> {
    apply?: boolean;
}

function callRefactoring(
    name: RefactoringName,
    { apply, ...request }: RefactoringArguments,
    environment: () => ToolEnvironment,
): CallToolResult {
    try {
        const { result, workspace } = runRequest({ ...request, refactoring: name });
        if (apply === true && result.status === "success") writeEdits(workspace!, result.edits);
        return structured(result, result.status === "refused");
    } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        if (error instanceof RequestError) return failed(message);
        return failed(`${message}\n${crashNotice(environment())}`);
    }
}

export function createServer(environment: () => ToolEnvironment): McpServer {
    const server = new McpServer({ name: "riktig-ts", version: environment().version }, { instructions });
    for (const name of refactoringNames) {
        server.registerTool(
            toolName(name),
            {
                description: toolDescription(name),
                inputSchema: fromJsonSchema<RefactoringArguments>(refactoringSchema(name)),
            },
            (args) => callRefactoring(name, args, environment),
        );
    }
    server.registerTool(
        "explain_refusal",
        {
            description: "Says what a refusal or warning code of this tool means, and what to do about it.",
            inputSchema: fromJsonSchema<{ code: string }>(
                objectSchema({ code: { type: "string", description: "The code, from a result." } }, ["code"]),
            ),
        },
        ({ code }) => {
            const guidance = explainCode(code);
            if (!guidance) return failed(unknownCodeMessage(code));
            return structured(guidance);
        },
    );
    server.registerTool(
        "list_refactorings",
        {
            description: "Lists the refactorings of this tool, with what each does and what its location is.",
            inputSchema: fromJsonSchema<object>(objectSchema({})),
        },
        () =>
            structured({
                refactorings: refactoringNames.map((name) => ({
                    name: toolName(name),
                    summary: descriptions[name].summary,
                    location: refactorings[name].location,
                    experimental: true,
                })),
            }),
    );
    return server;
}

/** Serves MCP over stdin and stdout until stdin ends. Nothing else may write to stdout meanwhile. */
export function serveMcp(environment: () => ToolEnvironment) {
    serveStdio(() => createServer(environment), {
        onerror: (error) => process.stderr.write(`${error.message}\n`),
    });
}
