export {};

function pick(holder: any): any {
    return holder?.inner;
}

function run(): string {
    try {
        return /*|*/pick(undefined).deep;
    } catch (error) {
        return "threw";
    }
}

if (run() !== "threw") throw new Error("run");
