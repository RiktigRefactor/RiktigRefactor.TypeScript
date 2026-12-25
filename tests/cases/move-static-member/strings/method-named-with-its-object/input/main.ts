import { Clock, show } from "./clock.js";
Object.defineProperty(Clock, "now", { value: () => 9 });
if (show() !== 9) throw new Error();
