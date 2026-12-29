const load = () => import(/*[*//* turbopackIgnore: true *//*]*/ "node:path");
if (typeof load !== "function") throw new Error("wrong");
