/**
 * OPTIONAL paid extractor (--extractor api): turns a post into structured questions with the
 * Claude API (structured outputs guarantee the JSON matches EXTRACTION_SCHEMA).
 * Needs ANTHROPIC_API_KEY. The default, free path is chat-based extraction (see EXTRACTION_GUIDE.md).
 */
const Anthropic = require('@anthropic-ai/sdk');
const config = require('../config');
const { EXTRACTION_SCHEMA, EXTRACTION_RULES } = require('../lib/extractionSchema');

const SYSTEM_PROMPT = EXTRACTION_RULES;

let client = null;
const getClient = () => {
    if (!client) client = new Anthropic();
    return client;
};

const formatPost = (post) => `<post>
subreddit: r/${post.subreddit}
posted: ${post.createdAt.slice(0, 10)}
flair: ${post.flair || 'none'}
title: ${post.title}

${post.selftext}
</post>`;

/**
 * Returns { ok: true, data, usage } or { ok: false, reason } for one post.
 * API errors other than refusals are thrown so the caller can stop and report them.
 */
async function extractQuestions(post) {
    const response = await getClient().beta.messages.create({
        model: config.extraction.model,
        max_tokens: config.extraction.maxTokens,
        // Server-side fallback: if a safety classifier declines, the API retries on a suitable model
        betas: ['server-side-fallback-2026-07-01'],
        fallbacks: 'default',
        output_config: {
            effort: config.extraction.effort,
            format: { type: 'json_schema', schema: EXTRACTION_SCHEMA }
        },
        system: SYSTEM_PROMPT,
        messages: [{ role: 'user', content: formatPost(post) }]
    });

    if (response.stop_reason === 'refusal') {
        return { ok: false, reason: `refusal (${response.stop_details?.category || 'unspecified'})` };
    }
    if (response.stop_reason === 'max_tokens') {
        return { ok: false, reason: 'output truncated (max_tokens)' };
    }

    const text = response.content.filter(block => block.type === 'text').map(block => block.text).join('');
    try {
        return { ok: true, data: JSON.parse(text), usage: response.usage, model: response.model };
    } catch (err) {
        return { ok: false, reason: 'response was not valid JSON' };
    }
}

module.exports = { extractQuestions, EXTRACTION_SCHEMA, SYSTEM_PROMPT, formatPost };
