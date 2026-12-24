import * as clock from "./clock.js";
const c: Record<string, any> = clock.Clock;
if (c.now() !== 1) throw new Error();
