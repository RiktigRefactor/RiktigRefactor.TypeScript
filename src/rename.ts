import ts from "typescript";
import { commitMessage, commitTrailer, definitionOf, qualifiedName } from "./commitMessage.js";
import { EditMap, locationOf, offsetOf, type TextEdit, toProtocolEdits } from "./edits.js";
import { isUsedByEmittedCode } from "./emittedNames.js";
import { findModuleWithoutNames } from "./moduleExports.js";
import { canBeUsedInOtherFiles, checkHasNoPlatformVariant, checkUsesAreVisible, findRefusal } from "./methodSupport.js";
import type { Position, RefusalCode, Result, Warning, WarningCode } from "./protocol.js";
import { refuse, type RefusalSite } from "./results.js";
import {
    findDirectEval,
    findDynamicMemberAccesses,
    findStringsNamingMember,
    isSubtypeByHeritage,
    runtimeProtocolNames,
    siteOf,
} from "./semantics.js";
import { findNameInManualMock, findNameInMocks } from "./moduleMocks.js";
import { findMergeWithSameName, findPossibleOverride, findTestForNewName } from "./runtimeCollisions.js";
import { findUseAsTypeWithOptionalMember, renamedMember } from "./structuralReaders.js";
import { forEachDescendant, identifierAt, isReservedWord, isValidIdentifierText } from "./syntax.js";
import { collectBoundOccurrences, describeDiagnostic, findBindingChanges, findNewDiagnostics } from "./verification.js";
import { declarationsReachableFrom, visibleOutsideWarnings } from "./visibility.js";
import { RequestError, type Workspace } from "./workspace.js";

export interface RenameRequest {
    /** Relative to the workspace root, or absolute. */
    file: string;
    position: Position;
    newName: string;
    /** Renames although code may use the old or new name by its spelling at run time, with a warning at each such use. */
    allowDynamicAccess?: boolean;
}

const memberFlags =
    ts.SymbolFlags.Property | ts.SymbolFlags.Method | ts.SymbolFlags.Accessor | ts.SymbolFlags.EnumMember;

