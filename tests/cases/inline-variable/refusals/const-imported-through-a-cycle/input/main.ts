import { read } from "./reader.js";

export const limit: number = 10;
if (read()[1] === limit) throw new Error("early");
