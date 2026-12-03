import { counter } from "./counter";

if (counter.touched !== 0) throw new Error(String(counter.touched));
