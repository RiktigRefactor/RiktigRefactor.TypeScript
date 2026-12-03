import { label } from "./lib.js";

if (label("a", "!") !== "a!") throw new Error(label("a", "!"));
if (label("b", "!") !== "b!") throw new Error(label("b", "!"));
