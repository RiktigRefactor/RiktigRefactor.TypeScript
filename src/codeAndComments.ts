import ts from "typescript";
import { isAboutNextToken, isReadByLanguage, toolThatReads } from "./commentReaders.js";

/** A token of the syntax tree, without the comments and whitespace before it. */
interface Token {
    start: number;
    end: number;
}

/** One comment as the compiler reads it: a block comment, one line comment, or the `#!` line. */
export interface Comment {
    start: number;
    end: number;
    text: string;
    /** The number of tokens before it. */
    tokensBefore: number;
    isReadByLanguage: boolean;
}

/** A block comment, or a run of line comments on consecutive lines that start in the same column. */
export interface WholeComment {
    start: number;
    /** After the last character that is not whitespace. */
    end: number;
    /** Counted from 0, as is `lastLine`. */
    firstLine: number;
    lastLine: number;
    isBlock: boolean;
    parts: Comment[];
}

/** What the compiler reads in a file: the code, and apart from it the comments. */
export class CodeAndComments {
    readonly sourceFile: ts.SourceFile;
    readonly text: string;
    readonly tokens: Token[] = [];
    readonly comments: Comment[] = [];
    /** The syntax tree as a list: each node with its number of children, and each token with its text. */
    readonly tree: string[] = [];
    private readonly lineStarts: readonly number[];

    /** Returns undefined for a text that the compiler does not take for tokens, comments and whitespace only. */
    static read(fileName: string, text: string): CodeAndComments | undefined {
        const file = new CodeAndComments(fileName, text);
        return file.isRead ? file : undefined;
    }

    private readonly isRead: boolean;

    private constructor(fileName: string, text: string) {
        this.text = text;
        this.sourceFile = ts.createSourceFile(fileName, text, ts.ScriptTarget.Latest, true);
        this.lineStarts = this.sourceFile.getLineStarts();
        this.isRead = this.visit(this.sourceFile) && (this.tokens.at(-1)?.end ?? 0) === text.length;
    }

    private visit(node: ts.Node): boolean {
        // The parser hangs JSDoc on the code after it, and we read it as a comment.
        const children = node.getChildren(this.sourceFile).filter((child) => !ts.isJSDoc(child));
        const flags = node.flags & ~deprecatedFlag;
        const isToken = children.length === 0 && node.kind !== ts.SyntaxKind.SyntaxList;
        let start = node.getStart(this.sourceFile);
        if (node.kind === ts.SyntaxKind.JsxText) start = node.pos;
        const text = isToken ? this.text.slice(start, node.end) : "";
        this.tree.push(`${node.kind} ${flags} ${children.length} ${text}`);
        if (!isToken) return children.every((child) => this.visit(child));
        if (start >= node.end && node.kind !== ts.SyntaxKind.EndOfFileToken) return true;
        if (node.pos !== (this.tokens.at(-1)?.end ?? 0) || !this.readComments(node.pos, start)) return false;
        this.tokens.push({ start, end: node.end });
        return true;
    }

    private readComments(from: number, to: number): boolean {
        let position = from;
        while (position < to) {
            if (whitespace.test(this.text[position])) {
                position++;
                continue;
            }
            const isShebang = this.tokens.length === 0 && this.text.startsWith("#!", position);
            let end: number;
            if (isShebang || this.text.startsWith("//", position)) {
                const line = this.lineOf(position);
                end = this.endOfLine(line);
            } else {
                const close = this.text.indexOf("*/", position + 2);
                if (!this.text.startsWith("/*", position) || close < 0) return false;
                end = close + 2;
            }
            const text = this.text.slice(position, end).trimEnd();
            const isBeforeCode = this.tokens.length === 0;
            this.comments.push({
                start: position,
                end: position + text.length,
                text,
                tokensBefore: this.tokens.length,
                isReadByLanguage: isReadByLanguage(text, { fileName: this.sourceFile.fileName, isBeforeCode }),
            });
            position = end;
        }
        return true;
    }

    get lineCount(): number {
        return this.lineStarts.length;
    }

    lineOf(position: number): number {
        return this.sourceFile.getLineAndCharacterOfPosition(position).line;
    }

    /** After the byte order mark, in the first line of a file that has one. */
    startOfLine(line: number): number {
        if (line === 0 && this.text.startsWith("\uFEFF")) return 1;
        return this.lineStarts[line];
    }

    /** Before the line break. */
    endOfLine(line: number): number {
        return this.endWithLineBreak(line) - this.lineBreakOf(line).length;
    }

