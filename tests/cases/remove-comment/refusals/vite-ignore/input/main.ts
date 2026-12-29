const load = () => import(/*[*//* @vite-ignore *//*]*/ "node:path");
if (typeof load !== "function") throw new Error("wrong");
