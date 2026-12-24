import { shout } from "./other.js";

export const greet = () => /*[*/"hello"/*]*/;

if (shout() !== "hello!") throw new Error(shout());
