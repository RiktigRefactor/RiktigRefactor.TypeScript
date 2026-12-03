export {};

function whoAmI(prefix: string): string {
    // @ts-expect-error implicit this on purpose
    return prefix + typeof this;
}

function run(): string {
    return /*|*/whoAmI("is:");
}

const result = run();
if (result !== "is:object" && result !== "is:undefined") throw new Error("run");
