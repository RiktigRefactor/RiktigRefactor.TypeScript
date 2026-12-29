// @ts-expect-error
// The type is wrong,
// and the value is right.
const total: string = 4;
if ((total as unknown) !== 4) throw new Error("wrong");
