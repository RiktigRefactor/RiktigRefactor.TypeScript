import { join } from "./other";

function outer() {
    function /*|*/join() {
        return "inner";
    }
    return join();
}

if (outer() !== "inner" || join() !== "other") throw new Error("wrong");
