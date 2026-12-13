declare const maybeGlobal: unknown;

const kind = typeof (/*[*/maybeGlobal/*]*/ as unknown);

if (kind !== "undefined" && kind !== "object") throw new Error(kind);
export {};