export function rename(workspace: Workspace, request: RenameRequest): Result {
    const fileName = workspace.absolutePath(request.file);
    const text = workspace.files.get(fileName);
    if (text === undefined) throw new RequestError(`The file ${request.file} is not part of the workspace.`);
    const offset = offsetOf(text, request.position);
    if (offset === undefined)
        throw new RequestError(
            `The position ${request.position.line}:${request.position.column} is outside ${request.file}.`,
        );

    const service = workspace.createLanguageService();
    const program = service.getProgram()!;
    const checker = program.getTypeChecker();
    const sourceFile = program.getSourceFile(fileName)!;
    const cursorSite = { fileName, start: offset, end: offset };

    const identifier = identifierAt(sourceFile, offset);
    if (!identifier) return refuse(workspace, "no-symbol", "There is no identifier at the cursor.", cursorSite);
    const identifierSite = { fileName, start: identifier.getStart(sourceFile), end: identifier.end };
    const symbol = checker.getSymbolAtLocation(identifier);
    if (!symbol)
        return refuse(workspace, "no-symbol", `\`${identifier.text}\` does not resolve to a symbol.`, identifierSite);

    const definition = definitionOf(checker, identifier)!;
    const oldName = identifier.text;
    const newName = request.newName;
    const isMember = (symbol.flags & memberFlags) !== 0;
    const invalidNameReason = findInvalidNameReason(oldName, newName, isMember);
    if (invalidNameReason) return refuse(workspace, "invalid-identifier", invalidNameReason, identifierSite);

    const renameInfo = service.getRenameInfo(fileName, identifierSite.start, { allowRenameOfImportPath: false });
    if (!renameInfo.canRename)
        return refuse(workspace, "not-renameable", renameInfo.localizedErrorMessage, identifierSite);

    const found = service.findRenameLocations(fileName, identifierSite.start, false, false, {
        providePrefixAndSuffixTextForRename: true,
    });
    // The service gives a place in `typeof import()` twice when the file also has an `import()` of the module.
    const placeOf = (location: ts.RenameLocation) => `${location.fileName}#${location.textSpan.start}`;
    const locations = [...new Map(found?.map((location) => [placeOf(location), location])).values()];
    if (locations.length === 0) {
        return refuse(workspace, "no-symbol", `Found no references to \`${oldName}\`.`, identifierSite);
    }
    const renamed = renamedDeclaration(checker, symbol);
    if (renamed.some((declaration) => canBeUsedInOtherFiles(checker, declaration))) {
        const refusal = findRefusal(workspace, () => {
            for (const { fileName } of renamed.map((declaration) => declaration.getSourceFile()))
                checkHasNoPlatformVariant(workspace, fileName);
            checkUsesAreVisible({ service, program, checker }, workspace, [oldName]);
        });
        if (refusal) return refusal;
    }
    const renamedSpans = new Set(
        locations.filter(isNameReplaced).map((location) => `${location.fileName}#${location.textSpan.start}`),
    );
    const isRenamedName = (name: ts.Node) => {
        const quote = ts.isStringLiteral(name) ? 1 : 0;
        return renamedSpans.has(`${name.getSourceFile().fileName}#${name.getStart() + quote}`);
    };
    const isRenamed = (declaration: ts.Declaration) => {
        const declaredName = ts.getNameOfDeclaration(declaration);
        return declaredName !== undefined && isRenamedName(declaredName);
    };
    const ambient = findAmbientDeclaration(program, workspace, locations);
    if (ambient) {
        return refuse(
            workspace,
            "not-renameable",
            `\`${oldName}\` is only declared here; what has the name is somewhere the rename can't reach, such as a package, the environment, or a JavaScript file.`,
            siteOf(ambient.getSourceFile(), ambient),
        );
    }
    const provider = isMember && findAmbientValueWithMember(program, workspace, isRenamed);
    if (provider) {
        return refuse(
            workspace,
            "not-renameable",
            `This only declares something that exists elsewhere, such as in a JavaScript file or the environment, and that gives or takes objects with the member \`${oldName}\`; they would keep the old name.`,
            siteOf(provider.getSourceFile(), provider),
        );
    }
    const outside = locations.find((location) => !workspace.files.has(location.fileName));
    if (outside) {
        return refuse(
            workspace,
            "not-renameable",
            `\`${oldName}\` is also declared or referenced in ${outside.fileName}, which is outside the workspace.`,
            identifierSite,
        );
    }

    if (isMember && (runtimeProtocolNames.has(oldName) || runtimeProtocolNames.has(newName))) {
        return refuse(
            workspace,
            "runtime-protocol-name",
            `The runtime or a library may look up the member \`${runtimeProtocolNames.has(oldName) ? oldName : newName}\` by name, so renaming it could change behavior.`,
            identifierSite,
        );
    }
    // `await import()` calls an exported `then`.
    if (!isMember && isExported(symbol) && (oldName === "then" || newName === "then")) {
        return refuse(
            workspace,
            "runtime-protocol-name",
            "The runtime calls the export `then` of a module that `import()` loads.",
            identifierSite,
        );
    }
    const nameOfJsx = [oldName, newName].find((name) => namesThatJsxTakes.has(name));
    const isUsedNearJsx = locations.some(
        ({ fileName }) => program.getSourceFile(fileName)!.languageVariant === ts.LanguageVariant.JSX,
    );
    if (isMember && nameOfJsx && isUsedNearJsx) {
        return refuse(
            workspace,
            "runtime-protocol-name",
            `JSX gives the attribute \`${nameOfJsx}\` a meaning of its own, so a component might not get it.`,
            identifierSite,
        );
    }
    if (!isMember && symbol.flags & (ts.SymbolFlags.Value | ts.SymbolFlags.Alias)) {
        const isHidden = locations.some((location) =>
            isUsedByEmittedCode(program, program.getSourceFile(location.fileName)!, newName),
        );
        if (isHidden) {
            return refuse(
                workspace,
                "runtime-protocol-name",
                `\`${newName}\` is a name that the module system or the compiler's emitted code uses.`,
                identifierSite,
            );
        }
    }
    if (isMember) {
        const collision = findInheritedMemberCollision(program, workspace, checker, symbol, newName);
        if (collision) {
            return refuse(
                workspace,
                "conflicting-declaration",
                `A type related to the renamed member already has a member named \`${newName}\`; the renamed member could override it or be overridden by it.`,
                collision,
            );
        }
    }

    if (isMember || isExported(symbol)) {
        const member = renamedMember(oldName, newName, isRenamed);
        const otherUse = findUseAsTypeWithOptionalMember(program, workspace, member);
        if (otherUse) {
            return refuse(
                workspace,
                "structurally-related-type",
                `An object with the renamed member is used here as a type where \`${otherUse.name}\` is optional or is read through an index signature, and is not renamed, so its value could get lost or appear without a compile error.`,
                otherUse.site,
            );
        }
    }

    if (isMember) {
        const member = { oldName, newName, isRenamed };
        const override = findPossibleOverride(program, workspace, member);
        if (override) {
            return refuse(
                workspace,
                "dynamic-dispatch",
                `The base of this class is not known, as in a mixin or without types, so its member could override the one named \`${oldName}\` or \`${newName}\`, or the reverse.`,
                override,
            );
        }
        const merge = findMergeWithSameName(program, workspace, member);
        if (merge) {
            return refuse(
                workspace,
                "structurally-related-type",
                `This object with the renamed member is copied into one with something else that has the name \`${oldName}\` or \`${newName}\`, so the rename could change which value the result has.`,
                merge,
            );
        }
    }

    function findUsesByName() {
        const uses: { code: RefusalCode & WarningCode; message: string; site: RefusalSite }[] = [];
        const evalCall = findDirectEval(program, workspace, new Set(locations.map((location) => location.fileName)));
        if (evalCall) {
            uses.push({
                code: "dynamic-access-possible",
                message:
                    "A file the rename edits calls `eval` directly, which can refer to names in code the compiler can't see.",
                site: evalCall,
            });
        }
        if (isMember || isExported(symbol!)) {
            for (const access of findDynamicMemberAccesses(program, workspace, checker, [oldName, newName])) {
                uses.push({
                    code: "dynamic-access-possible",
                    message: `\`${access.name}\` is accessed on a value whose type does not say which member it is, so the rename can't tell whether it refers to the renamed member.`,
                    site: access.site,
                });
            }
        }
        if (!isMember && isExported(symbol!)) {
            const [module] = renamed
                .map((declaration) =>
                    findModuleWithoutNames(
                        { service, program, checker },
                        workspace,
                        declaration as ts.NamedDeclaration,
                    ),
                )
                .filter((node) => node !== undefined);
            if (module) {
                uses.push({
                    code: "dynamic-access-possible",
                    message: `The module that exports \`${oldName}\` is used here as a value whose type does not have the names of its exports, so the export could be read by its old name.`,
                    site: siteOf(module.getSourceFile(), module),
                });
            }
        }
        if (isMember) {
            const decorated = renamed.find(
                (declaration) => ts.canHaveDecorators(declaration) && ts.getDecorators(declaration)?.length,
            );
            if (decorated) {
                uses.push({
                    code: "string-names-symbol",
                    message: `A decorator gets the name of the member it is on, \`${oldName}\`, as text.`,
                    site: siteOf(decorated.getSourceFile(), decorated.name!),
                });
            }
            const test = findTestForNewName(program, workspace, { oldName, newName, isRenamed });
            if (test) {
                uses.push({
                    code: "string-names-symbol",
                    message: `This looks for a member named \`${newName}\`, which an object with the renamed member would start to have.`,
                    site: test,
                });
            }
            const strings = findStringsNamingMember(program, workspace, checker, oldName, renamedSpans, isRenamed);
            for (const site of strings) {
                uses.push({
                    code: "string-names-symbol",
                    message: `A string names the member \`${oldName}\` where the property name reaches the runtime as text, and the rename would not change it.`,
                    site,
                });
            }
        }
        if (isMember || isExported(symbol!)) {
            const names = [oldName, newName];
            const mocked =
                findNameInMocks(program, workspace, names, isRenamedName) ??
                renamed
                    .map((declaration) => declaration.getSourceFile().fileName)
                    .map((file) => findNameInManualMock(program, workspace, file, names))
                    .find((site) => site !== undefined);
            if (mocked) {
                uses.push({
                    code: "string-names-symbol",
                    message: `A mock of a module has the key \`${mocked.name}\`, which may stand in for the renamed symbol, and the rename would not change it.`,
                    site: mocked.site,
                });
            }
        }
        return uses;
    }

    const dynamicUses = findUsesByName();
    if (dynamicUses.length > 0 && !request.allowDynamicAccess) {
        const [first] = dynamicUses;
        return refuse(
            workspace,
            first.code,
            first.message,
            first.site,
            "`allowDynamicAccess` (`--allow-dynamic-access`) renames anyway, with a warning at each such use.",
        );
    }

    const edits: TextEdit[] = locations.map((location) => ({
        fileName: location.fileName,
        start: location.textSpan.start,
        end: location.textSpan.start + location.textSpan.length,
        newText: (location.prefixText ?? "") + newName + (location.suffixText ?? ""),
    }));
    const editMap = new EditMap(edits);
    const changedFiles = new Map<string, string>();
    for (const changed of editMap.changedFiles)
        changedFiles.set(changed, editMap.apply(changed, workspace.files.get(changed)!));
    const renamedWorkspace = workspace.withChangedFiles(changedFiles);
    const renamedProgram = renamedWorkspace.createLanguageService().getProgram()!;

    const newDiagnostics = findNewDiagnostics(workspace, renamedWorkspace, editMap, [oldName, newName]);
    if (newDiagnostics.length > 0) {
        const isDuplicate = newDiagnostics.some((diagnostic) => duplicateDeclarationCodes.has(diagnostic.code));
        return refuse(
            workspace,
            isDuplicate ? "conflicting-declaration" : "would-introduce-errors",
            `Renaming \`${oldName}\` to \`${newName}\` would introduce errors: ${newDiagnostics.map(describeDiagnostic).join("; ")}`,
            identifierSite,
        );
    }

    const bindingChanges = findBindingChanges(
        collectBoundOccurrences(program, workspace),
        renamedProgram,
        renamedWorkspace,
        editMap,
    );
    if (bindingChanges.length > 0) {
        const change = bindingChanges[0];
        return refuse(
            workspace,
            "binding-would-change",
            `After renaming \`${oldName}\` to \`${newName}\`, \`${change.name}\` would refer to a different declaration.`,
            { fileName: change.fileName, start: change.oldPosition, end: change.oldPosition + change.name.length },
        );
    }

    const fileCount = new Set(edits.map((edit) => edit.fileName)).size;
    const position = locationOf(workspace, fileName, identifierSite.start, identifierSite.start).start;
    return {
        status: "success",
        workspaceRoot: workspace.root,
        edits: toProtocolEdits(workspace, edits),
        warnings: [
            ...dynamicUses.map(({ code, message, site }) => ({
                code,
                message,
                location: locationOf(workspace, site.fileName, site.start, site.end),
            })),
            ...findStringsNamingSymbol(program, workspace, oldName),
            ...visibleOutsideWarnings(workspace, program, renamed, "its old name gone"),
        ],
        commit: commitMessage(
            `Rename \`${qualifiedName(definition)}\` -> \`${qualifiedName(definition, newName)}\``,
            "Rename",
            commitTrailer(workspace, "rename", { ...request, position }),
            { files: fileCount, references: edits.length },
        ),
    };
}

