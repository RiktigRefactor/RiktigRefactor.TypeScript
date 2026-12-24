interface PageOptions {
    /*|*/limit: number;
}
const page: PageOptions = { limit: 10 };
const defaults = { color: "red" };
const box = { ...defaults, ...page };
if (box.limit !== 10 || box.color !== "red") throw new Error();
