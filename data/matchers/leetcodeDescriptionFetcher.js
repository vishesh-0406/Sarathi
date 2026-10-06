const fs = require('fs');
const path = require('path');

const CACHE_FILE = path.join(__dirname, '..', 'leetcode_descriptions_cache.json');
const GRAPHQL_URL = 'https://leetcode.com/graphql';

let memoryCache = null;

function loadCache() {
    if (memoryCache) return memoryCache;
    if (fs.existsSync(CACHE_FILE)) {
        try {
            memoryCache = JSON.parse(fs.readFileSync(CACHE_FILE, 'utf-8'));
            return memoryCache;
        } catch (e) {
            console.warn('Error reading description cache:', e.message);
        }
    }
    memoryCache = {};
    return memoryCache;
}

function saveCache() {
    if (!memoryCache) return;
    try {
        fs.writeFileSync(CACHE_FILE, JSON.stringify(memoryCache, null, 2));
    } catch (e) {
        console.warn('Error saving description cache:', e.message);
    }
}

const NAMED_ENTITIES = {
    lfloor: '⌊', rfloor: '⌋', infin: '∞', hellip: '…', ldquo: '“', rdquo: '”',
    lsquo: '‘', rsquo: '’', radic: '√', rarr: '→', larr: '←', empty: '∅', le: '≤', ge: '≥', ne: '≠', times: '×', minus: '−'
};

function htmlToCleanText(html) {
    if (!html) return '';
    // Split out the core description before Example 1 if present
    const parts = html.split(/<p[^>]*><strong[^>]*>Example\s*1:?<\/strong>|<strong[^>]*>Example\s*1:?<\/strong>/i);
    let statement = (parts[0] && parts[0].trim().length > 30) ? parts[0] : html;

    return statement
        .replace(/<pre>[\s\S]*?<\/pre>/gi, '')
        .replace(/<strong>(.*?)<\/strong>/gi, '$1')
        .replace(/<em>(.*?)<\/em>/gi, '$1')
        .replace(/<code>(.*?)<\/code>/gi, '`$1`')
        .replace(/<p>/gi, '')
        .replace(/<\/p>/gi, '\n\n')
        .replace(/<ul>/gi, '\n')
        .replace(/<\/ul>/gi, '\n')
        .replace(/<li>/gi, '• ')
        .replace(/<\/li>/gi, '\n')
        .replace(/&nbsp;/gi, ' ')
        .replace(/&lt;/gi, '<')
        .replace(/&gt;/gi, '>')
        .replace(/&quot;/gi, '"')
        .replace(/&#39;/gi, "'")
        .replace(/&(lfloor|rfloor|infin|hellip|ldquo|rdquo|lsquo|rsquo|radic|rarr|larr|empty|le|ge|ne|times|minus);/g, (m, name) => NAMED_ENTITIES[name])
        .replace(/&#(\d+);/g, (m, code) => String.fromCharCode(Number(code)))
        .replace(/&amp;/gi, '&')
        .replace(/<[^>]+>/g, '')
        .replace(/\n{3,}/g, '\n\n')
        .trim();
}

const decodeEntities = (text) => String(text)
    .replace(/&nbsp;/gi, ' ').replace(/&lt;/gi, '<').replace(/&gt;/gi, '>').replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/&(lfloor|rfloor|infin|hellip|ldquo|rdquo|lsquo|rsquo|radic|rarr|larr|empty|le|ge|ne|times|minus);/g, (m, name) => NAMED_ENTITIES[name])
    .replace(/&#(\d+);/g, (m, code) => String.fromCharCode(Number(code)))
    .replace(/&amp;/gi, '&');

/**
 * Pulls LeetCode's official examples (Input / Output / Explanation) out of the problem HTML.
 * Handles both the older <pre> blocks and the newer "example-block" markup.
 */
function parseExamples(html) {
    if (!html) return [];
    const chunks = html.split(/<strong[^>]*>\s*Example\s*\d+\s*:?\s*<\/strong>/i).slice(1);
    const examples = [];
    for (const chunk of chunks) {
        const body = chunk.split(/<strong[^>]*>\s*Constraints\s*:?\s*<\/strong>/i)[0];
        const text = decodeEntities(body.replace(/<[^>]+>/g, '\n'))
            .split('\n').map(line => line.trim()).filter(Boolean).join('\n');
        const match = text.match(/Input:\s*([\s\S]*?)\s*Output:\s*([\s\S]*?)(?:\s*Explanation:\s*([\s\S]*))?$/i);
        if (!match) continue;
        const input = match[1].replace(/\n/g, ' ').trim();
        const output = match[2].split('\n')[0].trim();
        if (!input || !output) continue;
        examples.push({ input, output, explanation: (match[3] || '').replace(/\n/g, ' ').trim() });
    }
    return examples;
}

// "Return the answer in any order": graders must not depend on element order
const ANY_ORDER = /in\s+any\s+order|order\s+does\s+not\s+matter/i;

async function fetchQuestionFromGraphQL(slug) {
    if (!slug) return null;
    try {
        const res = await fetch(GRAPHQL_URL, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'
            },
            body: JSON.stringify({
                query: 'query getQuestionDetail($titleSlug: String!) { question(titleSlug: $titleSlug) { questionId title content } }',
                variables: { titleSlug: slug }
            }),
            signal: AbortSignal.timeout(30000)
        });

        if (!res.ok) return null;
        const json = await res.json();
        const content = json.data?.question?.content;
        if (!content) return null;

        const description = htmlToCleanText(content) || null;
        const anyOrder = ANY_ORDER.test(decodeEntities(content.replace(/<[^>]+>/g, ' ')));
        const examples = parseExamples(content).map(ex => (anyOrder ? { ...ex, anyOrder: true } : ex));
        return { description, examples };
    } catch (err) {
        return null;
    }
}

