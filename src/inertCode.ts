import ts from "typescript";

/** True for statements that only declare something, so they can't call a function. */
export function runsNoCode(statement: ts.Statement): boolean {
    if (
        ts.isFunctionDeclaration(statement) ||
        ts.isInterfaceDeclaration(statement) ||
        ts.isTypeAliasDeclaration(statement) ||
        ts.isImportDeclaration(statement) ||
        ts.isExportDeclaration(statement)
    ) {
        return true;
    }
    if (ts.isVariableStatement(statement)) {
        return statement.declarationList.declarations.every(
            (declaration) => ts.isIdentifier(declaration.name) && isInertValue(declaration.initializer),
        );
    }
    return ts.isClassDeclaration(statement) && definingRunsNoCode(statement);
}

function definingRunsNoCode(classDeclaration: ts.ClassDeclaration): boolean {
    const hasDecorators = (node: ts.Node) => ts.canHaveDecorators(node) && ts.getDecorators(node) !== undefined;
    const extended = classDeclaration.heritageClauses?.find((clause) => clause.token === ts.SyntaxKind.ExtendsKeyword);
    if (hasDecorators(classDeclaration) || classDeclaration.members.some(hasDecorators)) return false;
    if (extended && !ts.isIdentifier(extended.types[0].expression)) return false;
    return classDeclaration.members.every((member) => {
        if (ts.isClassStaticBlockDeclaration(member)) return false;
        if (member.name && ts.isComputedPropertyName(member.name)) return false;
        if (ts.isFunctionLike(member) && member.parameters.some(hasDecorators)) return false;
        const isStatic = (ts.getCombinedModifierFlags(member) & ts.ModifierFlags.Static) !== 0;
        return !isStatic || !ts.isPropertyDeclaration(member) || isInertValue(member.initializer);
    });
}

function isInertValue(value: ts.Expression | undefined): boolean {
    return !value || ts.isArrowFunction(value) || ts.isFunctionExpression(value) || isConstantLiteral(value);
}

export function isConstantLiteral(expression: ts.Expression): boolean {
    if (ts.isParenthesizedExpression(expression)) return isConstantLiteral(expression.expression);
    if (ts.isPrefixUnaryExpression(expression) && expression.operator === ts.SyntaxKind.MinusToken) {
        return ts.isNumericLiteral(expression.operand);
    }
    return (
        ts.isNumericLiteral(expression) ||
        ts.isStringLiteral(expression) ||
        ts.isNoSubstitutionTemplateLiteral(expression) ||
        ts.isBigIntLiteral(expression) ||
        expression.kind === ts.SyntaxKind.TrueKeyword ||
        expression.kind === ts.SyntaxKind.FalseKeyword ||
        expression.kind === ts.SyntaxKind.NullKeyword
    );
}
