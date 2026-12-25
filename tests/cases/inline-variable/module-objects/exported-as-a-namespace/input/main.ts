import { all } from "./barrel.js";

if (Object.keys(all).length !== 2) throw new Error("wrong");