/** The declaration that is renamed; of an import, the one it names, unless the import gives it a name of its own. */
function renamedDeclaration(checker: ts.TypeChecker, symbol: ts.Symbol): ts.NamedDeclaration[] {
    if (symbol.flags & ts.SymbolFlags.Alias) {
        const target = checker.getAliasedSymbol(symbol);
        if (target.name === symbol.name) symbol = target;
    }
    return (symbol.declarations ?? []).slice(0, 1);
}

/**
 * A renamed declaration that only describes something which exists elsewhere under that name: in a `.d.ts` file, or with
 * `declare`. Types and parameters are not such, because their names do not exist at run time.
 */
function findAmbientDeclaration(
    program: ts.Program,
    workspace: Workspace,
    locations: readonly ts.RenameLocation[],
): ts.Node | undefined {
    const names = locations
        .filter(isNameReplaced)
        .map(({ fileName, textSpan }) => identifierAt(program.getSourceFile(fileName)!, textSpan.start))
        .filter((name) => name !== undefined && (name.parent as ts.NamedDeclaration).name === name) as ts.Node[];
    const member = names.find(
        ({ parent }) => (isTypeMember(parent) || ts.isEnumMember(parent)) && isAmbient(workspace, parent),
    );
    if (member) return member;
    const values = names.filter(
        ({ parent }) =>
            ts.isVariableDeclaration(parent) ||
            ts.isFunctionDeclaration(parent) ||
            ts.isClassDeclaration(parent) ||
            ts.isEnumDeclaration(parent) ||
            ts.isModuleDeclaration(parent),
    );
    return values.every(({ parent }) => isAmbient(workspace, parent)) ? values[0] : undefined;
}

