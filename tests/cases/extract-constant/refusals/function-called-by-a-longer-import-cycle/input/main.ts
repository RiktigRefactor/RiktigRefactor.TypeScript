import { greeting } from "./middle.js";

export function greet() {
    return /*[*/"hello"/*]*/;
}

if (greeting !== "hello") throw new Error(greeting);
