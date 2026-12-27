// Stable order shared by the public avatar token and the Blender shape bank.
export const EXPRESSIONS = ['neutral', 'smile', 'smirk', 'focused'];

export function expressionIndex(name) {
    return Math.max(0, EXPRESSIONS.indexOf(name));
}
