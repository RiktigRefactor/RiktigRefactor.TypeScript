class Box {
    value = 0;
    set size(size: number) {
        ((size: number): void => {
            if (size < 0) return;
            this.value = size;
        })(size);
    }
}

const box = new Box();
box.size = -1;
box.size = 2;
if (box.value !== 2) throw new Error("size");

export {};
