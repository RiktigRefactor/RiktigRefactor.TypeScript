import ts from "typescript";
import { commitMessage, qualifiedName } from "./commitMessage.js";
import { offsetOf, type TextEdit } from "./edits.js";
import { isConstantLiteral, runsNoCode } from "./inertCode.js";
import { isUsableBeforeItsModuleRan } from "./moduleGraph.js";
import {
    analyze,
    type Analysis,
    checkIsNotMocked,
    checkMemberIsNotOptionalElsewhere,
    insertionInto,
    movedRange,
    reindent,
    cursorTrailer,
    findReferences,
    findRelatedMemberNamed,
    memberNameText,
    nameResolvesTo,
    Refusal,
    refusalResult,
    successResult,
    symbolAtCursor,
    verifyEdits,
} from "./methodSupport.js";
import type { Position, Result } from "./protocol.js";
import type { RefactoringOptions } from "./makeMethodStatic.js";
import {
    bindsOwnArgumentsAndSuper,
    enclosingRuntimeFunction,
    findDirectEval,
    findDynamicMemberAccess,
    findStringsNamingMember,
    isSubtypeByHeritage,
    runtimeProtocolNames,
} from "./semantics.js";
import { visibleOutsideWarnings } from "./visibility.js";
import { checkFileRelativeCode } from "./callerInformation.js";
import { RequestError, type Workspace } from "./workspace.js";

export interface MoveStaticMemberRequest {
    file: string;
    position: Position;
    /** `path/to/file.ts#ClassName`, relative to the workspace root. */
    target: string;
    allowCallerInfoChanges?: boolean;
}

type MovableMember = ts.MethodDeclaration | ts.PropertyDeclaration;

export function moveStaticMember(
    workspace: Workspace,
    request: MoveStaticMemberRequest,
    options: RefactoringOptions = {},
): Result {
    const fileName = workspace.absolutePath(request.file);
    const text = workspace.files.get(fileName);
    if (text === undefined) throw new RequestError(`The file ${request.file} is not part of the workspace.`);
    const offset = offsetOf(text, request.position);
    if (offset === undefined) throw new RequestError(`The position is outside ${request.file}.`);
    const analysis = analyze(workspace);
    const naive = options.naive === true;
    try {
        const { symbol, identifier } = symbolAtCursor(analysis, workspace, fileName, offset);
        const member = symbol.valueDeclaration;
        if (!member || !isMovableMember(member)) {
            throw new Refusal(
                "not-movable",
                `\`${identifier.text}\` is not a static method or field of a class; only those can move for now.`,
                identifier,
                "To move an instance method, make it static first (make-method-static).",
            );
        }
        const source = member.parent as ts.ClassDeclaration;
        const memberName = memberNameText(member.name);
        if (memberName === undefined || ts.isPrivateIdentifier(member.name)) {
            throw new Refusal("not-movable", "A member with a computed or private (#) name can't move.", member.name);
        }
        const target = findTarget(analysis, workspace, request.target);
        if (target === source)
            throw new Refusal("target-not-found", "The target is the member's own class.", target.name);
        const targetSymbol = analysis.checker.getSymbolAtLocation(target.name!)!;
        const targetName = target.name!.text;

        if (!naive) checkMember(analysis, workspace, member, source, target, memberName);
        if (!naive)
            checkIsNotMocked(analysis, workspace, [member.getSourceFile().fileName, target.getSourceFile().fileName]);
        const callerWarnings = naive
            ? []
            : checkFileRelativeCode(
                  analysis.program,
                  workspace,
                  member,
                  target.getSourceFile(),
                  request.allowCallerInfoChanges === true,
              );
        const references = findReferences(analysis, workspace, member);
        const edits: TextEdit[] = [];
        const rewrittenQualifiers: ts.Identifier[] = [];
        for (const reference of references) {
            const qualifier = qualifierOf(analysis, reference, source, ts.isPropertyDeclaration(member), naive);
            if (!naive) {
                if (!enclosingRuntimeFunction(reference)) {
                    throw new Refusal(
                        "initialization-order",
                        "This reference runs while modules or classes are being defined, when the target class may not be defined yet.",
                        reference,
                    );
                }
                if (!nameResolvesTo(analysis.checker, reference, targetName, targetSymbol)) {
                    throw new Refusal(
                        "target-not-in-scope",
                        `\`${targetName}\` does not name the target class here.`,
                        reference,
                        `Import ${targetName} in this file first.`,
                    );
                }
            }
            const file = reference.getSourceFile();
            edits.push({
                fileName: file.fileName,
                start: qualifier.getStart(file),
                end: qualifier.end,
                newText: targetName,
            });
            rewrittenQualifiers.push(qualifier);
        }
        if (!naive) {
            checkTargetIsReadyWhenUsed(analysis, workspace, references, source, target);
        }

        const sourceFile = member.getSourceFile();
        const targetFile = target.getSourceFile();
        const moved = movedRange(sourceFile, member);
        const insertion = insertionInto(targetFile, target);
        const memberText = reindent(sourceFile, moved.textStart, member.end, moved.indentation, insertion.indentation);
        edits.push({ fileName: sourceFile.fileName, start: moved.deleteStart, end: moved.deleteEnd, newText: "" });
        edits.push({
            fileName: targetFile.fileName,
            start: insertion.position,
            end: insertion.position,
            newText: insertion.prefix + memberText + insertion.suffix,
        });

        if (!naive) {
            const qualifierPositions = new Set(
                rewrittenQualifiers.map((qualifier) => `${qualifier.getSourceFile().fileName}#${qualifier.getStart()}`),
            );
            const refusal = verifyEdits(workspace, analysis, edits, {
                expectedKeyOverride: (occurrence, candidate) => {
                    if (qualifierPositions.has(`${occurrence.fileName}#${occurrence.position}`)) return "(unchecked)";
                    if (candidate.declarations?.includes(member)) return "(unchecked)";
                    return undefined;
                },
                movedText: {
                    fileName: sourceFile.fileName,
                    oldStart: moved.deleteStart,
                    oldEnd: moved.deleteEnd,
                    insertedInto: targetFile.fileName,
                    insertedAt: insertion.position,
                },
            });
            if (refusal) return refusal;
        }
        return successResult(
            workspace,
            edits,
            commitMessage(
                `Move \`${qualifiedName(member)}\` -> \`${qualifiedName(target)}.${memberName}\``,
                "Move Static Member",
                `${cursorTrailer(workspace, "move-static-member", fileName, offset)} -> ${request.target}`,
                { files: new Set(edits.map((edit) => edit.fileName)).size, references: references.length },
            ),
            visibleOutsideWarnings(workspace, analysis.program, [member], "it in another class").concat(callerWarnings),
        );
    } catch (error) {
        if (error instanceof Refusal) return refusalResult(workspace, error);
        throw error;
    }
}

