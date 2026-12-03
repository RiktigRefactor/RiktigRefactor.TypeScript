"use strict";
import { equal } from "./helper.js";

function suffix(text: string) {
    return text + /*[*/"!"/*]*/;
}

equal(suffix("a"), "a!");
