declare const maybeGlobal: unknown;

const kind = typeof /*[*/(maybeGlobal)/*]*/;

if (kind !== "undefined" && kind !== "object") throw new Error(kind);
export {};
