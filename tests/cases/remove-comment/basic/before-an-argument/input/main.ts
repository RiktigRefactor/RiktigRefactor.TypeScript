const count = (first: number, on: boolean) => (on ? first : 0);
if (count(4, /*[*//* on *//*]*/true) !== 4) throw new Error("wrong");
