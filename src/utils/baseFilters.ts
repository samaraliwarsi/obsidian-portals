/** Escape a string for use inside a double-quoted Bases filter expression. */
export function escapeBaseStringLiteral(value: string): string {
    return value.replace(/\\/g, '\\\\').replace(/"/g, '\\"');
}

/** Build the `file.inFolder("...")` expression for a folder path. */
export function buildBaseFolderFilterExpression(folderPath: string): string {
    return `file.inFolder("${escapeBaseStringLiteral(folderPath)}")`;
}

/** Quote a value as a YAML single-quoted scalar (single quotes are doubled). */
export function yamlSingleQuote(value: string): string {
    return `'${value.replace(/'/g, "''")}'`;
}
