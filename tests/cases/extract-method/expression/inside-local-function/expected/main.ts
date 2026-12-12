export function areas(sizes: number[]): number[] {
    function square(size: number) {
        const result = area(size);
        return result;
    }
    return sizes.map(square);
}

function area(size: number): number {
    return size * size;
}

if (areas([2, 3]).join() !== "4,9") throw new Error("areas");
