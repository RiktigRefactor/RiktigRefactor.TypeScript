import { h } from "./h.js";
const text = <p>a{/*[*//* b *//*]*/}</p>;
if (String(text) !== "<p>a</p>") throw new Error(String(text));
