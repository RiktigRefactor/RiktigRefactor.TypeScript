import { total } from "./sum";

if (total !== 42) throw new Error(String(total));
