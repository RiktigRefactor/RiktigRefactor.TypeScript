const log: string[] = []

function install() {
    let handler: any
    /*[*/handler = (message: string) => { log.push(message) }/*]*/
    (handler as (message: string) => void)("ready")
    return log.join()
}

if (install() !== "ready") throw new Error(install())

export {}
