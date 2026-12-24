import ts from "typescript";
import { isDestructuringTarget, type NamedSite, siteOf, skipParenthesesDownward, typeOfObject } from "./semantics.js";
import { memberNameText } from "./methodSupport.js";
import { forEachDescendant } from "./syntax.js";
import type { Workspace } from "./workspace.js";

const maximumDepth = 8;

/** A member that an object stops or starts to have under a name, without a change to the types of its readers. */
export interface ChangedMember {
    /** The names that an object can stop or start to have. */
    names: readonly string[];
    /** True for a declaration of a member that is changed, not of another one with such a name. */
    isChanged(declaration: ts.Declaration): boolean;
    /** The names that an object of the type stops or starts to have. */
    namesChangedIn(type: ts.Type): readonly string[];
}

/** Every declaration whose name the rename replaces: an object that has it loses the old name and gets the new one. */
export function renamedMember(
    oldName: string,
    newName: string,
    isRenamed: (declaration: ts.Declaration) => boolean,
): ChangedMember {
    return {
        names: [oldName, newName],
        isChanged: isRenamed,
        namesChangedIn: (type) => (type.getProperty(oldName)?.declarations?.some(isRenamed) ? [oldName, newName] : []),
    };
}

/**
 * An object can be used as another type with an optional property of a name that it loses or gets,
 * or as one that code reads by that name through an index signature, such as `Record<string, number>`.
 * That type's readers then lose the member's value, or start to see it, without a compile error.
 * Finds an expression where an object with the changed member is used as such a type, also inside another object.
 */
export function findUseAsTypeWithOptionalMember(
    program: ts.Program,
    workspace: Workspace,
    member: ChangedMember,
): NamedSite | undefined {
    const checker = program.getTypeChecker();
    const readThroughIndex = namesReadThroughIndexSignature(program, workspace, checker, member.names);
    if (readThroughIndex.size === 0 && !isNameOfAnotherMember(program, member)) return undefined;
    const flow = new FlowOfMember(program, checker, member, readThroughIndex);
    for (const fileName of workspace.files.keys()) {
        const sourceFile = program.getSourceFile(fileName);
        if (!sourceFile) continue;
        let found: NamedSite | undefined;
        forEachDescendant(sourceFile, (node) => {
            if (found) return;
            for (const [source, target] of typesThatMeetAt(checker, node)) {
                const name = flow.hiddenName(source, target, 0);
                if (name !== undefined) found = { name, site: siteOf(sourceFile, node) };
            }
        });
        if (found) return found;
    }
    return undefined;
}

/** The names, of those given, by which some code reads an object that only has an index signature for them. */
function namesReadThroughIndexSignature(
    program: ts.Program,
    workspace: Workspace,
    checker: ts.TypeChecker,
    names: readonly string[],
): ReadonlySet<string> {
    const read = new Set<string>();
    for (const fileName of workspace.files.keys()) {
        const sourceFile = program.getSourceFile(fileName);
        if (!sourceFile || !names.some((name) => sourceFile.text.includes(name))) continue;
        forEachDescendant(sourceFile, (node) => {
            for (const { name, object } of membersReadAt(checker, node)) {
                if (!names.includes(name) || read.has(name)) continue;
                const type = checker.getApparentType(checker.getNonNullableType(object));
                const parts = type.isUnion() ? type.types : [type];
                if (parts.some((part) => !part.getProperty(name) && part.getStringIndexType())) read.add(name);
            }
        });
    }
    return read;
}

/** The members that the node takes from an object by a name that is known, and the object's type. */
function membersReadAt(checker: ts.TypeChecker, node: ts.Node): { name: string; object: ts.Type }[] {
    if (ts.isPropertyAccessExpression(node))
        return [{ name: node.name.text, object: checker.getTypeAtLocation(node.expression) }];
    if (ts.isElementAccessExpression(node)) {
        const object = checker.getTypeAtLocation(node.expression);
        return literalTexts(checker.getTypeAtLocation(node.argumentExpression)).map((name) => ({ name, object }));
    }
    const isInTest = ts.isBinaryExpression(node) && node.operatorToken.kind === ts.SyntaxKind.InKeyword;
    if (isInTest) {
        const object = checker.getTypeAtLocation(node.right);
        return literalTexts(checker.getTypeAtLocation(node.left)).map((name) => ({ name, object }));
    }
    let keys: (ts.Node | undefined)[];
    if (ts.isObjectBindingPattern(node)) keys = node.elements.map(({ propertyName, name }) => propertyName ?? name);
    else if (ts.isObjectLiteralExpression(node) && isDestructuringTarget(node))
        keys = node.properties.map((property) => property.name);
    else return [];
    const object = typeOfObject(checker, node);
    if (!object) return [];
    return keys
        .map((key) => key && memberNameText(key as ts.PropertyName))
        .filter((name) => name !== undefined)
        .map((name) => ({ name, object }));
}

