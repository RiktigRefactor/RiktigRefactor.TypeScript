const log: string[] = []

function install() {
    let handler: any
    handler = createHandler(handler);
    (handler as (message: string) => void)("ready")
    return log.join()
}

function createHandler(handler: any): any {
    handler = (message: string) => { log.push(message) }
    return handler;
}

if (install() !== "ready") throw new Error(install())

export {}
