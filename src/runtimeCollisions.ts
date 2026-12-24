import ts from "typescript";
import { memberNameText } from "./methodSupport.js";
import { isDestructuringTarget, isReflectiveCall, isUntypedObject, siteOf } from "./semantics.js";
import { forEachDescendant } from "./syntax.js";
import type { Workspace } from "./workspace.js";

/** A rename of a member, for checks of what its names mean where the types do not relate them. */
export interface MemberRename {
    oldName: string;
    newName: string;
    isRenamed(declaration: ts.Declaration): boolean;
}

type Site = ReturnType<typeof siteOf>;

function findInWorkspace(
    program: ts.Program,
    workspace: Workspace,
    matches: (node: ts.Node) => ts.Node | undefined,
): Site | undefined {
    for (const fileName of workspace.files.keys()) {
        const sourceFile = program.getSourceFile(fileName);
        if (!sourceFile) continue;
        let found: ts.Node | undefined;
        forEachDescendant(sourceFile, (node) => {
            found ??= matches(node);
        });
        if (found) return siteOf(sourceFile, found);
    }
    return undefined;
}

const memberMergingFunctions = new Set(["assign", "merge", "extend", "defaults", "defaultsDeep", "mergeWith"]);

/**
 * Finds where an object with the renamed member is copied into one object with something else that has the old or new
 * name, as in `{ ...defaults, ...order }`. Which of the two values the result has depends on the names.
 */
export function findMergeWithSameName(
    program: ts.Program,
    workspace: Workspace,
    { oldName, newName, isRenamed }: MemberRename,
): Site | undefined {
    const checker = program.getTypeChecker();
    const names = [oldName, newName];
    const hasRenamedMember = (part: ts.Expression) =>
        propertiesNamed(checker, part, [oldName]).some((property) => property.declarations?.some(isRenamed));
    const hasOtherMember = (part: ts.Expression | ts.Declaration) => {
        if (isNamedPart(part)) {
            const name = memberNameText(ts.getNameOfDeclaration(part) as ts.PropertyName);
            return name !== undefined && names.includes(name) && !isRenamed(part);
        }
        return propertiesNamed(checker, part as ts.Expression, names).some(
            (property) => !property.declarations?.some(isRenamed),
        );
    };
    return findInWorkspace(program, workspace, (node) => {
        const parts = partsMergedBy(node);
        if (parts.length < 2) return undefined;
        const renamed = parts.find((part) => !isNamedPart(part) && hasRenamedMember(part as ts.Expression));
        return renamed && parts.some((part) => part !== renamed && hasOtherMember(part)) ? renamed : undefined;
    });
}

function isNamedPart(part: ts.Node): part is ts.ObjectLiteralElementLike | ts.JsxAttribute {
    return ts.isObjectLiteralElementLike(part) || ts.isJsxAttribute(part);
}

/** The objects and single members that the node copies into one object. */
function partsMergedBy(node: ts.Node): (ts.Expression | ts.Declaration)[] {
    if (ts.isObjectLiteralExpression(node) && !isDestructuringTarget(node))
        return node.properties.map((property) => (ts.isSpreadAssignment(property) ? property.expression : property));
    if (ts.isJsxAttributes(node))
        return node.properties.map((property) => (ts.isJsxSpreadAttribute(property) ? property.expression : property));
    if (!ts.isCallExpression(node)) return [];
    const callee = node.expression;
    let name: string | undefined;
    if (ts.isIdentifier(callee)) name = callee.text;
    else if (ts.isPropertyAccessExpression(callee)) name = callee.name.text;
    return name !== undefined && memberMergingFunctions.has(name) ? [...node.arguments] : [];
}

function propertiesNamed(checker: ts.TypeChecker, expression: ts.Expression, names: readonly string[]): ts.Symbol[] {
    const type = checker.getApparentType(checker.getTypeAtLocation(expression));
    const parts = type.isUnion() ? type.types : [type];
    return parts.flatMap((part) => names.map((name) => part.getProperty(name)).filter((found) => found !== undefined));
}

