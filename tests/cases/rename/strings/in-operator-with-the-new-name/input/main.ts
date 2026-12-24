interface Dog {
    /*|*/bark: string;
}
interface Cat {
    meow: string;
}
const rex: Dog = { bark: "woof" };
const kind = (pet: Cat | Dog) => ("meow" in pet ? "cat" : "dog");
if (kind(rex) !== "dog") throw new Error();
