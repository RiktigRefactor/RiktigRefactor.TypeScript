class Box {
    value = 0;
    set size(size: number) {
        /*[*/if (size < 0) return;
        this.value = size;/*]*/
    }
}

const box = new Box();
box.size = -1;
box.size = 2;
if (box.value !== 2) throw new Error("size");

export {};
