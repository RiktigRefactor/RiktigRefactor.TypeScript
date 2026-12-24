import { rate } from "./lib/tax.js";
if (rate() !== 5) throw new Error();
