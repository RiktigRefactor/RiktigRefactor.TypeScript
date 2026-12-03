export {};

function /*|*/join(a: string, b: string, c: string, d: string): string {
    return [a, b, c, d].join("-");
}

if (join("1", "2", "3", "4") !== "1-2-3-4") throw new Error(join("1", "2", "3", "4"));
