/** Instructions that let an AI agent install a stub skill, its own way, that sends it to `riktig-ts skill`. */
export function installInstructionsFrom(skill: string): string {
    const lines = skill.replaceAll("\r\n", "\n").split("\n");
    const frontMatterEnd = lines.indexOf("---", 1);
    const frontMatter = lines.slice(0, frontMatterEnd + 1).join("\n");
    return [
        "# Install the riktig-ts skill",
        "",
        "1. Ask the user: install it for this directory only, or globally?",
        "1. Install a skill named `riktig-ts`, the way you (the AI agent) do it.",
        "   Use everything below the line as its contents.",
        "",
        "---",
        "",
        frontMatter,
        "",
        "Run `riktig-ts skill` and follow what it prints.",
        "",
    ].join("\n");
}
