/** @jsx h */
import { h } from "./h.js";
import { View } from "./view.js";
class Page {
    static /*|*/bold() {
        return <b />;
    }
}
function run() {
    return `${View.line()} ${Page.bold()} ${<b />}`;
}
if (run() !== "v:b h:b h:b") throw new Error();
