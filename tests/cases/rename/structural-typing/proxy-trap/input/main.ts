const handler = {
    /*|*/ownKeys(): string[] {
        return ["a", "b"];
    },
    has(): boolean {
        return true;
    },
};

const proxy = new Proxy({}, handler);
if (Reflect.ownKeys(proxy).length !== 2) throw new Error("keys");
