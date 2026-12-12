export class Range {
    constructor(
        readonly low: number,
        readonly high: number,
    ) {}
    static clamp(value: number, low: number, high: number) {
        return clampTo(value, low, high);
    }
}

function clampTo(value: number, low: number, high: number): number {
    return Math.min(Math.max(value, low), high);
}

if (Range.clamp(5, 0, 3) !== 3 || Range.clamp(-1, 0, 3) !== 0) throw new Error("clamp");
