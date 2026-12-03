import * as /*|*/lib from "./lib";

const total = lib.value + 2;
if (total !== 42) throw new Error(String(total));
