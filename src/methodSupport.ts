import ts from "typescript";
import { isUsedByEmittedCode } from "./emittedNames.js";
import { EditMap, positionOf, type TextEdit, toProtocolEdits } from "./edits.js";
import { findExportTakenFromModule } from "./exportedNames.js";
import { findMockOf, findNameInManualMock, findNameInMocks } from "./moduleMocks.js";
import { findUseAsTypeWithOptionalMember } from "./structuralReaders.js";
import { findUnresolvedImport } from "./moduleGraph.js";
import type { CommitMessage, RefusalCode, Result, Warning } from "./protocol.js";
import { bugReportSuggestion, refuse } from "./results.js";
import { forEachDescendant, identifierAt } from "./syntax.js";
import {
    collectBoundOccurrences,
    describeDiagnostic,
    type ExpectedKeyOverride,
    findBindingChanges,
    findNewDiagnostics,
    symbolKey,
    symbolsBoundBy,
} from "./verification.js";
import { RequestError, type Workspace } from "./workspace.js";

/** Thrown while analyzing a refactoring when it must refuse. */
export class Refusal {
    constructor(
        readonly code: RefusalCode,
        readonly message: string,
        readonly node?: ts.Node,
        readonly suggestion?: string,
    ) {}
}

export function refusalResult(workspace: Workspace, refusal: Refusal): Result {
    let site: { fileName: string; start: number; end: number } | undefined;
    if (refusal.node) {
        const sourceFile = refusal.node.getSourceFile();
        site = { fileName: sourceFile.fileName, start: refusal.node.getStart(sourceFile), end: refusal.node.end };
    }
    return refuse(workspace, refusal.code, refusal.message, site, refusal.suggestion);
}

/** Refuses when a test replaces one of the files by a mock, so where a function is decides whether the mock has it. */
export function checkIsNotMocked({ program }: Analysis, workspace: Workspace, fileNames: readonly string[]) {
    const site = findMockOf(program, workspace, fileNames);
    if (!site) return;
    const start = positionOf(workspace.files.get(site.fileName)!, site.start);
    throw new Refusal(
        "module-is-mocked",
        `A test replaces one of the modules involved by a mock, at ${workspace.relativePath(site.fileName)}:${start.line}, so other code would be replaced after the change.`,
    );
}

/** Refuses when an object that gets or loses the member by the change is used where that shows without a compile error. */
export function checkMemberIsNotOptionalElsewhere(
    { program }: Analysis,
    workspace: Workspace,
    memberName: string,
    changesIn: (type: ts.Type) => boolean,
    changed?: ts.Declaration,
) {
    const use = findUseAsTypeWithOptionalMember(program, workspace, {
        names: [memberName],
        isChanged: (declaration) => declaration === changed,
        namesChangedIn: (type) => (changesIn(type) ? [memberName] : []),
    });
    if (!use) return;
    const { line } = positionOf(workspace.files.get(use.site.fileName)!, use.site.start);
    throw new Refusal(
        "structurally-related-type",
        `At ${workspace.relativePath(use.site.fileName)}:${line}, an object that gets or loses \`${memberName}\` is used as a type where that member is optional or is read through an index signature, so it could get lost or appear without a compile error.`,
    );
}

/** Refuses a name that a new declaration in the file would hide from the module system or the compiler's emitted code. */
export function checkIsNotUsedByEmittedCode(
    { program }: Analysis,
    sourceFile: ts.SourceFile,
    name: string,
    node?: ts.Node,
    suggestion?: string,
) {
    if (!isUsedByEmittedCode(program, sourceFile, name)) return;
    throw new Refusal(
        "runtime-protocol-name",
        `\`${name}\` is a name that the module system or the compiler's emitted code uses in ${sourceFile.fileName.split("/").at(-1)}.`,
        node,
        suggestion,
    );
}

