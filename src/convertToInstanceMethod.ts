import ts from "typescript";
import {
    checkExportIsOnlyUsedByName,
    isExportedFromItsModule,
    localExportSpecifiers,
    removeListItems,
} from "./moduleExports.js";
import { commitMessage, commitTrailer, qualifiedName } from "./commitMessage.js";
import type { TextEdit } from "./edits.js";
import { lineIndentation, newlineOf } from "./expressionSupport.js";
import { isImportOrExportName, offsetOfCursor, refusingWith } from "./cursorSupport.js";
import {
    type Analysis,
    analyze,
    checkIsNotMocked,
    checkMemberIsNotOptionalElsewhere,
    findReferences,
    mayBeNamed,
    movedRange,
    Refusal,
    successResult,
    verifyEdits,
} from "./methodSupport.js";
import type { Position, Result } from "./protocol.js";
import { checkInstancesHaveTheMethod, checkIsInstanceOf } from "./receivers.js";
import { isAssignmentTarget, isSubtypeByHeritage, findDirectEval, runtimeProtocolNames } from "./semantics.js";
import { forEachDescendant, identifierAt } from "./syntax.js";
import { visibleOutsideWarnings } from "./visibility.js";
import type { Workspace } from "./workspace.js";

export interface ConvertToInstanceMethodRequest {
    file: string;
    /** The cursor is on the function's name, in its declaration or at a call. */
    position: Position;
    /** The first parameter, which becomes the receiver. Only the first parameter can be the receiver. */
    receiver: string;
}

