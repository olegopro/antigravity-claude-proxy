/**
 * Gemini effort mapping.
 *
 * Claude Code's /effort slider sends low|medium|high|xhigh|max in
 * output_config.effort. Cloud Code exposes each level as a separate model
 * variant (gemini-4-carbon-high, gemini-4-neon-xhigh, ...), so the variant has
 * to be rewritten before the request is routed. The nearest available lower
 * level wins; max is xhigh (the highest level the catalog offers).
 */

const LEVELS = {
    'gemini-4-carbon': ['low', 'medium', 'high'],
    'gemini-4-neon': ['low', 'medium', 'high', 'xhigh'],
    'gemini-4-hydrogen': ['low', 'medium', 'high', 'xhigh']
};
const RANK = { low: 0, medium: 1, high: 2, xhigh: 3, max: 4 };
const MODEL_RE = /^(gemini-\d+(?:\.\d+)*-[a-z][a-z0-9]*)-(low|medium|high|xhigh|max)$/;

/**
 * Rewrite a Gemini variant for the requested effort.
 * @param {string} model - requested model id, e.g. gemini-4-carbon-high
 * @param {string} [effort] - low|medium|high|xhigh|max
 * @returns {string} mapped model id, or the original one
 */
export function mapGeminiEffort(model, effort) {
    const match = MODEL_RE.exec(String(model || ''));
    if (!match) return model;
    const levels = LEVELS[match[1]];
    const wanted = effort === 'max' ? 'xhigh' : effort;
    if (!levels || !(wanted in RANK)) return model;
    const level = levels.includes(wanted)
        ? wanted
        : [...levels].reverse().find(item => RANK[item] <= RANK[wanted]) || levels[0];
    return `${match[1]}-${level}`;
}