/** A declared value or function of the workspace that has the renamed member somewhere in its type. */
function findAmbientValueWithMember(
    program: ts.Program,
    workspace: Workspace,
    isRenamed: (declaration: ts.Declaration) => boolean,
): ts.Node | undefined {
    const checker = program.getTypeChecker();
    for (const fileName of workspace.files.keys()) {
        const sourceFile = program.getSourceFile(fileName);
        if (!sourceFile) continue;
        let found: ts.Node | undefined;
        const visit = (node: ts.Node) => {
            const isValue =
                ts.isVariableDeclaration(node) || ts.isFunctionDeclaration(node) || ts.isClassDeclaration(node);
            if (isValue && node.name && isAmbient(workspace, node)) {
                const symbol = checker.getSymbolAtLocation(node.name);
                const reachable = symbol && declarationsReachableFrom(workspace, checker, [symbol]);
                if (reachable && [...reachable].some(isRenamed)) found ??= node.name;
            }
            // Only the top level, namespaces and variable statements hold declared values.
            const canHold =
                ts.isModuleDeclaration(node) ||
                ts.isModuleBlock(node) ||
                ts.isVariableStatement(node) ||
                ts.isVariableDeclarationList(node);
            if (canHold) ts.forEachChild(node, visit);
        };
        ts.forEachChild(sourceFile, visit);
        if (found) return found;
    }
    return undefined;
}