/** The refusal that the check throws, if it does. */
export function findRefusal(workspace: Workspace, check: () => void): Result | undefined {
    try {
        check();
    } catch (error) {
        if (error instanceof Refusal) return refusalResult(workspace, error);
        throw error;
    }
    return undefined;
}

export interface Analysis {
    service: ts.LanguageService;
    program: ts.Program;
    checker: ts.TypeChecker;
}

export function analyze(workspace: Workspace): Analysis {
    const service = workspace.createLanguageService();
    const program = service.getProgram()!;
    return { service, program, checker: program.getTypeChecker() };
}

/** The symbol named at the cursor, with the identifier the cursor is on. */
export function symbolAtCursor(analysis: Analysis, workspace: Workspace, fileName: string, offset: number) {
    const sourceFile = analysis.program.getSourceFile(fileName);
    if (!sourceFile || !workspace.files.has(fileName))
        throw new RequestError(`The file ${fileName} is not part of the workspace.`);
    const identifier = identifierAt(sourceFile, offset);
    if (!identifier) throw new Refusal("no-symbol", "There is no identifier at the cursor.");
    let symbol = analysis.checker.getSymbolAtLocation(identifier);
    if (symbol && symbol.flags & ts.SymbolFlags.Alias) symbol = analysis.checker.getAliasedSymbol(symbol);
    if (!symbol) throw new Refusal("no-symbol", `\`${identifier.text}\` does not resolve to a symbol.`, identifier);
    return { identifier, symbol };
}

/** Refuses when a use of something that other files can use could be where the compiler does not see it. */
export function checkUsesAreVisible({ program }: Analysis, workspace: Workspace, declaredNames: readonly string[]) {
    const unresolved = findUnresolvedImport(program, workspace);
    if (unresolved) {
        throw new Refusal(
            "import-not-resolved",
            `The compiler does not find or read the module \`${unresolved.text}\`, so uses in it or through it could be missed.`,
            unresolved,
        );
    }
    for (const fileName of workspace.unlistedDeclarationFiles()) {
        forEachDescendant(program.getSourceFile(fileName)!, (node) => {
            if (!ts.isIdentifier(node) || !declaredNames.includes(node.text)) return;
            if ((node.parent as ts.NamedDeclaration).name !== node) return;
            throw new Refusal(
                "not-renameable",
                `\`${node.text}\` is also declared in ${workspace.relativePath(fileName)}, which the tsconfig doesn't list; a build may have written it, and its uses would be missed.`,
                node,
            );
        });
    }
}

/** With `moduleSuffixes`, `button.ios.ts` stands in for `button.ts` in another build. Finds such a variant of the file. */
function findPlatformVariant(workspace: Workspace, fileName: string): string | undefined {
    const suffixes = (workspace.compilerOptions.moduleSuffixes ?? []).filter((suffix) => suffix !== "");
    if (suffixes.length === 0) return undefined;
    const [, path, extension] = /^(.*?)(\.[^./]+)$/.exec(fileName)!;
    const base = path.slice(0, path.length - (suffixes.find((suffix) => path.endsWith(suffix))?.length ?? 0));
    return ["", ...suffixes]
        .map((suffix) => base + suffix + extension)
        .find((other) => other !== fileName && workspace.fileExists(other));
}

/** True for a member, an export, and a global of a script; false for what is local to a function or a module. */
export function canBeUsedInOtherFiles(checker: ts.TypeChecker, declaration: ts.Declaration): boolean {
    if (ts.isClassElement(declaration) || ts.isTypeElement(declaration) || ts.isObjectLiteralElement(declaration))
        return true;
    if (ts.isEnumMember(declaration) || ts.isExportSpecifier(declaration)) return true;
    if (ts.isParameter(declaration)) return ts.isParameterPropertyDeclaration(declaration, declaration.parent);
    if (ts.isImportSpecifier(declaration) || ts.isImportClause(declaration) || ts.isNamespaceImport(declaration))
        return false;
    if (ts.findAncestor(declaration.parent, ts.isFunctionLike)) return false;
    const symbol = checker.getSymbolAtLocation(ts.getNameOfDeclaration(declaration) ?? declaration);
    const sourceFile = declaration.getSourceFile();
    const module = checker.getSymbolAtLocation(sourceFile);
    if (!module || ts.isModuleBlock(declaration.parent) || !symbol) return true;
    const exported = checker.getExportsOfModule(module);
    return exported.some((candidate) => {
        const target = candidate.flags & ts.SymbolFlags.Alias ? checker.getAliasedSymbol(candidate) : candidate;
        return target === checker.getExportSymbolOfSymbol(symbol);
    });
}

