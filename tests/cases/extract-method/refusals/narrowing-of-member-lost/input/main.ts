class Person {
    nickname: string | undefined = "kit";
    size() {
        if (this.nickname === undefined) return 0;
        return /*[*/this.nickname.length/*]*/;
    }
}

if (new Person().size() !== 3) throw new Error("size");

export {};
