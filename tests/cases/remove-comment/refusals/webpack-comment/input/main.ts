const load = () => import(/*[*//* webpackChunkName: "path" *//*]*/ "node:path");
if (typeof load !== "function") throw new Error("wrong");
