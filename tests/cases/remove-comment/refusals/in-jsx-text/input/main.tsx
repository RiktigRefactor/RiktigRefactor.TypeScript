import { h } from "./h.js";
const text = <p>http:/*[*/// not a comment/*]*/</p>;
if (String(text) !== "<p>http:// not a comment</p>") throw new Error(String(text));
