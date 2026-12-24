interface PageOptions {
    /*|*/limit: number;
}
const page: PageOptions = { limit: 10 };
const defaults = { width: 5 };
const draw = (box: { width: number }) => box.width;
if (draw({ ...defaults, ...page }) !== 5) throw new Error();