export function convertToInstanceMethod(workspace: Workspace, request: ConvertToInstanceMethodRequest): Result {
    const { fileName, text, offset } = offsetOfCursor(workspace, request.file, request.position);
    const analysis = analyze(workspace);
    return refusingWith(workspace, () => {
        const sourceFile = analysis.program.getSourceFile(fileName)!;
        const identifier = identifierAt(sourceFile, offset);
        const notConvertible = (why: string, node?: ts.Node) => new Refusal("not-convertible", why, node ?? identifier);
        if (!identifier || !ts.isIdentifier(identifier)) throw notConvertible("The cursor is not on a name.");
        const symbol = analysis.checker.getSymbolAtLocation(identifier);
        const func = symbol?.valueDeclaration;
        if (
            !symbol ||
            !func ||
            !ts.isFunctionDeclaration(func) ||
            !func.body ||
            !func.name ||
            func.getSourceFile() !== sourceFile
        ) {
            throw notConvertible("The name is not a function declaration with a body in this file.");
        }
        if ((symbol.declarations ?? []).length !== 1)
            throw notConvertible("The function has overloads or merged declarations.");
        if (!ts.isSourceFile(func.parent)) throw notConvertible("The function is not at the top level of the file.");
        if (ts.getCombinedModifierFlags(func) & ts.ModifierFlags.Ambient || func.asteriskToken) {
            throw notConvertible("An ambient or generator function is not converted.");
        }
        const receiver = func.parameters[0];
        if (!receiver || !ts.isIdentifier(receiver.name) || receiver.name.text !== request.receiver) {
            throw notConvertible("Only the first parameter can be the receiver.", func.name);
        }
        if (
            receiver.dotDotDotToken ||
            receiver.questionToken ||
            receiver.initializer ||
            !receiver.type ||
            !ts.isTypeReferenceNode(receiver.type) ||
            receiver.type.typeArguments
        ) {
            throw notConvertible("The receiver's type is not a plain class name.", receiver);
        }
        const classSymbol = analysis.checker.getSymbolAtLocation(receiver.type.typeName);
        const classDeclaration = classSymbol?.declarations?.find(ts.isClassDeclaration);
        if (
            !classDeclaration?.name ||
            classDeclaration.getSourceFile() !== sourceFile ||
            !ts.isSourceFile(classDeclaration.parent)
        ) {
            throw notConvertible(
                "The receiver's type is not a class declared at the top level of this file.",
                receiver.type,
            );
        }
        if (classDeclaration.typeParameters?.length)
            throw new Refusal("generic-class", "The class has type parameters.", classDeclaration.name);
        if (func.typeParameters) throw notConvertible("A generic function is not converted.", func.name);
        const methodName = func.name.text;
        if (runtimeProtocolNames.has(methodName)) {
            throw new Refusal(
                "runtime-protocol-name",
                `The runtime or a library may call \`${methodName}\` on an object by name.`,
                func.name,
            );
        }
        checkNameIsFree(analysis.program, workspace, methodName, func.name);
        if (findDirectEval(analysis.program, workspace, new Set([fileName]))) {
            throw new Refusal("direct-eval", "The file calls eval directly, which can see names as text.");
        }
        const receiverSymbol = analysis.checker.getSymbolAtLocation(receiver.name)!;
        let bodyProblem: Refusal | undefined;
        const receiverUses: ts.Identifier[] = [];
        const bodyVisit = (node: ts.Node, boundary: boolean) => {
            if (bodyProblem) return;
            if (node.kind === ts.SyntaxKind.ThisKeyword && !boundary)
                bodyProblem = notConvertible("The body uses this, which would mean the receiver.", node);
            if (node.kind === ts.SyntaxKind.SuperKeyword || ts.isMetaProperty(node))
                bodyProblem = notConvertible("The body uses super or new.target.", node);
            if (ts.isIdentifier(node) && node.text === "arguments")
                bodyProblem = new Refusal("arguments-in-body", "The body uses arguments.", node);
            const nodeSymbol =
                ts.isIdentifier(node) && ts.isShorthandPropertyAssignment(node.parent) && node.parent.name === node
                    ? analysis.checker.getShorthandAssignmentValueSymbol(node.parent)
                    : ts.isIdentifier(node)
                      ? analysis.checker.getSymbolAtLocation(node)
                      : undefined;
            if (ts.isIdentifier(node) && nodeSymbol === receiverSymbol && node !== receiver.name) {
                if (boundary)
                    bodyProblem = notConvertible(
                        "The receiver is used in a nested function or class, where this would mean something else.",
                        node,
                    );
                else if (isAssignmentTarget(node)) bodyProblem = notConvertible("The body assigns the receiver.", node);
                else if (ts.isTypeQueryNode(node.parent) || node.parent.kind === ts.SyntaxKind.TypeQuery)
                    bodyProblem = notConvertible("The receiver is used in a type query.", node);
                else receiverUses.push(node);
            }
            const nextBoundary =
                boundary ||
                ((ts.isFunctionExpression(node) ||
                    ts.isFunctionDeclaration(node) ||
                    ts.isMethodDeclaration(node) ||
                    ts.isClassLike(node) ||
                    ts.isAccessor(node) ||
                    ts.isConstructorDeclaration(node)) &&
                    node !== func);
            ts.forEachChild(node, (child) => {
                bodyVisit(child, nextBoundary);
            });
        };
        bodyVisit(func.body, false);
        if (bodyProblem) throw bodyProblem;

        const classType = analysis.checker.getTypeAtLocation(classDeclaration);
        checkMemberIsNotOptionalElsewhere(
            analysis,
            workspace,
            methodName,
            (type) => type.isClass() && isSubtypeByHeritage(analysis.checker, type, classType),
        );
        checkInstancesHaveTheMethod(analysis, workspace, classDeclaration, methodName);
        const references = findReferences(analysis, workspace, func);
        // The mock can lack the new method, and would no longer replace the function.
        checkIsNotMocked(analysis, workspace, [fileName]);
        if (isExportedFromItsModule(analysis, func)) checkExportIsOnlyUsedByName(analysis, workspace, func);
        const unexport = removeImportsAndExports(analysis, workspace, func, references);
        const edits: TextEdit[] = [...unexport.edits];
        const calls = references.filter((reference) => !isImportOrExportName(reference));
        const callFiles = new Set(calls.map((reference) => reference.getSourceFile().fileName));
        if (findDirectEval(analysis.program, workspace, callFiles)) {
            throw new Refusal("direct-eval", "A file calls eval directly, which can see names as text.");
        }
        for (const reference of calls) {
            const call = reference.parent;
            const callFile = reference.getSourceFile();
            if (callFile !== sourceFile && !ts.isExternalModule(sourceFile))
                throw new Refusal("method-used-as-value", "The global function is used in another file.", reference);
            if (
                !ts.isCallExpression(call) ||
                call.expression !== reference ||
                call.questionDotToken ||
                call.typeArguments
            ) {
                throw new Refusal(
                    "method-used-as-value",
                    "The function is used other than by a plain call.",
                    reference,
                );
            }
            const receiverArgument = call.arguments[0];
            if (!receiverArgument || ts.isSpreadElement(receiverArgument) || call.arguments.some(ts.isSpreadElement)) {
                throw new Refusal(
                    "argument-not-same-literal",
                    "A call has no receiver argument or spreads its arguments.",
                    call,
                );
            }
            checkIsInstanceOf(analysis, workspace, receiverArgument, classDeclaration);
            const needsParentheses = !(
                ts.isIdentifier(receiverArgument) ||
                receiverArgument.kind === ts.SyntaxKind.ThisKeyword ||
                ts.isCallExpression(receiverArgument) ||
                ts.isPropertyAccessExpression(receiverArgument) ||
                ts.isElementAccessExpression(receiverArgument) ||
                ts.isParenthesizedExpression(receiverArgument) ||
                (ts.isNewExpression(receiverArgument) && receiverArgument.arguments !== undefined)
            );
            const receiverStart = receiverArgument.getStart(callFile);
            edits.push({
                fileName: callFile.fileName,
                start: call.getStart(callFile),
                end: receiverStart,
                newText: needsParentheses ? "(" : "",
            });
            const afterReceiver = call.arguments.length > 1 ? call.arguments[1].getStart(callFile) : call.arguments.end;
            edits.push({
                fileName: callFile.fileName,
                start: receiverArgument.end,
                end: afterReceiver,
                newText: `${needsParentheses ? ")" : ""}.${methodName}(`,
            });
        }

        // The method: the function without its keyword and first parameter, with the receiver written as this.
        const bodyStart = func.body.getStart(sourceFile);
        const replacements = receiverUses.map((use) => ({
            start: use.getStart(sourceFile),
            end: use.end,
            newText: use.parent && ts.isShorthandPropertyAssignment(use.parent) ? `${use.text}: this` : "this",
        }));
        const literalRanges: [number, number][] = [];
        forEachDescendant(sourceFile, (node) => {
            if (
                ts.isStringLiteral(node) ||
                ts.isNoSubstitutionTemplateLiteral(node) ||
                ts.isTemplateLiteralToken(node) ||
                ts.isRegularExpressionLiteral(node)
            ) {
                literalRanges.push([node.getStart(sourceFile), node.end]);
            }
        });
        const classIndentation = lineIndentation(text, classDeclaration.getStart(sourceFile));
        const memberIndentation = classIndentation + "    ";
        const newline = newlineOf(text);
        const bodyText = rewrite(text, bodyStart, func.body.end, replacements, literalRanges, memberIndentation);
        const remainingParameters = func.parameters
            .slice(1)
            .map((parameter) => parameter.getText(sourceFile))
            .join(", ");
        const asyncPrefix = func.modifiers?.some((modifier) => modifier.kind === ts.SyntaxKind.AsyncKeyword)
            ? "async "
            : "";
        const returnType = func.type ? `: ${func.type.getText(sourceFile)}` : "";
        const methodText = `${asyncPrefix}${methodName}(${remainingParameters})${returnType} ${bodyText}`;
        const members = classDeclaration.members;
        if (members.length > 0) {
            const lastEnd = members[members.length - 1].end;
            const closingBrace = classDeclaration.end - 1;
            // A `}` on the last member's line gets a line of its own.
            const sharesLine = /^[ \t]*$/.test(text.slice(lastEnd, closingBrace));
            edits.push({
                fileName,
                start: lastEnd,
                end: sharesLine ? closingBrace : lastEnd,
                newText: `${newline}${newline}${memberIndentation}${methodText}${sharesLine ? newline + classIndentation : ""}`,
            });
        } else {
            edits.push({
                fileName,
                start: members.pos,
                end: members.pos,
                newText: `${newline}${memberIndentation}${methodText}${newline}${classIndentation}`,
            });
        }
        const range = movedRange(sourceFile, func);
        edits.push({ fileName, start: range.deleteStart, end: range.deleteEnd, newText: "" });

        const callPositions = new Set(calls.map((call) => `${call.getSourceFile().fileName}#${call.getStart()}`));
        const refusal = verifyEdits(workspace, analysis, edits, {
            expectedKeyOverride: (occurrence, candidate) => {
                if (candidate === symbol || candidate === receiverSymbol) return "(unchecked)";
                if (candidate.declarations?.some((declaration) => isInsideNode(declaration, func)))
                    return "(unchecked)";
                if (
                    occurrence.fileName === fileName &&
                    occurrence.position >= range.deleteStart &&
                    occurrence.position < range.deleteEnd
                )
                    return "(unchecked)";
                if (callPositions.has(`${occurrence.fileName}#${occurrence.position}`)) return "(unchecked)";
                if (unexport.removes(occurrence.fileName, occurrence.position)) return "(unchecked)";
                return undefined;
            },
        });
        if (refusal) return refusal;
        return successResult(
            workspace,
            edits,
            commitMessage(
                `Make Instance \`${qualifiedName(func)}\` on \`${qualifiedName(classDeclaration)}\``,
                "Convert to Instance Method",
                commitTrailer(workspace, "convert-to-instance-method", request),
            ),
            visibleOutsideWarnings(workspace, analysis.program, [func], "a method in place of the function"),
        );
    });
}

