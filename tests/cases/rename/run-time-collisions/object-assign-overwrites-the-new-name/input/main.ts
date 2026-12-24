interface PageOptions {
    /*|*/limit: number;
}
const page: PageOptions = { limit: 10 };
const box: { width: number } = Object.assign({ width: 5 }, page);
if (box.width !== 5) throw new Error();
