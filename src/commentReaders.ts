/** Where a comment is, as far as it decides who reads it. */
interface Place {
    fileName: string;
    /** Before the first token of the file. */
    isBeforeCode: boolean;
}

/**
 * Comments that change what the compiler accepts or writes, or what a bundler or runtime makes of the program.
 * `docs/change-comment.md` lists them for users, with a source for each, and a test compares it with these lists.
 */
const readAnywhere: readonly RegExp[] = [
    /^#!/,
    // The compiler asks for the start of a line comment, or of the last line of a block comment.
    /^[\s/*]*@ts-(?:ignore|expect-error)/m,
    /@jsx(?:Frag|ImportSource|Runtime)?(?![\w-])/i,
    /@internal/,
    /[@#]__[A-Z_]+__/,
    /^\/\*[\s\S]*\b(?:webpack|turbopack|rspack)[A-Z]\w*\s*:/,
    /@vite-ignore\b/,
    /@ngInject\b/,
    /^\/[/*][#@]\s*source(?:Mapping)?URL\s*=/,
    /@(?:deno-types|ts-types|ts-self-types)\s*=/,
];

const readBeforeCode: readonly RegExp[] = [
    /^\/\/\/?\s*@ts-(?:no)?check/i,
    /^\/\/\/\s*<(?:reference|amd-dependency|amd-module)\b/i,
    /^\/\/\s*@bun\b/,
];

/** The compiler takes the types of JavaScript from every JSDoc comment, of which only the last before a declaration counts. */
const documentation = /^\/\*\*(?!\/)/;

/** Comments about the code after them, so that another comment between them and it can matter. */
export function isAboutNextToken(comment: string): boolean {
    return !/^(?:#!|\/\/\/?\s*(?:<|@ts-|@bun))|@jsx|source(?:Mapping)?URL/i.test(comment);
}

export function isReadByLanguage(comment: string, { fileName, isBeforeCode }: Place): boolean {
    const isJavaScript = /\.[cm]?jsx?$/.test(fileName);
    return (
        readAnywhere.some((pattern) => pattern.test(comment)) ||
        (isBeforeCode && readBeforeCode.some((pattern) => pattern.test(comment))) ||
        (isJavaScript && documentation.test(comment))
    );
}

/** Those that are at the start of a comment come after its delimiter. */
const atStart = String.raw`(?:^|/[/*])[\s*!]*`;

const toolComments: readonly { tool: string; pattern: RegExp }[] = [
    {
        tool: "a linter",
        pattern: new RegExp(
            String.raw`${atStart}(?:eslint\s+["'@\w/-]+\s*:|tslint:|jshint\b|jscs:|deno-lint-ignore|stylelint-|skipcq\b|falls?\s?through\s*(?:\*/)?$)|/\*\s*(?:globals?|exported)\s+\w|@eslint|\b(?:eslint|oxlint)-(?:disable|enable|env)|\b(?:biome|rome)-ignore`,
            "i",
        ),
    },
    {
        tool: "a formatter",
        pattern: new RegExp(
            String.raw`\bprettier-ignore|@(?:prettier|format|noformat|noprettier)\b|\bdeno-fmt-ignore|\bdprint-ignore|@formatter:|/\*\s*(?:GraphQL|HTML)\s*\*/|${atStart}clang-format\s+(?:on|off)\b`,
        ),
    },
    {
        tool: "a coverage tool",
        pattern: /\b(?:istanbul|c8|v8|vitest|node:coverage)\s+(?:ignore|disable|enable)\b/,
    },
    {
        tool: "a test runner",
        pattern: /@(?:vitest|jest)-[a-z]/,
    },
    {
        tool: "a mutation tester",
        pattern: new RegExp(String.raw`${atStart}Stryker\s+(?:disable|restore)\b`),
    },
    {
        tool: "a type checker",
        pattern: /@(?:no)?flow\b|\$Flow|@vue-(?:ignore|expect-error|skip|generic)\b/,
    },
    {
        tool: "a minifier or bundler that keeps legal comments",
        pattern: /^\/[/*]!|@(?:license|preserve)\b/,
    },
    {
        tool: "a license scanner",
        pattern: /\bSPDX-[A-Z]/,
    },
    {
        tool: "a security scanner",
        pattern:
            /\bNOSONAR\b|\bnosemgrep\b|\bgitleaks:allow\b|\bpragma:\s*allowlist\b|\bDevSkim:\s*ignore\b|\b(?:lgtm|codeql)\s*\[/i,
    },
    {
        tool: "a spelling checker",
        pattern: /\b(?:cspell|spell-?checker)\s*:|\bcodespell:ignore\b/i,
    },
    {
        tool: "a documentation tool",
        pattern: new RegExp(
            String.raw`${atStart}(?:begin-snippet\b|end-snippet\b|</?snippet|\[(?:START|END)\s|#(?:end)?docregion\b)|@(?:packageDocumentation|public|beta|alpha|experimental)\b`,
        ),
    },
    {
        tool: "a hot reloader",
        pattern: /@refresh\s+reset\b/,
    },
    {
        tool: "an editor",
        pattern: new RegExp(
            String.raw`@deprecated\b|${atStart}(?:#(?:end)?region\b|noinspection\b|lang(?:uage)?\s*=|vim?:\s*(?:set?\b|\w+=)|-\*-.*-\*-)`,
        ),
    },
];

export const toolsThatReadComments = toolComments.map(({ tool }) => tool);

/** The kind of tool that may read the comment, also when what it reads is further on, as in `// why // NOSONAR`. */
export function toolThatReads(comment: string): string | undefined {
    return toolComments.find(({ pattern }) => pattern.test(comment))?.tool;
}
