async function* read(): AsyncGenerator<never, string, unknown> {
    /*[*/try {
        return Promise.reject(new Error("failed"));
    } catch {
        return "recovered";
    }/*]*/
}

async function main() {
    const result = await read().next();
    if (result.value !== "recovered") throw new Error("read");
}

void main();

export {};
