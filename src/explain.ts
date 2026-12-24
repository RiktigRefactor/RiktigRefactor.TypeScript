import { refusals, warnings, type CodeExplanation } from "./codes.js";

/** The result of `explain_refusal` and of `explain-refusal`. */
export interface CodeGuidance {
    code: string;
    meaning: string;
    nextSteps: string[];
    example?: string;
}

const refusalsByCode: ReadonlyMap<string, CodeExplanation> = new Map(Object.entries(refusals));
const warningsByCode: ReadonlyMap<string, CodeExplanation> = new Map(Object.entries(warnings));

export const explainableCodes: readonly string[] = [...new Set([...refusalsByCode.keys(), ...warningsByCode.keys()])];

/** A few codes are both a refusal and, once lifted, a warning; their guidance says both. */
export function explainCode(code: string): CodeGuidance | undefined {
    const [first, asWarning] = [refusalsByCode.get(code), warningsByCode.get(code)].filter(
        (explanation) => explanation !== undefined,
    );
    if (!first) return undefined;
    let meaning = `${first.summary} ${first.why}`;
    let nextSteps = first.nextSteps;
    if (asWarning) {
        meaning += ` As a warning: ${asWarning.summary} ${asWarning.why}`;
        nextSteps = [...nextSteps, ...asWarning.nextSteps];
    }
    const guidance: CodeGuidance = { code, meaning, nextSteps };
    if (first.example) guidance.example = first.example;
    return guidance;
}

export function unknownCodeMessage(code: string): string {
    return `There is no code \`${code}\`. The codes are: ${explainableCodes.join(", ")}.`;
}

export function formatGuidance({ code, meaning, nextSteps, example }: CodeGuidance): string {
    const lines = [code, "", meaning, "", "Next steps:", ...nextSteps.map((step) => `- ${step}`)];
    if (example) lines.push("", "Example:", example);
    return lines.join("\n") + "\n";
}
