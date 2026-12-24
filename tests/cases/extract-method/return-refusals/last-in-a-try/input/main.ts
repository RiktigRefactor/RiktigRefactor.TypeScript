function read(): string {
    try {
        /*[*/return "value";/*]*/
    } finally {
        void 0;
    }
}

if (read() !== "value") throw new Error("read");

export {};
