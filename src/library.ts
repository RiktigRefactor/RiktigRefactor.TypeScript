import ts from "typescript";
import type { Workspace } from "./workspace.js";
import { admitWhatMayBreak } from "./commitMessage.js";
import { checkEmittedImports } from "./emittedImports.js";
import { requiringOptIn, type ExperimentalRequest } from "./experimental.js";
import { reportLostComments } from "./lostComments.js";
import { offsetOf } from "./edits.js";
import { checkNothingIsJoined } from "./joinedCode.js";
import { changeOtherProjects } from "./otherProjects.js";
import type { Result } from "./protocol.js";
import { refuse } from "./results.js";
import {
    changeComment as changeCommentRefactoring,
    removeComment as removeCommentRefactoring,
} from "./changeComment.js";
import { extractIife as extractIifeRefactoring } from "./extractIife.js";
import { extractMethod as extractMethodRefactoring } from "./extractMethod.js";
import { extractConstant as extractConstantRefactoring } from "./extractConstant.js";
import { extractVariable as extractVariableRefactoring } from "./extractVariable.js";
import { inlineVariable as inlineVariableRefactoring } from "./inlineVariable.js";
import { removeUnusedImport as removeUnusedImportRefactoring } from "./removeUnusedImport.js";
import { introduceGuardClause as introduceGuardClauseRefactoring } from "./introduceGuardClause.js";
import { moveToModuleLevel as moveToModuleLevelRefactoring } from "./moveToModuleLevel.js";
import { removeDeadAssignment as removeDeadAssignmentRefactoring } from "./removeDeadAssignment.js";
import { replaceParameterWithValue as replaceParameterWithValueRefactoring } from "./replaceParameterWithValue.js";
import { returnFromEachBranch as returnFromEachBranchRefactoring } from "./returnFromEachBranch.js";
import { unrollLoop as unrollLoopRefactoring } from "./unrollLoop.js";
import { extractObjectFromArguments as extractObjectFromArgumentsRefactoring } from "./extractObjectFromArguments.js";
import { inlineFunction as inlineFunctionRefactoring } from "./inlineFunction.js";
import { replaceDuplicateFunction as replaceDuplicateFunctionRefactoring } from "./replaceDuplicateFunction.js";
import { convertToInstanceMethod as convertToInstanceMethodRefactoring } from "./convertToInstanceMethod.js";
import { moveToModule as moveToModuleRefactoring } from "./moveToModule.js";
import { makeMethodStatic as makeMethodStaticRefactoring } from "./makeMethodStatic.js";
import { moveStaticMember as moveStaticMemberRefactoring } from "./moveStaticMember.js";
import { rename as renameRefactoring } from "./rename.js";

type RefactoringIn<Request, Options extends unknown[]> = (
    workspace: Workspace,
    request: Request,
    ...options: Options
) => Result;

/** The refactoring as the library offers it: opted in to, with the checks that every result must pass. */
function library<Request extends object, Options extends unknown[]>(refactoring: RefactoringIn<Request, Options>) {
    return withChecks(refactoring, (project, result, newName) =>
        reportLostComments(project, checkEmittedImports(project, checkNothingIsJoined(project, result), newName)),
    );
}

/** For a refactoring that drops comments as asked, and compares the code itself. */
function libraryOfComments<Request extends object>(refactoring: RefactoringIn<Request, []>) {
    return withChecks(refactoring, (_, result) => result);
}

function withChecks<Request extends object, Options extends unknown[]>(
    refactoring: RefactoringIn<Request, Options>,
    checkCode: (project: Workspace, result: Result, newName: string | undefined) => Result,
) {
    return requiringOptIn((workspace: Workspace, requested: Request, ...options: Options) => {
        const { commitMessage, ...request } = requested as Request & ExperimentalRequest;
        const [testOptions] = options as { naive?: boolean }[];
        const runIn = (project: Workspace, request: Request): Result => {
            const result =
                refusalForSyntaxErrors(project) ??
                checkEditedFiles(project, workspace, refactoring(project, request, ...options));
            if (testOptions?.naive) return result;
            const { newName } = request as { newName?: string };
            return checkCode(project, result, newName);
        };
        const run = (request: Request): Result => {
            const result = runIn(workspace, request);
            if (testOptions?.naive) return result;
            return changeOtherProjects(workspace, result, (project, declaration) =>
                runIn(project, { ...request, ...declaration }),
            );
        };
        const result = run(request as Request);
        if (commitMessage === false || testOptions?.naive) return result;
        return admitWhatMayBreak(result, request as Request, run);
    });
}

/** Type errors don't stop a program from running; a file that does not parse can't be relied on. */
function refusalForSyntaxErrors(workspace: Workspace): Result | undefined {
    const program = workspace.createLanguageService().getProgram()!;
    for (const fileName of workspace.files.keys()) {
        const sourceFile = program.getSourceFile(fileName);
        const [error] = sourceFile ? program.getSyntacticDiagnostics(sourceFile) : [];
        if (!error) continue;
        const message = `${workspace.relativePath(fileName)} has a syntax error: ${ts.flattenDiagnosticMessageText(error.messageText, " ")}`;
        const site = { fileName, start: error.start, end: error.start + error.length };
        return refuse(workspace, "input-has-errors", message, site);
    }
    return undefined;
}

/** A file of the workspace that the request is about can be edited when that one can edit it. */
function checkEditedFiles(workspace: Workspace, requested: Workspace, result: Result): Result {
    if (result.status !== "success") return result;
    for (const edit of new Map(result.edits.map((edit) => [edit.file, edit])).values()) {
        const fileName = workspace.absolutePath(edit.file);
        const editor = requested.files.has(fileName) ? requested : workspace;
        const reason = editor.reasonNotToEdit(fileName);
        if (!reason) continue;
        const start = offsetOf(workspace.files.get(fileName)!, edit.start)!;
        const message = `The change would edit ${edit.file}, but ${reason}.`;
        return refuse(workspace, "not-renameable", message, { fileName, start, end: start });
    }
    return result;
}
export const changeComment = libraryOfComments(changeCommentRefactoring);
export const removeComment = libraryOfComments(removeCommentRefactoring);
export const extractIife = library(extractIifeRefactoring);
export const extractMethod = library(extractMethodRefactoring);
export const extractConstant = library(extractConstantRefactoring);
export const extractVariable = library(extractVariableRefactoring);
export const inlineVariable = library(inlineVariableRefactoring);
export const removeUnusedImport = library(removeUnusedImportRefactoring);
export const introduceGuardClause = library(introduceGuardClauseRefactoring);
export const moveToModuleLevel = library(moveToModuleLevelRefactoring);
export const removeDeadAssignment = library(removeDeadAssignmentRefactoring);
export const replaceParameterWithValue = library(replaceParameterWithValueRefactoring);
export const returnFromEachBranch = library(returnFromEachBranchRefactoring);
export const unrollLoop = library(unrollLoopRefactoring);
export const extractObjectFromArguments = library(extractObjectFromArgumentsRefactoring);
export const inlineFunction = library(inlineFunctionRefactoring);
export const replaceDuplicateFunction = library(replaceDuplicateFunctionRefactoring);
export const convertToInstanceMethod = library(convertToInstanceMethodRefactoring);
export const moveToModule = library(moveToModuleRefactoring);
export const makeMethodStatic = library(makeMethodStaticRefactoring);
export const moveStaticMember = library(moveStaticMemberRefactoring);
export const rename = library(renameRefactoring);
