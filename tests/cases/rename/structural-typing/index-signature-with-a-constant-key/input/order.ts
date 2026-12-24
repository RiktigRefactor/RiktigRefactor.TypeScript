export interface Order {
    /*|*/total: number;
}
export interface Bag extends Order {
    [key: string]: number;
}
