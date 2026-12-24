import { Target } from "./other";

export class Source {
    static /*|*/where(): string {
        return typeof __filename;
    }
}

if (Source.where() === "" || !Target) throw new Error("where");