function literalTexts(type: ts.Type): string[] {
    const parts = type.isUnion() ? type.types : [type];
    return parts.filter((part) => part.isStringLiteral()).map((part) => part.value);
}

/** Pairs of the type that a value or a type argument has here, and the type that it is used as. */
function typesThatMeetAt(checker: ts.TypeChecker, node: ts.Node): [source: ts.Type, target: ts.Type][] {
    const result: [ts.Type, ts.Type][] = [];
    if (ts.isExpression(node)) {
        const usedAs = checker.getContextualType(node);
        if (usedAs) {
            result.push([checker.getTypeAtLocation(node), usedAs]);
            // `order as object` still is the order.
            const asserted = skipParenthesesDownward(node);
            if (asserted !== node) result.push([checker.getTypeAtLocation(asserted), usedAs]);
        }
    }
    // The contextual type of an argument has the inferred type arguments; the function's body sees their constraints.
    const declaration = ts.isCallLikeExpression(node) ? checker.getResolvedSignature(node)?.declaration : undefined;
    if (declaration && !ts.isJSDocSignature(declaration)) {
        const typeParameters = declaration.typeParameters ?? typeParametersOfClass(declaration);
        const signature = typeParameters && checker.getSignatureFromDeclaration(declaration);
        const passed = ts.isCallExpression(node) || ts.isNewExpression(node) ? (node.arguments ?? []) : [];
        for (const [index, argument] of passed.entries()) {
            const parameter = signature?.getParameters()[index];
            if (parameter) result.push([checker.getTypeAtLocation(argument), checker.getTypeOfSymbol(parameter)]);
        }
    }
    const typeArguments = (node as { typeArguments?: ts.NodeArray<ts.TypeNode> }).typeArguments ?? [];
    if (typeArguments.length > 0) {
        const parameters = declaration?.typeParameters ?? typeParametersNamedBy(checker, node);
        for (const [index, argument] of typeArguments.entries()) {
            const constraint = parameters?.[index]?.constraint;
            if (constraint) result.push([checker.getTypeAtLocation(argument), checker.getTypeAtLocation(constraint)]);
        }
    }
    return result;
}

type TypeParameters = ts.NodeArray<ts.TypeParameterDeclaration> | undefined;

function typeParametersOfClass(declaration: ts.SignatureDeclaration): TypeParameters {
    return ts.isConstructorDeclaration(declaration) ? declaration.parent.typeParameters : undefined;
}

function typeParametersNamedBy(checker: ts.TypeChecker, node: ts.Node): TypeParameters {
    let name: ts.Node | undefined;
    if (ts.isTypeReferenceNode(node)) name = node.typeName;
    else if (ts.isExpressionWithTypeArguments(node) || ts.isNewExpression(node)) name = node.expression;
    let symbol = name && checker.getSymbolAtLocation(name);
    if (symbol && symbol.flags & ts.SymbolFlags.Alias) symbol = checker.getAliasedSymbol(symbol);
    const generic = symbol?.declarations?.find(
        (declaration) =>
            ts.isClassLike(declaration) ||
            ts.isInterfaceDeclaration(declaration) ||
            ts.isTypeAliasDeclaration(declaration),
    );
    return (generic as ts.ClassLikeDeclaration | undefined)?.typeParameters;
}

/** A quick look at the names only, which spares most renames the search through every expression. */
function isNameOfAnotherMember(program: ts.Program, member: ChangedMember): boolean {
    const { names } = member;
    return program.getSourceFiles().some((sourceFile) => {
        if (!names.some((name) => sourceFile.text.includes(name))) return false;
        let found = false;
        forEachDescendant(sourceFile, (node) => {
            if (found || !(ts.isTypeElement(node) || ts.isClassElement(node) || ts.isObjectLiteralElement(node)))
                return;
            const name = node.name && memberNameText(node.name as ts.PropertyName);
            if (name !== undefined && names.includes(name) && !member.isChanged(node)) found = true;
        });
        return found;
    });
}

class FlowOfMember {
    private readonly visited = new Map<ts.Type, Set<ts.Type>>();

    constructor(
        private readonly program: ts.Program,
        private readonly checker: ts.TypeChecker,
        private readonly member: ChangedMember,
        private readonly readThroughIndex: ReadonlySet<string>,
    ) {}

    /** The optional member of the target type that an object of the source type would stop or start to provide. */
    hiddenName(source: ts.Type, target: ts.Type, depth: number): string | undefined {
        if (source === target || depth > maximumDepth || this.isVisited(source, target)) return undefined;
        for (const sourcePart of this.partsOf(source)) {
            for (const targetPart of this.partsOf(target)) {
                if (sourcePart === targetPart) continue;
                const name = this.hiddenNameOfObject(sourcePart, targetPart, depth);
                if (name !== undefined) return name;
            }
        }
        return undefined;
    }

