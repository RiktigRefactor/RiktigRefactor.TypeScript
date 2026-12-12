// The approvals package's own typings resolve to its .ts sources, which do not compile under this tsconfig.
export function verify(dirName: string, testName: string, data: unknown, options?: { reporters?: string[] }): void;
