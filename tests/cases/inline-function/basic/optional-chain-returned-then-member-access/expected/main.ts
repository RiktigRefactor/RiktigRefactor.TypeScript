export {};

function pick(holder: any): any {
    return holder?.inner;
}

function run(): string {
    try {
        const holder: any = undefined;
        return (holder?.inner).deep;
    } catch (error) {
        return "threw";
    }
}

if (run() !== "threw") throw new Error("run");
