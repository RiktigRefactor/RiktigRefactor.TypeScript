const bag: { [key: string]: number } = { a: 1 };

delete /*[*/bag.a/*]*/;

if ("a" in bag) throw new Error("delete");
export {};
