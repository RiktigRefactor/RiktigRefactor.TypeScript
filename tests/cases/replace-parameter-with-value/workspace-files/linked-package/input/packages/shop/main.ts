import { pad, title } from "text";
if (title + pad("b", 8) !== "...a.......b") throw new Error();
