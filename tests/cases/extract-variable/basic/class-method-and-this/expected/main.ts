class Box {
    constructor(private width: number, private height: number) {}
    describe() {
        const area = this.width * this.height;
        return "area " + area;
    }
}

if (new Box(2, 3).describe() !== "area 6") throw new Error("Box");
export {};