function isTypeMember(node: ts.Node): boolean {
    return ts.isClassElement(node) || (ts.isTypeElement(node) && !ts.isObjectLiteralElement(node));
}

/** `declare module "./order.js"` adds to the types of a module of the workspace, whose objects are the workspace's. */
function isAugmentationOfOwnModule(workspace: Workspace, node: ts.Node): boolean {
    if (!ts.isModuleDeclaration(node) || !ts.isStringLiteral(node.name) || !node.name.text.startsWith("."))
        return false;
    const augmented = workspace.resolveModule(node.name)?.resolvedFileName;
    return augmented !== undefined && workspace.files.has(augmented) && !/\.d\.[cm]?ts$/.test(augmented);
}

function isAmbient(workspace: Workspace, declaration: ts.Node): boolean {
    if (declaration.getSourceFile().isDeclarationFile) return true;
    const declared = ts.findAncestor(
        declaration,
        (node) =>
            ts.canHaveModifiers(node) &&
            (ts.getModifiers(node) ?? []).some(({ kind }) => kind === ts.SyntaxKind.DeclareKeyword) &&
            !isAugmentationOfOwnModule(workspace, node),
    );
    return declared !== undefined;
}

/** False where the edit keeps the old name for others, as in `export { newName as oldName }` and `{ oldName: newName }`. */
function isNameReplaced({ prefixText, suffixText }: ts.RenameLocation): boolean {
    return prefixText === undefined && !suffixText?.startsWith(" as ");
}

