enum E {
    A = /*[*/1/*]*/,
}

if (E.A !== 1) throw new Error("E");
export {};