function isMovableMember(node: ts.Node): node is MovableMember {
    if (!(ts.isMethodDeclaration(node) || ts.isPropertyDeclaration(node))) return false;
    if (!ts.isClassDeclaration(node.parent) || !node.parent.name) return false;
    return (ts.getCombinedModifierFlags(node) & ts.ModifierFlags.Static) !== 0;
}

function findTarget(analysis: Analysis, workspace: Workspace, target: string): ts.ClassDeclaration {
    const [path, className] = target.split("#");
    if (!className) {
        throw new Refusal(
            "option-not-supported",
            "Moving to a module is not supported yet; name a class as `file.ts#ClassName`.",
        );
    }
    const targetFile = analysis.program.getSourceFile(workspace.absolutePath(path));
    if (!targetFile || !workspace.files.has(targetFile.fileName)) {
        throw new Refusal("target-not-found", `The target file ${path} is not in the workspace.`);
    }
    const found = targetFile.statements.find(
        (statement): statement is ts.ClassDeclaration =>
            ts.isClassDeclaration(statement) && statement.name?.text === className,
    );
    if (!found) throw new Refusal("target-not-found", `${path} declares no top-level class ${className}.`);
    return found;
}

function checkMember(
    analysis: Analysis,
    workspace: Workspace,
    member: MovableMember,
    source: ts.ClassDeclaration,
    target: ts.ClassDeclaration,
    memberName: string,
) {
    if (ts.getDecorators(member)?.length) throw new Refusal("not-movable", "The member has decorators.", member);
    if (
        ts.getCombinedModifierFlags(member) &
        (ts.ModifierFlags.Abstract | ts.ModifierFlags.Override | ts.ModifierFlags.Ambient)
    ) {
        throw new Refusal("not-movable", "The member is abstract, an override, or declared only.", member.name);
    }
    if (ts.isMethodDeclaration(member)) {
        if (!member.body) throw new Refusal("not-movable", "The method has no body.", member.name);
        if ((analysis.checker.getSymbolAtLocation(member.name)?.declarations?.length ?? 0) > 1) {
            throw new Refusal(
                "not-movable",
                "The method has overload signatures, which are not supported yet.",
                member.name,
            );
        }
    }
    if (ts.isPropertyDeclaration(member) && member.initializer && !isConstantLiteral(member.initializer)) {
        throw new Refusal(
            "initializer-has-effects",
            "The field's initializer is not a literal, so running it when the target class is defined could change behavior.",
            member.initializer,
        );
    }
    if (runtimeProtocolNames.has(memberName)) {
        throw new Refusal(
            "runtime-protocol-name",
            `The runtime or a library may look up \`${memberName}\` on a class by name.`,
            member.name,
        );
    }
    const dynamic = findDynamicMemberAccess(analysis.program, workspace, analysis.checker, [memberName]);
    if (dynamic) {
        throw new Refusal(
            "dynamic-access-possible",
            `\`${memberName}\` is accessed on a value of type \`any\` or \`unknown\`, which may be this member.`,
        );
    }
    const [textUse] = findStringsNamingMember(
        analysis.program,
        workspace,
        analysis.checker,
        memberName,
        undefined,
        (declaration) => declaration === member,
    );
    if (textUse) {
        throw new Refusal(
            "string-names-symbol",
            `A string names \`${memberName}\` where the property name reaches the runtime as text, such as with \`in\`.`,
        );
    }
    const targetType = analysis.checker.getTypeAtLocation(target);
    checkMemberIsNotOptionalElsewhere(
        analysis,
        workspace,
        memberName,
        (type) => {
            if (type.getProperty(memberName)?.declarations?.includes(member)) return true;
            const isClassObject = type.getConstructSignatures().length > 0 && type.getProperty("prototype");
            return (
                Boolean(isClassObject) &&
                type
                    .getConstructSignatures()
                    .some((signature) => isSubtypeByHeritage(analysis.checker, signature.getReturnType(), targetType))
            );
        },
        member,
    );
    if (ts.isPropertyDeclaration(member) && isMadeReadOnly(analysis, workspace, target)) {
        throw new Refusal(
            "target-is-frozen",
            "The target class is passed to `Object.freeze` or a similar function, so assigning the moved field could throw.",
            target.name,
        );
    }
    const files = new Set([member.getSourceFile().fileName, target.getSourceFile().fileName]);
    if (findDirectEval(analysis.program, workspace, files)) {
        throw new Refusal("direct-eval", "A file calls eval directly, which can see names as text.");
    }
    const visit = (node: ts.Node) => {
        if (node.kind === ts.SyntaxKind.ThisKeyword || node.kind === ts.SyntaxKind.SuperKeyword) {
            throw new Refusal(
                "this-in-static-member",
                "The member uses `this` or `super`, which is the class it was called through and could be a subclass.",
                node,
            );
        }
        if (bindsOwnArgumentsAndSuper(node) || ts.isClassLike(node)) return;
        ts.forEachChild(node, visit);
    };
    ts.forEachChild(member, visit);
    if (target.typeParameters?.length || source.typeParameters?.length) {
        throw new Refusal(
            "generic-class",
            "Moving members into or out of generic classes is not supported.",
            target.name,
        );
    }
    const existing = target.members.find(
        (candidate) => candidate.name && memberNameText(candidate.name) === memberName,
    );
    if (existing) {
        throw new Refusal(
            "conflicting-declaration",
            `${target.name!.text} already has a member named \`${memberName}\`.`,
            existing,
            "Rename one of them first.",
        );
    }
    const related = findRelatedMemberNamed(analysis, workspace, target, memberName, (candidate, targetType) => {
        return (
            isSubtypeByHeritage(analysis.checker, targetType, candidate) ||
            isSubtypeByHeritage(analysis.checker, candidate, targetType)
        );
    });
    if (related) {
        throw new Refusal(
            "conflicting-declaration",
            `A base or derived class of the target has a member named \`${memberName}\`, which the moved member would hide or be hidden by.`,
            related,
        );
    }
    const targetStatics = target.members.some(
        (candidate) =>
            ts.isClassStaticBlockDeclaration(candidate) ||
            (ts.isPropertyDeclaration(candidate) &&
                ts.getCombinedModifierFlags(candidate) & ts.ModifierFlags.Static &&
                candidate.initializer &&
                !isConstantLiteral(candidate.initializer)),
    );
    if (targetStatics) {
        throw new Refusal(
            "initializer-has-effects",
            "The target class has static initialization that isn't a literal; the moved member's position among it could matter.",
            target.name,
        );
    }
}

