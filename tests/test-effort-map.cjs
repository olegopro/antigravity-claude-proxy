#!/usr/bin/env node
/**
 * output_config.effort → Gemini model variant.
 * Carbon has 3 levels, Neon/Hydrogen 4; max ≡ xhigh; missing level falls to
 * the nearest lower one; non-Gemini ids are untouched.
 */
const assert = require('assert');

(async () => {
    const { mapGeminiEffort } = await import('../src/cloudcode/effort-map.js');
    let passed = 0;
    const test = (name, fn) => {
        try {
            fn();
            passed++;
            console.log(`✓ ${name}`);
        } catch (error) {
            console.error(`✗ ${name}: ${error.message}`);
            process.exitCode = 1;
        }
    };

    test('Carbon: low/medium/high pass through', () => {
        for (const level of ['low', 'medium', 'high']) {
            assert.strictEqual(mapGeminiEffort(`gemini-4-carbon-${level}`, level), `gemini-4-carbon-${level}`);
        }
    });
    test('Carbon: xhigh and max clamp to high', () => {
        assert.strictEqual(mapGeminiEffort('gemini-4-carbon-high', 'xhigh'), 'gemini-4-carbon-high');
        assert.strictEqual(mapGeminiEffort('gemini-4-carbon-high', 'max'), 'gemini-4-carbon-high');
        assert.strictEqual(mapGeminiEffort('gemini-4-carbon-low', 'max'), 'gemini-4-carbon-high');
    });
    test('Neon: xhigh stays, max clamps to xhigh', () => {
        assert.strictEqual(mapGeminiEffort('gemini-4-neon-high', 'xhigh'), 'gemini-4-neon-xhigh');
        assert.strictEqual(mapGeminiEffort('gemini-4-neon-high', 'max'), 'gemini-4-neon-xhigh');
    });
    test('Hydrogen: xhigh stays, max clamps to xhigh', () => {
        assert.strictEqual(mapGeminiEffort('gemini-4-hydrogen-high', 'xhigh'), 'gemini-4-hydrogen-xhigh');
        assert.strictEqual(mapGeminiEffort('gemini-4-hydrogen-high', 'max'), 'gemini-4-hydrogen-xhigh');
    });
    test('Effort overrides the requested variant', () => {
        assert.strictEqual(mapGeminiEffort('gemini-4-neon-high', 'low'), 'gemini-4-neon-low');
        assert.strictEqual(mapGeminiEffort('gemini-4-carbon-low', 'medium'), 'gemini-4-carbon-medium');
    });
    test('Non-Gemini, unknown and absent effort change nothing', () => {
        assert.strictEqual(mapGeminiEffort('claude-opus-5-5-high', 'max'), 'claude-opus-5-5-high');
        assert.strictEqual(mapGeminiEffort('gemini-4-neon-high', 'bogus'), 'gemini-4-neon-high');
        assert.strictEqual(mapGeminiEffort('gemini-4-neon-high', undefined), 'gemini-4-neon-high');
        assert.strictEqual(mapGeminiEffort('gemini-pro-orchestrator', 'max'), 'gemini-pro-orchestrator');
    });

    console.log(`\nTests completed: ${passed} passed, ${process.exitCode ? 1 : 0} failed`);
})();
