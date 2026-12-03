class Box {
    add(/*|*/n: number) {
        return n + 1;
    }
}

if (new Box().add(1) !== 2) throw new Error("bad");