export function checkHasNoPlatformVariant(workspace: Workspace, fileName: string) {
    const variant = findPlatformVariant(workspace, fileName);
    if (!variant) return;
    throw new Refusal(
        "not-renameable",
        `${workspace.relativePath(variant)} stands in for ${workspace.relativePath(fileName)} in another build (\`moduleSuffixes\`), and would not change with it.`,
    );
}

function checkUsesInOtherFiles(analysis: Analysis, workspace: Workspace, declaration: ts.Declaration, name: ts.Node) {
    const names = ts.isIdentifier(name) ? [name.text] : [];
    checkUsesAreVisible(analysis, workspace, names);
    const { fileName } = declaration.getSourceFile();
    checkHasNoPlatformVariant(workspace, fileName);
    const mocked =
        findNameInMocks(analysis.program, workspace, names) ??
        findNameInManualMock(analysis.program, workspace, fileName, names);
    if (mocked) {
        throw new Refusal(
            "string-names-symbol",
            `A mock of a module has the key \`${mocked.name}\` at ${workspace.relativePath(mocked.site.fileName)}, which may stand in for this one and would not change with it.`,
        );
    }
}

/** Every identifier in the workspace, other than declaration names, that refers to the symbol. */
export function findReferences(analysis: Analysis, workspace: Workspace, declaration: ts.NamedDeclaration): ts.Node[] {
    const name = declaration.name!;
    const isUsableElsewhere = canBeUsedInOtherFiles(analysis.checker, declaration);
    if (isUsableElsewhere) checkUsesInOtherFiles(analysis, workspace, declaration, name);
    const sourceFile = declaration.getSourceFile();
    const referenced = analysis.service.findReferences(sourceFile.fileName, name.getStart(sourceFile)) ?? [];
    const result: ts.Node[] = [];
    for (const group of referenced) {
        for (const entry of group.references) {
            const file = analysis.program.getSourceFile(entry.fileName)!;
            if (!workspace.files.has(entry.fileName)) {
                throw new Refusal("not-renameable", `The symbol is used in ${entry.fileName}, outside the workspace.`);
            }
            const node = nodeStartingAt(file, entry.textSpan.start, entry.textSpan.length);
            if (!node) continue;
            if ((node.parent as ts.NamedDeclaration).name === node && isDeclarationOf(node.parent)) continue;
            if (!result.includes(node)) result.push(node);
        }
    }
    const taken = isUsableElsewhere ? findExportTakenFromModule(analysis.program, workspace, declaration) : [];
    const isFound = (use: ts.Node) =>
        result.some((other) => other.getSourceFile() === use.getSourceFile() && other.getStart() === use.getStart());
    return [...result, ...taken.filter((use) => !isFound(use))];
}

function isDeclarationOf(node: ts.Node): boolean {
    return (
        ts.isMethodDeclaration(node) ||
        ts.isFunctionDeclaration(node) ||
        ts.isPropertyDeclaration(node) ||
        ts.isGetAccessor(node) ||
        ts.isSetAccessor(node) ||
        ts.isVariableDeclaration(node) ||
        ts.isParameter(node) ||
        ts.isClassDeclaration(node) ||
        ts.isInterfaceDeclaration(node) ||
        ts.isMethodSignature(node) ||
        ts.isPropertySignature(node)
    );
}

