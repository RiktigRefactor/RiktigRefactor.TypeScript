const count = (first: number, on: boolean) => (on ? first : 0);
if (count(4, true) !== 4) throw new Error("wrong");
