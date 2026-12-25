declare const require: any;

export const base = 1;
export let early: number | undefined;
for (const name of ["order"]) early = require("./" + name).total?.(2);
