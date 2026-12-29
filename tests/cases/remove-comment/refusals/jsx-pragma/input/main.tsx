/*[*//** @jsx make *//*]*/
import { h } from "./h.js";
const make = (tag: string) => `${tag}!`;
const text = <p>a</p>;
if (String(text) !== "p!" || !h) throw new Error("wrong");
