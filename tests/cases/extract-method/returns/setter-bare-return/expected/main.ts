class Box {
    value = 0;
    set size(size: number) {
        Box.#extracted(this, size);
    }

    static #extracted(self: Box, size: number): void {
        if (size < 0) return;
        self.value = size;
    }
}

const box = new Box();
box.size = -1;
box.size = 2;
if (box.value !== 2) throw new Error("size");

export {};
