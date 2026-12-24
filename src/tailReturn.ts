import ts from "typescript";
import { type ExtractionAnalysis, findAncestor, Refusal } from "./extractionAnalysis.js";
import { withSortedUnions } from "./movedCodeTypes.js";
import { enclosingRuntimeFunction, isRuntimeFunction } from "./semantics.js";
import { forEachDescendant } from "./syntax.js";

/** A selection that contains `return` and ends its function, so that the call can end it in its place. */
export interface TailReturn {
    enclosingFunction: ts.FunctionLikeDeclaration;
    /** The call is `f(...);` rather than `return f(...);`, and the new function returns nothing. */
    isBareCall: boolean;
}

/** Undefined unless the statements contain a `return` of their function and are the last ones of its body. */
export function findTailReturn(statements: readonly ts.Statement[], naive: boolean): TailReturn | undefined {
    if (!statements.some(containsOwnReturn)) return undefined;
    const enclosing = enclosingRuntimeFunction(statements[0]) as ts.FunctionLikeDeclaration | undefined;
    const body = enclosing?.body;
    if (!enclosing || !body || !ts.isBlock(body)) return undefined;
    // The naive implementation takes any selection for the tail, and always writes `return f(...)`.
    if (naive) return { enclosingFunction: enclosing, isBareCall: false };
    if (body.statements.at(-1) !== statements.at(-1) || statements[0].parent !== body) return undefined;
    const isAsyncGenerator = isAsync(enclosing) && enclosing.asteriskToken !== undefined;
    const isBareCall = ts.isConstructorDeclaration(enclosing) || ts.isSetAccessor(enclosing) || isAsyncGenerator;
    return { enclosingFunction: enclosing, isBareCall };
}

function containsOwnReturn(node: ts.Node): boolean {
    if (ts.isReturnStatement(node)) return true;
    if (isRuntimeFunction(node)) return false;
    return ts.forEachChild(node, containsOwnReturn) ?? false;
}

function isAsync(declaration: ts.FunctionLikeDeclaration): boolean {
    return (ts.getCombinedModifierFlags(declaration) & ts.ModifierFlags.Async) !== 0;
}

/**
 * The new function's return type: what the enclosing function's `return` statements take.
 * The new function is neither `async` nor a generator.
 */
export function tailReturnTypeText(analysis: ExtractionAnalysis, tail: TailReturn, at: ts.Node): string {
    if (tail.isBareCall) return "void";
    const { checker, naive } = analysis;
    const declaration = tail.enclosingFunction;
    const signature = checker.getSignatureFromDeclaration(declaration)!;
    const returnType = checker.getReturnTypeOfSignature(signature);
    const annotation = declaration.type;
    const annotationText = (node: ts.TypeNode) => {
        if (!naive) checkNamesMeanTheSame(analysis, node, at);
        return node.getText(analysis.sourceFile);
    };
    const typeArgumentOf = (name: string, index: number) => {
        if (!annotation || !ts.isTypeReferenceNode(annotation) || annotation.typeName.getText() !== name) return;
        return annotation.typeArguments?.[index];
    };
    if (isAsync(declaration)) {
        const written = typeArgumentOf("Promise", 0);
        let result: string;
        if (written) result = annotationText(written);
        else result = analysis.typeText(checker.getAwaitedType(returnType) ?? returnType, at);
        let alternative = result;
        if (/=>|\sextends\s/.test(result)) alternative = `(${result})`;
        return `${alternative} | PromiseLike<${result}>`;
    }
    if (declaration.asteriskToken) {
        const written = typeArgumentOf("Generator", 1);
        if (written) return annotationText(written);
        const resultType = generatorResultType(checker, returnType);
        if (resultType) return analysis.typeText(resultType, at);
        if (naive) return "any";
        throw new Refusal(
            "type-not-nameable",
            "The type of the value that the enclosing generator returns can't be told from its return type.",
            declaration,
        );
    }
    if (annotation) return annotationText(annotation);
    const predicate = checker.getTypePredicateOfSignature(signature);
    if (predicate) return checker.typePredicateToString(predicate, at, ts.TypeFormatFlags.NoTruncation);
    return analysis.typeText(returnType, at);
}

const typesWithAGeneratorResult = new Set(["Generator", "Iterable", "Iterator", "IterableIterator", "IteratorObject"]);

function generatorResultType(checker: ts.TypeChecker, returnType: ts.Type): ts.Type | undefined {
    if (!typesWithAGeneratorResult.has(returnType.symbol?.name)) return undefined;
    return checker.getTypeArguments(returnType as ts.TypeReference)[1];
}

/** A declaration in the function's body can hide a name of its return type from the selection. */
function checkNamesMeanTheSame(analysis: ExtractionAnalysis, annotation: ts.TypeNode, at: ts.Node) {
    const check = (node: ts.Node) => {
        let entity: ts.EntityName | undefined;
        let meaning = ts.SymbolFlags.Type;
        if (ts.isTypeReferenceNode(node)) entity = node.typeName;
        else if (ts.isTypeQueryNode(node)) {
            entity = node.exprName;
            meaning = ts.SymbolFlags.Value;
        }
        if (!entity) return;
        while (ts.isQualifiedName(entity)) {
            entity = entity.left;
            if (meaning === ts.SymbolFlags.Type) meaning = ts.SymbolFlags.Namespace;
        }
        const written = analysis.checker.getSymbolAtLocation(entity);
        const isDeclaredInTheAnnotation = written?.declarations?.every((declaration) =>
            findAncestor(declaration, (ancestor) => ancestor === annotation),
        );
        if (!written || isDeclaredInTheAnnotation) return;
        const found = analysis.checker.resolveName(entity.text, at, meaning | ts.SymbolFlags.Alias, false);
        if (found === written) return;
        throw new Refusal(
            "type-not-nameable",
            `The enclosing function's return type mentions \`${entity.text}\`, which means something else at the selection.`,
            node,
        );
    };
    check(annotation);
    forEachDescendant(annotation, check);
}

/**
 * The enclosing function's signature must stay exactly as it was: a return type that the compiler infers,
 * a type predicate included, now comes from the call.
 */
export function findSignatureChange(
    original: { checker: ts.TypeChecker; declaration: ts.FunctionLikeDeclaration },
    changed: { checker: ts.TypeChecker; sourceFile: ts.SourceFile; start: number; end: number },
): string | undefined {
    let moved: ts.SignatureDeclaration | undefined;
    forEachDescendant(changed.sourceFile, (node) => {
        const isThere = node.getStart(changed.sourceFile) === changed.start && node.end === changed.end;
        if (isThere && isRuntimeFunction(node)) moved = node as ts.SignatureDeclaration;
    });
    if (!moved) return "The enclosing function was not found after the change.";
    const describe = (checker: ts.TypeChecker, declaration: ts.SignatureDeclaration) =>
        checker.signatureToString(
            checker.getSignatureFromDeclaration(declaration)!,
            undefined,
            ts.TypeFormatFlags.NoTruncation | ts.TypeFormatFlags.WriteArrowStyleSignature,
        );
    const before = describe(original.checker, original.declaration);
    const after = describe(changed.checker, moved);
    if (withSortedUnions(before) === withSortedUnions(after)) return undefined;
    return `The enclosing function has the signature \`${before}\`, but after the change it would have \`${after}\`.`;
}
