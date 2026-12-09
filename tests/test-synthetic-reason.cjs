/**
 * Test Synthetic Reason - no-argument tools and real `reason` arguments
 *
 * sanitizeSchema() gives tools with an empty schema a synthetic required
 * `reason` argument. Google may echo it in functionCall.args, and Claude Code
 * rejects the unknown parameter. Response conversion must remove it only for
 * those tools, while a normal tool that really declares `reason` keeps it.
 */

async function runTests() {
    console.log('╔══════════════════════════════════════════════════════════════╗');
    console.log('║            SYNTHETIC REASON TEST SUITE                      ║');
    console.log('╚══════════════════════════════════════════════════════════════╝\n');

    const { getSyntheticReasonToolNames } = await import('../src/format/request-converter.js');
    const { convertGoogleToAnthropic } = await import('../src/format/response-converter.js');
    const { streamSSEResponse } = await import('../src/cloudcode/sse-streamer.js');

    let passed = 0;
    let failed = 0;

    async function test(name, fn) {
        try {
            await fn();
            console.log(`✓ ${name}`);
            passed++;
        } catch (e) {
            console.log(`✗ ${name}`);
            console.log(`  Error: ${e.message}`);
            failed++;
        }
    }

    function assert(cond, msg) {
        if (!cond) throw new Error(msg);
    }

    function assertJson(actual, expected, msg) {
        if (JSON.stringify(actual) !== JSON.stringify(expected)) {
            throw new Error(`${msg}\nExpected: ${JSON.stringify(expected)}\nActual: ${JSON.stringify(actual)}`);
        }
    }

    const noArgTool = { name: 'noop', input_schema: { type: 'object' } };
    const noSchemaTool = { name: 'ping' };
    const realReasonTool = {
        name: 'ask_user',
        input_schema: {
            type: 'object',
            properties: { reason: { type: 'string' } },
            required: ['reason']
        }
    };

    const syntheticReasonTools = getSyntheticReasonToolNames([noArgTool, noSchemaTool, realReasonTool]);

    function googleToolCall(name, args) {
        return {
            candidates: [{
                content: { parts: [{ functionCall: { name, args } }] },
                finishReason: 'STOP'
            }]
        };
    }

    function toolUseInput(response) {
        const block = response.content.find(part => part.type === 'tool_use');
        assert(block, 'expected a tool_use block');
        return block.input;
    }

    async function streamedToolInput(name, args) {
        const payload = JSON.stringify({
            response: {
                candidates: [{ content: { parts: [{ functionCall: { name, args } }] }, finishReason: 'STOP' }],
                usageMetadata: { promptTokenCount: 10, candidatesTokenCount: 5, totalTokenCount: 15 }
            }
        });
        const response = new Response(`data: ${payload}\n\n`, {
            headers: { 'content-type': 'text/event-stream' }
        });

        const events = [];
        for await (const event of streamSSEResponse(response, 'claude-sonnet-4-6', { syntheticReasonTools })) {
            events.push(event);
        }
        const delta = events.find(event =>
            event.type === 'content_block_delta' && event.delta?.type === 'input_json_delta');
        assert(delta, 'expected an input_json_delta event');
        return JSON.parse(delta.delta.partial_json);
    }

    await test('empty-schema tools are listed, real reason tool is not', () => {
        assert(syntheticReasonTools.has('noop'), 'noop should be listed');
        assert(syntheticReasonTools.has('ping'), 'ping should be listed');
        assert(!syntheticReasonTools.has('ask_user'), 'ask_user must not be listed');
    });

    await test('non-stream: synthetic reason from a no-arg tool is removed', () => {
        const response = convertGoogleToAnthropic(
            googleToolCall('noop', { reason: 'Synthetic placeholder' }),
            'claude-sonnet-4-6',
            { syntheticReasonTools }
        );
        assertJson(toolUseInput(response), {}, 'synthetic reason must not reach the client');
    });

    await test('non-stream: real reason on a normal tool is preserved', () => {
        const response = convertGoogleToAnthropic(
            googleToolCall('ask_user', { reason: 'Need the user choice' }),
            'claude-sonnet-4-6',
            { syntheticReasonTools }
        );
        assertJson(toolUseInput(response), { reason: 'Need the user choice' }, 'real reason must survive');
    });

    await test('non-stream: no-arg tool keeps extra args instead of dropping them', () => {
        const response = convertGoogleToAnthropic(
            googleToolCall('noop', { reason: 'Synthetic placeholder', extra: 1 }),
            'claude-sonnet-4-6',
            { syntheticReasonTools }
        );
        assertJson(toolUseInput(response), { reason: 'Synthetic placeholder', extra: 1 },
            'only a sole synthetic reason is removed');
    });

    await test('stream: synthetic reason from a no-arg tool is removed', async () => {
        const input = await streamedToolInput('noop', { reason: 'Synthetic placeholder' });
        assertJson(input, {}, 'synthetic reason must not reach the client');
    });

    await test('stream: real reason on a normal tool is preserved', async () => {
        const input = await streamedToolInput('ask_user', { reason: 'Need the user choice' });
        assertJson(input, { reason: 'Need the user choice' }, 'real reason must survive');
    });

    console.log('\n' + '═'.repeat(60));
    console.log(`Tests completed: ${passed} passed, ${failed} failed`);

    if (failed > 0) {
        process.exit(1);
    }
}

runTests().catch(err => {
    console.error('Test suite failed:', err);
    process.exit(1);
});
