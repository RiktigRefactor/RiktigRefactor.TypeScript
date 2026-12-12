export function areas(sizes: number[]): number[] {
    function square(size: number) {
        const result = /*[*/size * size/*]*/;
        return result;
    }
    return sizes.map(square);
}

if (areas([2, 3]).join() !== "4,9") throw new Error("areas");