    private hiddenNameOfObject(source: ts.Type, target: ts.Type, depth: number): string | undefined {
        const typeArguments = this.typeArgumentsOfSameGeneric(source, target);
        if (typeArguments) {
            for (const [ofSource, ofTarget] of typeArguments) {
                const name =
                    this.hiddenName(ofSource, ofTarget, depth + 1) ?? this.hiddenName(ofTarget, ofSource, depth + 1);
                if (name !== undefined) return name;
            }
            return undefined;
        }
        const changedNames = this.member.namesChangedIn(source);
        if (this.hasIndexSignatureOfWorkspace(target)) {
            const read = changedNames.find((name) => this.readThroughIndex.has(name) && !target.getProperty(name));
            if (read !== undefined) return read;
        }
        // `getProperty` does not find a member named by a symbol, such as `Symbol.iterator`.
        const providedByName = new Map(source.getProperties().map((property) => [property.escapedName, property]));
        for (const property of this.checker.getPropertiesOfType(target)) {
            const provided = providedByName.get(property.escapedName);
            if (provided === property) continue;
            const isAffected = changedNames.includes(property.name) && (!provided || this.isChanged(provided));
            const isOptional = (property.flags & ts.SymbolFlags.Optional) !== 0;
            if (isAffected && isOptional && !this.isChanged(property)) return property.name;
            if (!provided) continue;
            const name = this.hiddenName(
                this.checker.getTypeOfSymbol(provided),
                this.checker.getTypeOfSymbol(property),
                depth + 1,
            );
            if (name !== undefined) return name;
        }
        return this.hiddenNameInElements(source, target, depth) ?? this.hiddenNameInCalls(source, target, depth);
    }

    private hiddenNameInElements(source: ts.Type, target: ts.Type, depth: number): string | undefined {
        for (const kind of [ts.IndexKind.Number, ts.IndexKind.String]) {
            const ofTarget = this.checker.getIndexTypeOfType(target, kind);
            if (!ofTarget) continue;
            const ofSource = this.checker.getIndexTypeOfType(source, kind);
            const provided = ofSource
                ? [ofSource]
                : source.getProperties().map((property) => this.checker.getTypeOfSymbol(property));
            for (const element of provided) {
                const name = this.hiddenName(element, ofTarget, depth + 1);
                if (name !== undefined) return name;
            }
        }
        return undefined;
    }

    /** The caller's arguments flow into the function's parameters, and its result flows back. */
    private hiddenNameInCalls(source: ts.Type, target: ts.Type, depth: number): string | undefined {
        for (const called of target.getCallSignatures()) {
            for (const actual of source.getCallSignatures()) {
                const ofResult = this.hiddenName(actual.getReturnType(), called.getReturnType(), depth + 1);
                if (ofResult !== undefined) return ofResult;
                for (const [index, parameter] of actual.getParameters().entries()) {
                    const argument = called.getParameters()[index];
                    if (!argument) break;
                    const name = this.hiddenName(
                        this.checker.getTypeOfSymbol(argument),
                        this.checker.getTypeOfSymbol(parameter),
                        depth + 1,
                    );
                    if (name !== undefined) return name;
                }
            }
        }
        return undefined;
    }

    private typeArgumentsOfSameGeneric(source: ts.Type, target: ts.Type): [ts.Type, ts.Type][] | undefined {
        const genericOf = (type: ts.Type) => (type as ts.TypeReference).target;
        if (!genericOf(source) || genericOf(source) !== genericOf(target)) return undefined;
        const ofTarget = this.checker.getTypeArguments(target as ts.TypeReference);
        const ofSource = this.checker.getTypeArguments(source as ts.TypeReference);
        return ofSource.slice(0, ofTarget.length).map((type, index) => [type, ofTarget[index]]);
    }

    private partsOf(type: ts.Type): ts.Type[] {
        const constraint = type.isTypeParameter() ? this.checker.getBaseConstraintOfType(type) : type;
        if (!constraint) return [];
        const parts = constraint.isUnion() ? constraint.types : [constraint];
        return parts.filter((part) => part.flags & (ts.TypeFlags.Object | ts.TypeFlags.Intersection));
    }

    /** An index signature of the standard library is for functions that go over all members, such as `Object.values`. */
    private hasIndexSignatureOfWorkspace(type: ts.Type): boolean {
        const index = this.checker.getIndexInfoOfType(type, ts.IndexKind.String);
        if (!index) return false;
        const declaringFile = index.declaration?.getSourceFile();
        // `Record<string, T>` has an index signature without a declaration.
        return !declaringFile || !this.program.isSourceFileDefaultLibrary(declaringFile);
    }

    private isChanged(symbol: ts.Symbol): boolean {
        return symbol.declarations?.some((declaration) => this.member.isChanged(declaration)) ?? false;
    }

    private isVisited(source: ts.Type, target: ts.Type): boolean {
        let targets = this.visited.get(source);
        if (!targets) this.visited.set(source, (targets = new Set()));
        if (targets.has(target)) return true;
        targets.add(target);
        return false;
    }
}