/** True when the class object is an argument of `Object.freeze`, `Object.seal` or `Object.preventExtensions`. */
function isMadeReadOnly({ program, checker }: Analysis, workspace: Workspace, target: ts.ClassDeclaration): boolean {
    const symbol = checker.getSymbolAtLocation(target.name!)!;
    return [...workspace.files.keys()].some((fileName) => {
        let found = false;
        const visit = (node: ts.Node) => {
            if (ts.isCallExpression(node) && ts.isPropertyAccessExpression(node.expression)) {
                const isFreezing = ["freeze", "seal", "preventExtensions"].includes(node.expression.name.text);
                if (isFreezing && node.arguments.some(isTarget)) found = true;
            }
            if (!found) ts.forEachChild(node, visit);
        };
        const sourceFile = program.getSourceFile(fileName);
        if (sourceFile) visit(sourceFile);
        return found;
    });

    function isTarget(argument: ts.Expression): boolean {
        return ts.isIdentifier(argument) && nameResolvesTo(checker, argument, argument.text, symbol);
    }
}

/** A reference in a function can run as soon as the source class is defined, so the target must be defined by then. */
function checkTargetIsReadyWhenUsed(
    analysis: Analysis,
    workspace: Workspace,
    references: readonly ts.Node[],
    source: ts.ClassDeclaration,
    target: ts.ClassDeclaration,
) {
    const targetFile = target.getSourceFile();
    const refusal = (reference: ts.Node) =>
        new Refusal(
            "initialization-order",
            "This reference could run before the target class is defined, while modules are loading.",
            reference,
        );
    if (source.getSourceFile() === targetFile) {
        const isDefinedTogether = statementsBetween(source, target).every(runsNoCode);
        if (references.length > 0 && !isDefinedTogether) throw refusal(references[0]);
        return;
    }
    const statementsBeforeTarget = targetFile.statements.slice(0, targetFile.statements.indexOf(target));
    for (const reference of references) {
        const file = reference.getSourceFile();
        if (isUsableBeforeItsModuleRan(analysis.program, workspace, file.fileName)) throw refusal(reference);
        if (file === targetFile) {
            if (!statementsBeforeTarget.every(runsNoCode)) throw refusal(reference);
        }
    }
}

