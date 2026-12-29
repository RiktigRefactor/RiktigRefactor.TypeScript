import { h } from "./h.js";
const text = (
    <p>
        a {/* b
           on two lines */} c
    </p>
);
if (String(text) !== "<p>a | c</p>") throw new Error(String(text));