/**
 * The function stops being a value, so the `export { … }` of its file and the imports of it go. A module that was
 * loaded by such an import is still loaded by it.
 */
function removeImportsAndExports(
    analysis: Analysis,
    workspace: Workspace,
    func: ts.FunctionDeclaration,
    references: readonly ts.Node[],
) {
    const { checker } = analysis;
    const edits: TextEdit[] = [];
    const removedRanges: TextEdit[] = [];
    const exported = new Set<ts.Node>(localExportSpecifiers(analysis, func));
    for (const list of new Set([...exported].map((specifier) => specifier.parent as ts.NamedExports))) {
        const sourceFile = list.getSourceFile();
        edits.push(...removeListItems(sourceFile, list.elements, exported));
    }
    const imports = new Map<ts.ImportDeclaration, Set<ts.Node>>();
    for (const reference of references) {
        // The language service can give the whole specifier or the name in it.
        const parent =
            ts.isImportSpecifier(reference) || ts.isExportSpecifier(reference) || ts.isImportClause(reference)
                ? reference
                : reference.parent;
        if (ts.isExportSpecifier(parent)) {
            if (exported.has(parent)) continue;
            throw new Refusal("method-used-as-value", "Another module re-exports the function by name.", reference);
        }
        if (!ts.isImportSpecifier(parent) && !ts.isImportClause(parent)) continue;
        const declaration = ts.findAncestor(parent, ts.isImportDeclaration)!;
        imports.set(declaration, (imports.get(declaration) ?? new Set()).add(parent));
    }
    for (const [declaration, removed] of imports) {
        const sourceFile = declaration.getSourceFile();
        const { fileName } = sourceFile;
        const clause = declaration.importClause!;
        const named = clause.namedBindings;
        const elements = named && ts.isNamedImports(named) ? named.elements : undefined;
        const bindings: (ts.ImportClause | ts.ImportSpecifier)[] = [...(elements ?? [])];
        if (clause.name) bindings.push(clause);
        const remaining = bindings.filter((binding) => !removed.has(binding));
        const isUsedAsValue = (binding: ts.ImportClause | ts.ImportSpecifier) =>
            isUsedAsValueInItsFile(checker, binding.name!);
        const loads =
            workspace.compilerOptions.verbatimModuleSyntax === true ||
            references.some((use) => use.getSourceFile() === sourceFile && !isImportOrExportName(use)) ||
            bindings.some(isUsedAsValue);
        if (remaining.length === 0 && !(named && ts.isNamespaceImport(named))) {
            if (declaration.attributes) {
                throw new Refusal(
                    "import-would-change-load-order",
                    "The import of the function has attributes, which the tool does not rewrite.",
                    declaration,
                );
            }
            const specifier = declaration.moduleSpecifier.getText(sourceFile);
            edits.push({
                fileName,
                start: declaration.getStart(sourceFile),
                end: declaration.end,
                newText: loads ? `import ${specifier};` : "",
            });
            removedRanges.push({ fileName, start: clause.getStart(sourceFile), end: clause.end, newText: "" });
            continue;
        }
        if (loads && !remaining.some(isUsedAsValue) && workspace.compilerOptions.verbatimModuleSyntax !== true) {
            throw new Refusal(
                "import-would-change-load-order",
                "The import would be left with names used only as types, so the compiler would no longer load the module.",
                declaration,
            );
        }
        const removedDefault = removed.has(clause);
        if (removedDefault) {
            edits.push({
                fileName,
                start: clause.name!.getStart(sourceFile),
                end: named!.getStart(sourceFile),
                newText: "",
            });
        }
        if (elements?.some((element) => removed.has(element))) {
            const isNothingLeft = elements.every((element) => removed.has(element));
            if (isNothingLeft) edits.push({ fileName, start: clause.name!.end, end: named!.end, newText: "" });
            else edits.push(...removeListItems(sourceFile, elements, removed));
        }
        for (const binding of removed) {
            const name = (binding as ts.ImportSpecifier | ts.ImportClause).name!;
            const node = binding === clause ? name : binding;
            removedRanges.push({ fileName, start: node.getStart(sourceFile), end: node.end, newText: "" });
        }
    }
    const allRemoved = [...removedRanges, ...edits.filter((edit) => edit.newText === "")];
    return {
        edits,
        removes: (fileName: string, position: number) =>
            allRemoved.some((edit) => edit.fileName === fileName && position >= edit.start && position < edit.end),
    };
}

