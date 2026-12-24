import type { Workspace } from "./workspace.js";
import { requiringOptIn } from "./experimental.js";
import { reportLostComments } from "./lostComments.js";
import type { Result } from "./protocol.js";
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

export const version = "0.0.0";

/** The refactoring as the library offers it: opted in to, and telling which comments it drops. */
function library<Request extends object, Options extends unknown[]>(
    refactoring: (workspace: Workspace, request: Request, ...options: Options) => Result,
) {
    return requiringOptIn((workspace: Workspace, request: Request, ...options: Options) =>
        reportLostComments(workspace, refactoring(workspace, request, ...options)),
    );
}
export type { ExtractIifeRequest } from "./extractIife.js";
export type { ExtractMethodRequest } from "./extractMethod.js";
export type { ExtractConstantRequest } from "./extractConstant.js";
export type { ExtractVariableRequest } from "./extractVariable.js";
export type { InlineVariableRequest } from "./inlineVariable.js";
export type { RemoveUnusedImportRequest } from "./removeUnusedImport.js";
export type { IntroduceGuardClauseRequest } from "./introduceGuardClause.js";
export type { MoveToModuleLevelRequest } from "./moveToModuleLevel.js";
export type { RemoveDeadAssignmentRequest } from "./removeDeadAssignment.js";
export type { ReplaceParameterWithValueRequest } from "./replaceParameterWithValue.js";
export type { ReturnFromEachBranchRequest } from "./returnFromEachBranch.js";
export type { UnrollLoopRequest } from "./unrollLoop.js";
export type { ExtractObjectFromArgumentsRequest } from "./extractObjectFromArguments.js";
export type { InlineFunctionRequest } from "./inlineFunction.js";
export type { ReplaceDuplicateFunctionRequest, KeepLocation } from "./replaceDuplicateFunction.js";
export type { ConvertToInstanceMethodRequest } from "./convertToInstanceMethod.js";
export type { MoveToModuleRequest } from "./moveToModule.js";
export type { MakeMethodStaticRequest } from "./makeMethodStatic.js";
export type { MoveStaticMemberRequest } from "./moveStaticMember.js";
export type { RenameRequest } from "./rename.js";
export { Workspace, defaultCompilerOptions } from "./workspace.js";
export type { ExperimentalRequest } from "./experimental.js";
export * from "./protocol.js";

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
