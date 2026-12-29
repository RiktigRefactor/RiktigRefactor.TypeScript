// The type is wrong,
// and the value is right.
// @ts-expect-error
const total: string = 4;
if ((total as unknown) !== 4) throw new Error("wrong");
