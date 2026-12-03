import * as /*|*/everything from "./lib";
import { value, other } from "./lib";

const total = value + other;
if (total !== 42) throw new Error(String(total));
