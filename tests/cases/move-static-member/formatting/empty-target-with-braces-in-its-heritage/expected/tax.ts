export class Base<T> { static k = 1; }
export class Tax extends Base<{ a: 1 }> {
    static double(n: number) {
        return n * 2;
    }
}
