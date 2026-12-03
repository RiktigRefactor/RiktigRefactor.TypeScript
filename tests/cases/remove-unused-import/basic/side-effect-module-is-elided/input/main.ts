import { counter } from "./counter";
import { /*|*/touch } from "./effect";

if (counter.touched !== 0) throw new Error(String(counter.touched));
