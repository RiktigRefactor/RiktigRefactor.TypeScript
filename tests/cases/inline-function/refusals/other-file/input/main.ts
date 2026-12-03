import { twice } from "./lib";
export {};

function run(): number {
    return /*|*/twice(4);
}

if (run() !== 8) throw new Error("run");
