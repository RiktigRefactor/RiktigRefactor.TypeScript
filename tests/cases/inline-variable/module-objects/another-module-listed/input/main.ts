const path = "./other.js";
if (Object.keys(await import(path)).join() !== "one") throw new Error("wrong");
export {};
