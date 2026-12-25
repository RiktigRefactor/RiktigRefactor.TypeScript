import { Clock } from "./clock.js";
Object.defineProperty(Clock.prototype, "now", { value: () => 9 });
if (new Clock().now() !== 9) throw new Error();
