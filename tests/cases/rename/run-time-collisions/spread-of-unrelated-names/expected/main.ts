interface PageOptions {
    width: number;
}
const page: PageOptions = { width: 10 };
const defaults = { color: "red" };
const box = { ...defaults, ...page };
if (box.width !== 10 || box.color !== "red") throw new Error();
