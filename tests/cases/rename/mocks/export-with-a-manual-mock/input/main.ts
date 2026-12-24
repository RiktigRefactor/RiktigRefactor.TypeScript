import { rate } from "./rates.js";
if (rate() !== 100) throw new Error();
