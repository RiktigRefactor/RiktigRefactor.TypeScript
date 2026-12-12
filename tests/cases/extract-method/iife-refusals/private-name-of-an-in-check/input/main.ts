class Box {
    #sealed = true;
    static isBox(value: object) {
        return /*[*/#sealed/*]*/ in value;
    }
}

if (!Box.isBox(new Box())) throw new Error("isBox");

export {};
