class Builder {
    parts: string[] = [];
    add(part: string): this {
        this.parts.push(part);
        return this;
    }
    addTwice(part: string) {
        return /*[*/this.add(part).add(part).parts.length/*]*/;
    }
}

if (new Builder().addTwice("a") !== 2) throw new Error("addTwice");

export {};
