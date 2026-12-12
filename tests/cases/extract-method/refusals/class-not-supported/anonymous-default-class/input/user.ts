import Greeter from "./main.js";

if (new Greeter().greet() !== "hi g") throw new Error("greet");