function nodeStartingAt(sourceFile: ts.SourceFile, start: number, length: number): ts.Node | undefined {
    let found: ts.Node | undefined;
    forEachDescendant(sourceFile, (node) => {
        if (found) return;
        if (node.getStart(sourceFile) === start && node.end === start + length) found = node;
    });
    return found;
}

/** True when `name`, looked up at the location as a value, means the symbol (directly or through an import). */
export function nameResolvesTo(checker: ts.TypeChecker, location: ts.Node, name: string, symbol: ts.Symbol): boolean {
    const found = checker
        .getSymbolsInScope(location, ts.SymbolFlags.Value | ts.SymbolFlags.Alias)
        .find((candidate) => candidate.name === name);
    if (!found) return false;
    const resolved = found.flags & ts.SymbolFlags.Alias ? checker.getAliasedSymbol(found) : found;
    return checker.getExportSymbolOfSymbol(resolved) === checker.getExportSymbolOfSymbol(symbol);
}

export function lowerCamelCase(name: string): string {
    return name.charAt(0).toLowerCase() + name.slice(1);
}

/** Members of a class in its heritage chain (bases, implemented interfaces) or in classes derived from it. */
export function findRelatedMemberNamed(
    analysis: Analysis,
    workspace: Workspace,
    classDeclaration: ts.ClassLikeDeclaration,
    name: string,
    isRelated: (candidate: ts.Type, classType: ts.Type) => boolean,
): ts.Node | undefined {
    const classType = analysis.checker.getTypeAtLocation(classDeclaration);
    for (const fileName of workspace.files.keys()) {
        const sourceFile = analysis.program.getSourceFile(fileName);
        if (!sourceFile) continue;
        let found: ts.Node | undefined;
        forEachDescendant(sourceFile, (node) => {
            if (found || node === classDeclaration) return;
            if (!(ts.isClassLike(node) || ts.isInterfaceDeclaration(node))) return;
            const declaresName = (node.members as ts.NodeArray<ts.ClassElement | ts.TypeElement>).some(
                (member) => member.name !== undefined && mayBeNamed(analysis.checker, member.name, name),
            );
            if (!declaresName) return;
            if (
                hasUnknownBase(analysis.checker, node) ||
                isRelated(analysis.checker.getTypeAtLocation(node), classType)
            )
                found = node.name ?? node;
        });
        if (found) return found;
    }
    return undefined;
}

/** A class returned by a function, such as a mixin, can extend any class. */
function hasUnknownBase(checker: ts.TypeChecker, node: ts.ClassLikeDeclaration | ts.InterfaceDeclaration): boolean {
    if (ts.isInterfaceDeclaration(node)) return false;
    const base = node.heritageClauses?.find((clause) => clause.token === ts.SyntaxKind.ExtendsKeyword)?.types[0];
    if (!base) return false;
    let symbol = checker.getSymbolAtLocation(base.expression);
    if (symbol && symbol.flags & ts.SymbolFlags.Alias) symbol = checker.getAliasedSymbol(symbol);
    return !symbol || !(symbol.flags & ts.SymbolFlags.Class);
}

/** True also for a computed name whose text is not known. */
export function mayBeNamed(checker: ts.TypeChecker, memberName: ts.PropertyName, name: string): boolean {
    if (!ts.isComputedPropertyName(memberName)) return memberNameText(memberName) === name;
    const key = checker.getTypeAtLocation(memberName.expression);
    if (key.isStringLiteral()) return key.value === name;
    return !(key.flags & (ts.TypeFlags.ESSymbolLike | ts.TypeFlags.NumberLike));
}

export function memberNameText(name: ts.PropertyName | ts.BindingName): string | undefined {
    if (
        ts.isIdentifier(name) ||
        ts.isPrivateIdentifier(name) ||
        ts.isStringLiteral(name) ||
        ts.isNumericLiteral(name)
    ) {
        return name.text;
    }
    return undefined;
}

