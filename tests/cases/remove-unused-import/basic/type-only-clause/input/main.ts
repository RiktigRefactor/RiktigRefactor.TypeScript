import type { Shape, /*|*/Unused } from "./types";

const shape: Shape = { sides: 3 };
const total = shape.sides * 14;
if (total !== 42) throw new Error(String(total));
