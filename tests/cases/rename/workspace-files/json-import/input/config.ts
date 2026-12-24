import raw from "./config.json" with { type: "json" };
export interface Config {
    /*|*/port: number;
}
export const config: Config = raw;