/** The statements from the source to the target, or none when the target comes first. */
function statementsBetween(source: ts.ClassDeclaration, target: ts.ClassDeclaration): readonly ts.Statement[] {
    const statements = target.getSourceFile().statements;
    if (source.parent !== target.parent) return statements;
    return statements.slice(statements.indexOf(source), statements.indexOf(target) + 1);
}

/** The `Source` in `Source.member`; it must name the class itself, or for methods a subclass. */
function qualifierOf(
    analysis: Analysis,
    reference: ts.Node,
    source: ts.ClassDeclaration,
    isField: boolean,
    naive: boolean,
): ts.Identifier {
    const access = reference.parent;
    if (!ts.isPropertyAccessExpression(access) || access.name !== reference || !ts.isIdentifier(access.expression)) {
        throw new Refusal(
            "reference-not-through-class",
            "The member is referenced other than as `ClassName.member`, such as through a variable or by destructuring.",
            reference,
        );
    }
    const qualifier = access.expression;
    if (naive) return qualifier;
    let symbol = analysis.checker.getSymbolAtLocation(qualifier);
    if (symbol && symbol.flags & ts.SymbolFlags.Alias) symbol = analysis.checker.getAliasedSymbol(symbol);
    const declaration = symbol?.valueDeclaration;
    if (!declaration || !ts.isClassDeclaration(declaration)) {
        throw new Refusal(
            "reference-not-through-class",
            "The member is referenced through a value of constructor type, which may be a subclass.",
            qualifier,
        );
    }
    if (declaration !== source) {
        const isSubclass = isSubtypeByHeritage(
            analysis.checker,
            analysis.checker.getTypeAtLocation(declaration),
            analysis.checker.getTypeAtLocation(source),
        );
        if (!isSubclass || isField) {
            throw new Refusal(
                "reference-not-through-class",
                "The field is referenced through a subclass, where an assignment would create the subclass's own property.",
                qualifier,
            );
        }
    }
    return qualifier;
}
