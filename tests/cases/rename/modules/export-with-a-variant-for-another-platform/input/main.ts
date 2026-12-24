import { label } from "./button";
if (label() !== "ios" && label() !== "web") throw new Error();
