interface PageOptions {
    /*|*/limit: number;
}
const page: PageOptions = { limit: 10 };
const defaults = { limit: 5 };
const draw = (box: { limit: number }) => box.limit;
if (draw({ ...defaults, ...page }) !== 10) throw new Error();
