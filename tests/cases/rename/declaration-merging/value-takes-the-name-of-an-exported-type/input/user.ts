import { trace } from "./trace.js";
trace.push("user");
export interface User {
    name: string;
}
export const /*|*/userSchema = { parse: (user: User) => user.name };