function isUsedAsValueInItsFile(checker: ts.TypeChecker, name: ts.Identifier): boolean {
    const symbol = checker.getSymbolAtLocation(name);
    let isUsed = false;
    forEachDescendant(name.getSourceFile(), (node) => {
        if (isUsed || node === name || !ts.isIdentifier(node) || ts.findAncestor(node, ts.isImportDeclaration)) return;
        const used = ts.isShorthandPropertyAssignment(node.parent)
            ? checker.getShorthandAssignmentValueSymbol(node.parent)
            : ts.isExportSpecifier(node.parent)
              ? checker.getExportSpecifierLocalTargetSymbol(node.parent)
              : checker.getSymbolAtLocation(node);
        if (used === symbol && !ts.findAncestor(node, ts.isTypeNode)) isUsed = true;
    });
    return isUsed;
}

function isInsideNode(node: ts.Node, container: ts.Node): boolean {
    for (let current: ts.Node | undefined = node; current; current = current.parent)
        if (current === container) return true;
    return false;
}

/** Applies the replacements to the text between start and end, and prefixes every line after the first, other than lines inside literals. */
function rewrite(
    text: string,
    start: number,
    end: number,
    replacements: { start: number; end: number; newText: string }[],
    literalRanges: [number, number][],
    prefix: string,
): string {
    const sorted = [...replacements].sort((a, b) => a.start - b.start);
    let result = "";
    let index = start;
    const copy = (from: number, to: number) => {
        for (let position = from; position < to; position++) {
            result += text[position];
            if (text[position] === "\n") {
                const next = position + 1;
                const insideLiteral = literalRanges.some(([from2, to2]) => next > from2 && next <= to2);
                const blank = text[next] === "\n" || text[next] === "\r";
                if (!insideLiteral && !blank && next < end) result += prefix;
            }
        }
    };
    for (const replacement of sorted) {
        copy(index, replacement.start);
        result += replacement.newText;
        index = replacement.end;
    }
    copy(index, end);
    return result;
}

