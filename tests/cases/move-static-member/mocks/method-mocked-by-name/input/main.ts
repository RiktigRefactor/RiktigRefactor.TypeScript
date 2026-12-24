import { mock } from "node:test";
import { Clock, show } from "./clock.js";
mock.method(Clock, "now", () => 9);
if (show() !== 9) throw new Error();
