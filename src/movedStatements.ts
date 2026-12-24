import ts from "typescript";

/** A `using` or `await using` declaration, also with a label before it: leaving its block runs code. */
export function isUsingDeclaration(statement: ts.Statement): boolean {
    while (ts.isLabeledStatement(statement)) statement = statement.statement;
    return ts.isVariableStatement(statement) && (statement.declarationList.flags & ts.NodeFlags.Using) !== 0;
}

/** True when the block directly contains a `using` declaration. */
export function disposesOnLeaving(block: ts.Node): boolean {
    return ts.isBlock(block) && block.statements.some(isUsingDeclaration);
}
