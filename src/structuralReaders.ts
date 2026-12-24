import ts from "typescript";
import { type NamedSite, siteOf } from "./semantics.js";
import { memberNameText } from "./methodSupport.js";
import { forEachDescendant } from "./syntax.js";
import type { Workspace } from "./workspace.js";

const maximumDepth = 8;

export interface RenamedMember {
    oldName: string;
    newName: string;
    /** True for a declaration whose name the rename changes. */
    isRenamed(declaration: ts.Declaration): boolean;
}

/**
 * An object can be used as another type with an optional property of the member's old or new name.
 * That type's readers then lose the member's value, or start to see it, without a compile error.
 * Finds an expression where an object with the renamed member is used as such a type, also inside another object.
 */
export function findUseAsTypeWithOptionalMember(
    program: ts.Program,
    workspace: Workspace,
    member: RenamedMember,
): NamedSite | undefined {
    if (!isNameOfAnotherMember(program, member)) return undefined;
    const checker = program.getTypeChecker();
    const flow = new FlowOfMember(checker, member);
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

/** Pairs of the type that a value or a type argument has here, and the type that it is used as. */
function typesThatMeetAt(checker: ts.TypeChecker, node: ts.Node): [source: ts.Type, target: ts.Type][] {
    const result: [ts.Type, ts.Type][] = [];
    if (ts.isExpression(node)) {
        const usedAs = checker.getContextualType(node);
        if (usedAs) result.push([checker.getTypeAtLocation(node), usedAs]);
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
function isNameOfAnotherMember(program: ts.Program, member: RenamedMember): boolean {
    const names = [member.oldName, member.newName];
    return program.getSourceFiles().some((sourceFile) => {
        if (!names.some((name) => sourceFile.text.includes(name))) return false;
        let found = false;
        forEachDescendant(sourceFile, (node) => {
            if (found || !(ts.isTypeElement(node) || ts.isClassElement(node) || ts.isObjectLiteralElement(node)))
                return;
            const name = node.name && memberNameText(node.name as ts.PropertyName);
            if (name !== undefined && names.includes(name) && !member.isRenamed(node)) found = true;
        });
        return found;
    });
}

class FlowOfMember {
    private readonly visited = new Map<ts.Type, Set<ts.Type>>();

    constructor(
        private readonly checker: ts.TypeChecker,
        private readonly member: RenamedMember,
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
        const { oldName, newName } = this.member;
        const providesMember = this.isRenamed(source.getProperty(oldName));
        // `getProperty` does not find a member named by a symbol, such as `Symbol.iterator`.
        const providedByName = new Map(source.getProperties().map((property) => [property.escapedName, property]));
        for (const property of this.checker.getPropertiesOfType(target)) {
            const provided = providedByName.get(property.escapedName);
            if (provided === property) continue;
            const isAffected = property.name === oldName || (property.name === newName && !provided);
            const isOptional = (property.flags & ts.SymbolFlags.Optional) !== 0;
            if (providesMember && isAffected && isOptional && !this.isRenamed(property)) return property.name;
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

    private isRenamed(symbol: ts.Symbol | undefined): boolean {
        return symbol?.declarations?.some((declaration) => this.member.isRenamed(declaration)) ?? false;
    }

    private isVisited(source: ts.Type, target: ts.Type): boolean {
        let targets = this.visited.get(source);
        if (!targets) this.visited.set(source, (targets = new Set()));
        if (targets.has(target)) return true;
        targets.add(target);
        return false;
    }
}
