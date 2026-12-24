class Single {
    static instance: Single | undefined;
    constructor() {
        /*[*/if (Single.instance) return Single.instance;
        Single.instance = this;/*]*/
    }
}

if (new Single() !== new Single()) throw new Error("single");

export {};