    endWithLineBreak(line: number): number {
        return this.lineStarts[line + 1] ?? this.text.length;
    }

    /** Empty for the last line. */
    lineBreakOf(line: number): string {
        if (line + 1 >= this.lineCount) return "";
        const end = this.lineStarts[line + 1];
        if (this.text.slice(this.lineStarts[line], end).endsWith("\r\n")) return "\r\n";
        return this.text[end - 1];
    }

    isBlank(from: number, to: number): boolean {
        return this.text.slice(from, to).trim() === "";
    }

    isLineBlank(line: number): boolean {
        return this.isBlank(this.startOfLine(line), this.endOfLine(line));
    }

    /** Whether nothing else is on the lines of the comment. */
    isAloneOnItsLines({ start, end, firstLine, lastLine }: WholeComment): boolean {
        return this.isBlank(this.startOfLine(firstLine), start) && this.isBlank(end, this.endOfLine(lastLine));
    }

    wholeCommentAt(position: number): WholeComment | undefined {
        return this.wholeComments.find(({ start, end }) => start <= position && position < end);
    }

    get wholeComments(): WholeComment[] {
        const found: WholeComment[] = [];
        let lastColumn = 0;
        let lastKind = "";
        for (const comment of this.comments) {
            const { start, end, text } = comment;
            const firstLine = this.lineOf(start);
            const isBlock = text.startsWith("/*");
            const beforeIt = this.text.slice(this.startOfLine(firstLine), start);
            const column = [...beforeIt].length;
            const kind = this.kindOf(comment);
            const last = found.at(-1);
            const goesOn =
                last?.lastLine === firstLine - 1 &&
                kind !== "" &&
                kind === lastKind &&
                column === lastColumn &&
                beforeIt.trim() === "";
            if (goesOn) {
                last.end = end;
                last.lastLine = firstLine;
                last.parts.push(comment);
            } else {
                found.push({ start, end, firstLine, lastLine: this.lineOf(end), isBlock, parts: [comment] });
            }
            lastColumn = column;
            lastKind = kind;
        }
        return found;
    }

    /** Only comments of the same kind form a run, and those with an empty kind form none. */
    private kindOf({ text, isReadByLanguage }: Comment): string {
        const isAlwaysAlone = !text.startsWith("//") || isReadByLanguage || toolThatReads(text) !== undefined;
        if (isAlwaysAlone) return "";
        return /^\/\/\/(?!\/)/.test(text) ? "///" : "//";
    }

    /** Each comment that the language reads but those in the span, with what it applies to. */
    commentsReadByLanguageOutside(start: number, end: number): string[] {
        return this.comments
            .filter((comment) => comment.isReadByLanguage && !(comment.start >= start && comment.end <= end))
            .map((comment) => `${comment.text}\n${comment.tokensBefore}\n${this.applicationOf(comment)}`);
    }

    private applicationOf(comment: Comment): string {
        const next = this.tokens[comment.tokensBefore];
        const commentsBetween = this.comments.filter(
            ({ start, tokensBefore }) => tokensBefore === comment.tokensBefore && start > comment.start,
        );
        const hasLineBreakAfter = lineBreaks.test(this.text.slice(comment.end, next?.start));
        if (!/@ts-(?:ignore|expect-error)/.test(comment.text))
            return isAboutNextToken(comment.text) ? `${commentsBetween.length} ${String(hasLineBreakAfter)}` : "";
        // As the compiler does, from an error up: over blank lines and those that start with `//`.
        let line = this.lineOf(comment.end) + 1;
        while (line < this.lineCount && /^\s*(?:\/\/.*)?$/.test(this.text.slice(...this.spanOfLine(line)))) line++;
        if (line >= this.lineCount) return "";
        const [from, to] = this.spanOfLine(line);
        const isOnLine = ({ start }: Token) => start >= from && start <= to;
        return this.tokens.flatMap((token, index) => (isOnLine(token) ? [index] : [])).join();
    }

    private spanOfLine(line: number): [number, number] {
        return [this.startOfLine(line), this.endOfLine(line)];
    }
}

/** The parser sets it for a JSDoc `@deprecated`, which only editors show. It is not in the public type. */
const deprecatedFlag = (ts.NodeFlags as unknown as { Deprecated: number }).Deprecated;
const lineBreaks = /[\n\r\u2028\u2029]/;
/** The compiler skips three characters more than `\s` matches. */
const whitespace = /[\s\u0085\u180E\u200B]/;
