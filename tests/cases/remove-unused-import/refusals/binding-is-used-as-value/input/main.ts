import /*|*/greet from "./lib";

const total = greet().length + 40;
if (total !== 42) throw new Error(String(total));
