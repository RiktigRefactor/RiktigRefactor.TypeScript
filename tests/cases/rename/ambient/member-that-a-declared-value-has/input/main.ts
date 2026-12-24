interface Settings {
    /*|*/language: string;
}
declare const settings: Settings;
if (settings.language !== "sv") throw new Error();