/** An exported name is a property of the module's object, which a value of type `any` can hold. */
function isExported(symbol: ts.Symbol): boolean {
    return (symbol.declarations ?? []).some(
        (declaration) =>
            ts.isExportSpecifier(declaration) ||
            (ts.getCombinedModifierFlags(declaration) & ts.ModifierFlags.Export) !== 0,
    );
}

/** A component does not get `key`, and in older versions of React `ref`; `children` can come from between the tags. */
const namesThatJsxTakes = new Set(["key", "ref", "children"]);

const duplicateDeclarationCodes = new Set([2300, 2393, 2440, 2451, 2567, 2718]);

/** Reserved words may name members (`box.class`); compile errors catch a member also declared as a parameter. */
function findInvalidNameReason(oldName: string, newName: string, isMember: boolean): string | undefined {
    const isPrivateName = oldName.startsWith("#");
    if (isPrivateName !== newName.startsWith("#")) {
        return `\`${oldName}\` is ${isPrivateName ? "" : "not "}a private name, so the new name must ${isPrivateName ? "" : "not "}start with \`#\`.`;
    }
    const bareName = isPrivateName ? newName.slice(1) : newName;
    if (!isValidIdentifierText(bareName)) return `\`${newName}\` is not a valid identifier.`;
    if (!isPrivateName && !isMember && isReservedWord(newName)) return `\`${newName}\` is a reserved word.`;
    return undefined;
}

/**
 * Renaming a member of a class or interface to a name that a base or derived type already has
 * can make one override the other without any reference changing what it binds to.
 */
function findInheritedMemberCollision(
    program: ts.Program,
    workspace: Workspace,
    checker: ts.TypeChecker,
    symbol: ts.Symbol,
    newName: string,
) {
    const containers = new Set<ts.ClassLikeDeclaration | ts.InterfaceDeclaration>();
    for (const declaration of symbol.declarations ?? []) {
        const parent = declaration.parent;
        if (ts.isClassLike(parent) || ts.isInterfaceDeclaration(parent)) containers.add(parent);
    }
    if (containers.size === 0) return undefined;
    const containerTypes = [...containers].map((container) => checker.getTypeAtLocation(container));
    for (const container of containers) {
        if (checker.getTypeAtLocation(container).getProperty(newName))
            return siteOf(container.getSourceFile(), container.name ?? container);
    }
    for (const fileName of workspace.files.keys()) {
        const sourceFile = program.getSourceFile(fileName);
        if (!sourceFile) continue;
        let found: ReturnType<typeof siteOf> | undefined;
        forEachDescendant(sourceFile, (node) => {
            if (found || !(ts.isClassLike(node) || ts.isInterfaceDeclaration(node))) return;
            const type = checker.getTypeAtLocation(node);
            if (!type.getProperty(newName)) return;
            if (containerTypes.some((containerType) => isSubtypeByHeritage(checker, type, containerType))) {
                found = siteOf(sourceFile, node.name ?? node);
            }
        });
        if (found) return found;
    }
    return undefined;
}

function findStringsNamingSymbol(program: ts.Program, workspace: Workspace, oldName: string): Warning[] {
    const warnings: Warning[] = [];
    for (const fileName of workspace.files.keys()) {
        const sourceFile = program.getSourceFile(fileName);
        if (!sourceFile) continue;
        forEachDescendant(sourceFile, (node) => {
            if (!ts.isStringLiteralLike(node) || node.text !== oldName) return;
            if (
                ts.isElementAccessExpression(node.parent) ||
                ts.isImportDeclaration(node.parent) ||
                ts.isExportDeclaration(node.parent)
            )
                return;
            warnings.push({
                code: "string-mentions-name",
                message: `This string equals the old name \`${oldName}\`; the rename does not change strings.`,
                location: locationOf(workspace, fileName, node.getStart(sourceFile), node.end),
            });
        });
    }
    return warnings;
}
