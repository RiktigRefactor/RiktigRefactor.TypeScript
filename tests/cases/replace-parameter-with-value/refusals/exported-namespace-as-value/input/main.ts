import * as greetings from "./greet.js";
const call = (module: Record<string, any>) => module["gre" + "et"]("a");
if (call(greetings) !== greetings.local) throw new Error("behavior changed");
