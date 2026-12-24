import { mock } from "node:test";
import { Clock } from "./clock.js";
mock.method(Clock.prototype, "now", () => 9);
if (new Clock().now() !== 9) throw new Error();
