// the lib import
import { /*|*/other } from "./lib";
import { value } from "./lib";

const total = value + 2;
if (total !== 42) throw new Error(String(total));
