import { shout } from "./other.js";

const GREETING = "hello";

export const greet = () => GREETING;

if (shout() !== "hello!") throw new Error(shout());