/** Finds `"newName" in object`, or a call such as `Object.hasOwn(object, "newName")`, that the renamed member can change. */
export function findTestForNewName(
    program: ts.Program,
    workspace: Workspace,
    { oldName, newName, isRenamed }: MemberRename,
): Site | undefined {
    const checker = program.getTypeChecker();
    const canHaveRenamedMember = (object: ts.Expression) => {
        const type = checker.getTypeAtLocation(object);
        if (isUntypedObject(type) || type.flags & ts.TypeFlags.NonPrimitive) return true;
        return propertiesNamed(checker, object, [oldName]).some((property) => property.declarations?.some(isRenamed));
    };
    return findInWorkspace(program, workspace, (node) => {
        if (!ts.isStringLiteralLike(node) || node.text !== newName) return undefined;
        const { parent } = node;
        let objects: ts.Expression[] = [];
        if (ts.isBinaryExpression(parent) && parent.operatorToken.kind === ts.SyntaxKind.InKeyword)
            objects = [parent.right];
        else if (ts.isCallExpression(parent) && isReflectiveCall(parent)) {
            objects = parent.arguments.filter((argument) => argument !== node);
            // `order.hasOwnProperty("total")`
            if (objects.length === 0) objects = [(parent.expression as ts.PropertyAccessExpression).expression];
        }
        return objects.some(canHaveRenamedMember) ? node : undefined;
    });
}

/**
 * Finds a class member that can override the renamed one, or be overridden by it, although the types do not relate them:
 * the base of a mixin is whatever class it is applied to, and a base without types can have any member.
 */
export function findPossibleOverride(
    program: ts.Program,
    workspace: Workspace,
    { oldName, newName, isRenamed }: MemberRename,
): Site | undefined {
    const checker = program.getTypeChecker();
    const isMixin = (node: ts.ClassLikeDeclaration) => kindOfBase(checker, node) === "type-parameter";
    const renamedInMixin: ts.ClassElement[] = [];
    const others: { member: ts.ClassElement; isInMixin: boolean }[] = [];
    const inUntyped = findInWorkspace(program, workspace, (node) => {
        if (!ts.isClassLike(node)) return undefined;
        for (const member of node.members) {
            const name = member.name && memberNameText(member.name);
            if (name === undefined || ts.isPrivateIdentifier(member.name!)) continue;
            if (name === oldName && isRenamed(member)) {
                if (kindOfBase(checker, node) === "untyped") return member.name;
                if (isMixin(node)) renamedInMixin.push(member);
            } else if (name === oldName || name === newName) others.push({ member, isInMixin: isMixin(node) });
        }
        return undefined;
    });
    if (inUntyped) return inUntyped;
    const other = others.find(({ isInMixin }) => isInMixin || renamedInMixin.length > 0);
    return other && siteOf(other.member.getSourceFile(), other.member.name!);
}

function kindOfBase(
    checker: ts.TypeChecker,
    node: ts.ClassLikeDeclaration,
    seen = new Set<ts.Node>(),
): "known" | "untyped" | "type-parameter" {
    const base = node.heritageClauses?.find((clause) => clause.token === ts.SyntaxKind.ExtendsKeyword)?.types[0];
    if (!base || seen.has(node)) return "known";
    seen.add(node);
    const type = checker.getTypeAtLocation(base.expression);
    if (isUntypedObject(type)) return "untyped";
    const parts = type.isIntersection() ? type.types : [type];
    if (parts.some((part) => part.isTypeParameter())) return "type-parameter";
    let symbol = checker.getSymbolAtLocation(base.expression);
    if (symbol && symbol.flags & ts.SymbolFlags.Alias) symbol = checker.getAliasedSymbol(symbol);
    const declaration = symbol?.valueDeclaration;
    return declaration && ts.isClassLike(declaration) ? kindOfBase(checker, declaration, seen) : "known";
}