function checkNameIsFree(program: ts.Program, workspace: Workspace, name: string, declarationName: ts.Node) {
    for (const fileName of workspace.files.keys()) {
        const sourceFile = program.getSourceFile(fileName);
        if (!sourceFile) continue;
        let found: ts.Node | undefined;
        forEachDescendant(sourceFile, (node) => {
            if (found) return;
            if (node === declarationName) return;
            const isMemberName =
                (ts.isMethodDeclaration(node) ||
                    ts.isPropertyDeclaration(node) ||
                    ts.isMethodSignature(node) ||
                    ts.isPropertySignature(node) ||
                    ts.isPropertyAssignment(node) ||
                    ts.isShorthandPropertyAssignment(node) ||
                    ts.isGetAccessor(node) ||
                    ts.isSetAccessor(node)) &&
                node.name !== undefined &&
                ts.isIdentifier(node.name) &&
                node.name.text === name;
            const isAccess = ts.isPropertyAccessExpression(node) && node.name.text === name;
            const isStringKey =
                ts.isElementAccessExpression(node) &&
                ts.isStringLiteralLike(node.argumentExpression) &&
                node.argumentExpression.text === name;
            const isComputedMemberName =
                ts.isClassElement(node) &&
                node.name !== undefined &&
                ts.isComputedPropertyName(node.name) &&
                mayBeNamed(program.getTypeChecker(), node.name, name);
            if (isMemberName || isComputedMemberName || isAccess || isStringKey) found = node;
        });
        if (found) {
            throw new Refusal(
                "conflicting-declaration",
                `Something named \`${name}\` is declared or accessed as a member, so the new method might clash or be confused with it.`,
                found,
            );
        }
    }
}
