import /*|*/greet, * as lib from "./lib";

const total = lib.value + lib.other;
if (total !== 42) throw new Error(String(total));
