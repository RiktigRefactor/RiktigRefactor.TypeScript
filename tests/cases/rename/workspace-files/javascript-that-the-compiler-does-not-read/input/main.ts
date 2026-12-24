// @ts-expect-error It has no declaration file.
import { doubled } from "./legacy.js";
if (doubled() !== 6) throw new Error();
