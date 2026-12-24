import { vi } from "./vi.js";
const fakes = { rate: () => 100 };
vi.mock("./rates", () => ({ ...fakes }));
const { price } = await import("./price.js");
if (price(1) !== 101) throw new Error();
