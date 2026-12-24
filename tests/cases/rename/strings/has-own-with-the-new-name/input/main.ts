interface Dog {
    /*|*/bark: string;
}
interface Cat {
    meow: string;
}
const rex: Dog = { bark: "woof" };
const isCat = (pet: object): pet is Cat => Object.hasOwn(pet, "meow");
if (isCat(rex)) throw new Error();
