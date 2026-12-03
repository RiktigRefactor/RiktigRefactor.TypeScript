"use strict";
import { equal } from "./helper.js";

const SUFFIX = "!";

function suffix(text: string) {
    return text + SUFFIX;
}

equal(suffix("a"), "a!");
