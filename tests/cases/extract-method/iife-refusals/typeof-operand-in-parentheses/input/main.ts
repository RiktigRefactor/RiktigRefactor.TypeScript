declare const document: { title: string } | undefined;

function pageTitle() {
    if (typeof /*[*/(document)/*]*/ === "undefined") return "none";
    return document!.title;
}

if (pageTitle() !== "none") throw new Error(pageTitle());

export {};