export interface VerificationOptions {
    expectedKeyOverride?: ExpectedKeyOverride;
    /** Identifiers in moved text, checked in order against the identifiers of the text where it lands. */
    movedText?: {
        fileName: string;
        oldStart: number;
        oldEnd: number;
        /** Where the moved copy is inserted, in the original files' offsets. */
        insertedInto: string;
        insertedAt: number;
        skip?: (symbol: ts.Symbol) => boolean;
        /** Names inserted with the moved text that have no counterpart in the original, such as `this`'s replacements. */
        skipNewName?: (name: string) => boolean;
    };
}

/**
 * Applies the edits, type-checks the result, and runs the re-binding check.
 * Returns a refusal, or undefined when the edits are verified.
 */
export function verifyEdits(
    workspace: Workspace,
    analysis: Analysis,
    edits: TextEdit[],
    options: VerificationOptions,
): Result | undefined {
    const editMap = new EditMap(edits);
    const changed = new Map<string, string>();
    for (const fileName of editMap.changedFiles)
        changed.set(fileName, editMap.apply(fileName, workspace.files.get(fileName)!));
    const newWorkspace = workspace.withChangedFiles(changed);
    const newProgram = newWorkspace.createLanguageService().getProgram()!;
    const newDiagnostics = findNewDiagnostics(workspace, newWorkspace, editMap);
    if (newDiagnostics.length > 0) {
        return refuse(
            workspace,
            "would-introduce-errors",
            `The change would not compile: ${newDiagnostics.map(describeDiagnostic).join("; ")}`,
        );
    }
    const moved = options.movedText;
    const isInMovedText = (fileName: string, position: number) =>
        moved !== undefined && fileName === moved.fileName && position >= moved.oldStart && position < moved.oldEnd;
    const override: ExpectedKeyOverride = (occurrence, symbol) => {
        if (isInMovedText(occurrence.fileName, occurrence.position)) return "(unchecked)";
        return options.expectedKeyOverride?.(occurrence, symbol);
    };
    const oldOccurrences = collectBoundOccurrences(analysis.program, workspace);
    const changes = findBindingChanges(oldOccurrences, newProgram, newWorkspace, editMap, override);
    if (changes.length > 0) {
        const change = changes[0];
        return refuse(
            workspace,
            "binding-would-change",
            `After the change, \`${change.name}\` would refer to a different declaration.`,
            { fileName: change.fileName, start: change.oldPosition, end: change.oldPosition + change.name.length },
        );
    }
    if (moved) {
        const problem = checkMovedText(oldOccurrences, newProgram, editMap, moved);
        if (problem) return refuse(workspace, "binding-would-change", problem);
    }
    return undefined;
}

/**
 * The moved text lands as an inserted copy; its identifiers, in order, must bind to what the original's did,
 * apart from those the refactoring rewrites (`skip`). Symbols declared inside the moved text are matched by
 * the position of their declaration among the moved identifiers.
 */
