function fail(message: string): void {
    ((message: string): void => {
        throw new Error(message);
    })(message);
}

let caught = "";
try {
    fail("boom");
} catch (error) {
    caught = (error as Error).message;
}
if (caught !== "boom") throw new Error(caught);

export {};