async function fetchDescriptionFromGraphQL(slug) {
    return (await fetchQuestionFromGraphQL(slug))?.description || null;
}

async function getOrFetchDescription(slug) {
    if (!slug) return null;
    const cache = loadCache();
    if (cache[slug]) {
        return cache[slug];
    }

    const fetched = await fetchQuestionFromGraphQL(slug);
    if (fetched?.description) {
        cache[slug] = fetched.description;
        saveCache();
        storeExamples(slug, fetched.examples);
        return fetched.description;
    }
    return null;
}

/**
 * Official LeetCode examples for a problem (cached). Never invents cases: returns [] when
 * none can be fetched or parsed.
 */
async function getOrFetchExamples(slug, { offline = false } = {}) {
    if (!slug) return [];
    const cached = getCachedExamples(slug);
    if (cached && cached.length) return cached;
    if (offline) return [];
    const fetched = await fetchQuestionFromGraphQL(slug);
    if (!fetched) return [];
    if (fetched.description) {
        loadCache()[slug] = fetched.description;
        saveCache();
    }
    storeExamples(slug, fetched.examples);
    return fetched.examples;
}

/**
 * Prefetches descriptions in parallel batches with rate-limiting.
 */
async function prefetchDescriptions(slugList, batchSize = 6) {
    const cache = loadCache();
    const needed = slugList.filter(slug => !cache[slug]);
    if (needed.length === 0) {
        console.log(`All ${slugList.length} problem descriptions are already cached.`);
        return cache;
    }

    console.log(`Prefetching ${needed.length} descriptions from LeetCode GraphQL (${batchSize} parallel)...`);
    for (let i = 0; i < needed.length; i += batchSize) {
        const batch = needed.slice(i, i + batchSize);
        await Promise.all(batch.map(async (slug) => {
            const desc = await fetchDescriptionFromGraphQL(slug);
            if (desc) {
                cache[slug] = desc;
            }
        }));
        saveCache();
        process.stdout.write(`  [${Math.min(i + batchSize, needed.length)}/${needed.length}] cached...\r`);
        await new Promise(r => setTimeout(r, 200)); // Be respectful with 200ms delay between batches
    }
    console.log(`\nSuccessfully cached ${Object.keys(cache).length} LeetCode problem descriptions!`);
    return cache;
}

const EXAMPLES_CACHE_FILE = path.join(__dirname, '..', 'leetcode_examples_cache.json');
let examplesCache = null;

function loadExamplesCache() {
    if (examplesCache) return examplesCache;
    if (fs.existsSync(EXAMPLES_CACHE_FILE)) {
        try {
            examplesCache = JSON.parse(fs.readFileSync(EXAMPLES_CACHE_FILE, 'utf-8'));
            return examplesCache;
        } catch (e) {
            console.warn('Error reading examples cache:', e.message);
        }
    }
    examplesCache = {};
    return examplesCache;
}

// Older cache entries carry a placeholder explanation that was never real LeetCode text
const PLACEHOLDER_EXPLANATION = 'Canonical test case verified against problem constraints.';

function getCachedExamples(slug) {
    if (!slug) return null;
    const cache = loadExamplesCache();
    const examples = cache[slug];
    if (!examples) return null;
    return examples.map(ex => (ex.explanation === PLACEHOLDER_EXPLANATION ? { ...ex, explanation: '' } : ex));
}

function storeExamples(slug, examples) {
    if (!examples || !examples.length) return;
    const cache = loadExamplesCache();
    cache[slug] = examples;
    try {
        fs.writeFileSync(EXAMPLES_CACHE_FILE, JSON.stringify(cache, null, 2) + '\n');
    } catch (e) {
        console.warn('Error saving examples cache:', e.message);
    }
}

module.exports = {
    getOrFetchDescription,
    getOrFetchExamples,
    getCachedExamples,
    parseExamples,
    prefetchDescriptions,
    htmlToCleanText,
    loadCache,
    loadExamplesCache
};