function checkMovedText(
    oldOccurrences: ReturnType<typeof collectBoundOccurrences>,
    newProgram: ts.Program,
    editMap: EditMap,
    moved: NonNullable<VerificationOptions["movedText"]>,
): string | undefined {
    const mapOld = (fileName: string, position: number) => editMap.oldToNew(fileName, position);
    const isInMoved = (fileName: string, position: number) =>
        fileName === moved.fileName && position >= moved.oldStart && position < moved.oldEnd;
    const oldList = oldOccurrences
        .filter((occurrence) => isInMoved(occurrence.fileName, occurrence.position))
        .filter((occurrence) => !occurrence.symbols.some((symbol) => moved.skip?.(symbol)))
        .sort((a, b) => a.position - b.position);
    const oldIndexByPosition = new Map(oldList.map((occurrence, index) => [occurrence.position, index]));
    const oldKey = (symbol: ts.Symbol) => {
        const declarations = symbol.declarations ?? [];
        const inner =
            declarations.length > 0 &&
            declarations.every((declaration) =>
                isInMoved(declaration.getSourceFile().fileName, declaration.getStart()),
            );
        if (!inner) return symbolKey(symbol, mapOld);
        return declarations
            .map((declaration) => `inner#${oldIndexByPosition.get(declarationNameStart(declaration))}`)
            .join("|");
    };

    const newChecker = newProgram.getTypeChecker();
    const sourceFile = newProgram.getSourceFile(moved.insertedInto)!;
    const newList: { node: ts.Identifier | ts.PrivateIdentifier; position: number }[] = [];
    forEachDescendant(sourceFile, (node) => {
        if (!(ts.isIdentifier(node) || ts.isPrivateIdentifier(node))) return;
        const position = node.getStart(sourceFile);
        const origin = editMap.newToOld(moved.insertedInto, position);
        if (origin.isPureInsertion && origin.oldPosition === moved.insertedAt) newList.push({ node, position });
    });
    const newIndexByPosition = new Map(newList.map((entry, index) => [entry.position, index]));
    const newKey = (symbol: ts.Symbol) => {
        const declarations = symbol.declarations ?? [];
        const indices = declarations.map((declaration) =>
            declaration.getSourceFile().fileName === moved.insertedInto
                ? newIndexByPosition.get(declarationNameStart(declaration))
                : undefined,
        );
        if (declarations.length > 0 && indices.every((index) => index !== undefined))
            return indices.map((index) => `inner#${index}`).join("|");
        return symbolKey(symbol, (_, position) => position);
    };

    const movedNames = newList.filter((entry) => !(moved.skipNewName?.(entry.node.text) ?? false));
    if (movedNames.length !== oldList.length)
        return "The moved code has a different number of names than the original.";
    for (let index = 0; index < oldList.length; index++) {
        const old = oldList[index];
        const entry = movedNames[index];
        if (old.name !== entry.node.text)
            return `The moved code has \`${entry.node.text}\` where the original had \`${old.name}\`.`;
        const actual = symbolsBoundBy(newChecker, entry.node)
            .filter((symbol) => !isMember(symbol))
            .map(newKey);
        for (const symbol of old.symbols.filter((candidate) => !isMember(candidate))) {
            if (!actual.includes(oldKey(symbol)))
                return `In the moved code, \`${old.name}\` would refer to a different declaration.`;
        }
    }
    return undefined;
}

function declarationNameStart(declaration: ts.Declaration): number {
    const name = (declaration as ts.NamedDeclaration).name;
    return (name ?? declaration).getStart();
}

function isMember(symbol: ts.Symbol): boolean {
    return (symbol.flags & (ts.SymbolFlags.Property | ts.SymbolFlags.Method | ts.SymbolFlags.Accessor)) !== 0;
}

export function successResult(
    workspace: Workspace,
    edits: TextEdit[],
    commit: CommitMessage,
    warnings: Warning[] = [],
): Result {
    return {
        status: "success",
        workspaceRoot: workspace.root,
        edits: toProtocolEdits(workspace, edits),
        warnings,
        commit,
    };
}

export { bugReportSuggestion };

export function lineStart(text: string, position: number): number {
    return text.lastIndexOf("\n", position - 1) + 1;
}

