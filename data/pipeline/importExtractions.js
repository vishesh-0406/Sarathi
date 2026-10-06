/**
 * Imports extractions written by a Claude Code chat session (the free extraction mode).
 *
 * Input file (default state/chat_extractions.json):
 *   { "extractedBy": "claude-code-session", "extractions": [ { "postId": "...", "extraction": { ...EXTRACTION_SCHEMA } } ] }
 *
 * Every extraction is validated against EXTRACTION_SCHEMA and must refer to a post that was
 * exported in state/to_extract.json. Valid ones are merged into state/extractions.json and the
 * review queue (output/candidates.json) is rebuilt.
 *
 * Usage: node pipeline/importExtractions.js [file] [--offline]
 */
const path = require('path');
const config = require('./config');
const { readJson, writeJson } = require('./lib/store');
const { EXTRACTION_SCHEMA } = require('./lib/extractionSchema');
const { validate } = require('./lib/validateSchema');
const { buildCandidates } = require('./lib/buildCandidates');

async function importExtractions(file = config.paths.chatExtractions, { offline = false } = {}) {
    const input = readJson(file, null);
    if (!input || !Array.isArray(input.extractions)) {
        throw new Error(`${file} must contain { "extractions": [ { "postId", "extraction" } ] }`);
    }

    const exported = new Set((readJson(config.paths.toExtract, { posts: [] }).posts || []).map(p => p.id));
    const rawStore = readJson(config.paths.rawPosts, {});
    const extractions = readJson(config.paths.extractions, {});
    const model = input.extractedBy || 'claude-code-session';

    let accepted = 0;
    const rejected = [];
    for (const entry of input.extractions) {
        const id = entry?.postId;
        if (!id || !rawStore[id]) { rejected.push(`${id}: unknown post`); continue; }
        if (!exported.has(id)) { rejected.push(`${id}: not in the exported batch`); continue; }
        const errors = validate(EXTRACTION_SCHEMA, entry.extraction);
        if (errors.length) { rejected.push(`${id}: ${errors.slice(0, 3).join('; ')}`); continue; }
        extractions[id] = { extractedAt: new Date().toISOString(), ok: true, data: entry.extraction, model };
        accepted++;
    }

    // Posts in the batch that the session judged unusable are recorded so they are not exported again
    for (const id of input.skippedPostIds || []) {
        if (exported.has(id) && !extractions[id]) {
            extractions[id] = { extractedAt: new Date().toISOString(), ok: false, reason: 'skipped in chat extraction', model };
        }
    }

    writeJson(config.paths.extractions, extractions);
    const summary = await buildCandidates({ offline });
    return { accepted, rejected, summary };
}

if (require.main === module) {
    const fileArg = process.argv.slice(2).find(a => !a.startsWith('--'));
    importExtractions(fileArg ? path.resolve(fileArg) : undefined, { offline: process.argv.includes('--offline') })
        .then(({ accepted, rejected, summary }) => {
            console.log(`Imported ${accepted} extraction(s).`);
            if (rejected.length) {
                console.log(`Rejected ${rejected.length}:`);
                rejected.forEach(r => console.log(`  - ${r}`));
            }
            console.log(`Review queue: ${summary.questions} questions, ${summary.topicReports} topic reports (${summary.pending} awaiting review).`);
            console.log('Next: node pipeline/review.js');
        })
        .catch(err => {
            console.error(err.message);
            process.exit(1);
        });
}

module.exports = { importExtractions };
