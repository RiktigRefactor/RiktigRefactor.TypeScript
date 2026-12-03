export {};

function Box(this: { v: number }) {
    this.v = 1;
}

function /*|*/Crate(this: { v: number }) {
    this.v = 1;
}

const crate = new (Crate as any)();
const box = new (Box as any)();
if (crate.v !== 1 || box.v !== 1) throw new Error("wrong");