/** The member with its leading comments, and its whole lines when it has them to itself. */
export function movedRange(sourceFile: ts.SourceFile, member: ts.Node) {
    const text = sourceFile.text;
    const comments = ts.getLeadingCommentRanges(text, member.getFullStart()) ?? [];
    let textStart = member.getStart(sourceFile);
    const firstComment = comments.find(
        (comment) => text.slice(lineStart(text, comment.pos), comment.pos).trim() === "",
    );
    if (firstComment) textStart = firstComment.pos;
    const start = lineStart(text, textStart);
    const indentation = text.slice(start, textStart);
    let deleteStart = textStart;
    let deleteEnd = member.end;
    const restOfLine = text.slice(
        member.end,
        !text.includes("\n", member.end) ? text.length : text.indexOf("\n", member.end),
    );
    if (indentation.trim() === "" && restOfLine.trim().startsWith("//")) {
        // The comment stays on the line, without the space that separated it from the code.
        deleteEnd += restOfLine.indexOf("//");
    }
    if (indentation.trim() === "" && restOfLine.trim() === "") {
        deleteStart = start;
        const newline = text.indexOf("\n", member.end);
        deleteEnd = newline === -1 ? text.length : newline + 1;
        const nextNewline = text.indexOf("\n", deleteEnd);
        const nextLineIsBlank = nextNewline !== -1 && text.slice(deleteEnd, nextNewline).trim() === "";
        const previousLine = text.slice(lineStart(text, Math.max(0, start - 1)), Math.max(0, start - 1)).trim();
        if (nextLineIsBlank && (previousLine === "" || previousLine.endsWith("{"))) deleteEnd = nextNewline + 1;
    }
    return { textStart, deleteStart, deleteEnd, indentation };
}

function classIndentationOf(sourceFile: ts.SourceFile, classDeclaration: ts.ClassDeclaration): string {
    const start = classDeclaration.getStart(sourceFile);
    return /^\s*/.exec(sourceFile.text.slice(lineStart(sourceFile.text, start), start))![0];
}

export function insertionInto(targetFile: ts.SourceFile, target: ts.ClassDeclaration) {
    const text = targetFile.text;
    const classIndentation = classIndentationOf(targetFile, target);
    if (target.members.length > 0) {
        const first = target.members[0];
        const firstStart = first.getStart(targetFile);
        const comments = ts.getLeadingCommentRanges(text, first.getFullStart()) ?? [];
        const anchor = comments.length > 0 ? comments[0].pos : firstStart;
        const position = lineStart(text, anchor);
        // In a class written on one line, the member goes on lines of its own right after the `{`.
        if (text.slice(position, anchor).trim() !== "") {
            const indentation = classIndentationOf(targetFile, target) + "    ";
            const afterBrace = target.members.pos;
            const alreadyThere = text[afterBrace] === " " ? 1 : 0;
            return {
                position: afterBrace,
                indentation,
                prefix: "\n" + indentation,
                suffix: "\n\n" + indentation.slice(alreadyThere),
            };
        }
        return {
            position,
            indentation: text.slice(position, anchor),
            prefix: text.slice(position, anchor),
            suffix: "\n\n",
        };
    }
    const indentation = classIndentation + "    ";
    // Not the first `{` after the name, which can be in a type argument of the base class.
    return { position: target.members.pos, indentation, prefix: "\n" + indentation, suffix: "\n" + classIndentation };
}

/** Changes the indentation of the text's lines after the first, except lines inside string or template literals. */
export function reindent(sourceFile: ts.SourceFile, start: number, end: number, from: string, to: string): string {
    const text = sourceFile.text.slice(start, end);
    if (from === to) return text;
    const literalRanges: [number, number][] = [];
    forEachDescendant(sourceFile, (node) => {
        if (node.end <= start || node.getStart(sourceFile) >= end) return;
        if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node) || ts.isTemplateLiteralToken(node)) {
            literalRanges.push([node.getStart(sourceFile) - start, node.end - start]);
        }
    });
    let result = "";
    let lineBegin = 0;
    for (const line of text.split("\n")) {
        const isInsideLiteral = literalRanges.some(([from, to]) => lineBegin > from && lineBegin < to);
        if (lineBegin > 0 && !isInsideLiteral && line.startsWith(from)) result += "\n" + to + line.slice(from.length);
        else if (lineBegin > 0) result += "\n" + line;
        else result += line;
        lineBegin += line.length + 1;
    }
    return result;
}
