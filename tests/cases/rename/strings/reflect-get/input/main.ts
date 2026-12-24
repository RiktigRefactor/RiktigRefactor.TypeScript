interface Dog {
    /*|*/bark: string;
}
interface Cat {
    meow: string;
}
const rex: Dog = { bark: "woof" };
const cats: Cat[] = [];
if (cats.length > 0 || Reflect.get(rex, "bark") !== "woof") throw new Error();
