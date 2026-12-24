import { version, type User } from "./index.js";
import { trace } from "./trace.js";
const user: User = { name: "a" };
if (version !== 1 || user.name !== "a" || trace.length > 0) throw new Error();
