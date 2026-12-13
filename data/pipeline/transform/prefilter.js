/**
 * TRANSFORM step 1 (free, local): keep only posts that look like first-hand interview
 * experiences at one of the supported companies, before spending anything on the LLM.
 */
const config = require('../config');
const { detectCompanies } = require('../lib/companies');

const EXPERIENCE_SIGNALS = /interview experience|\binterview(ed|s)?\b|online assessment|\bOA\b|coding round|technical round|\bHR round|managerial round|\bNQT\b|hackwithinfy|\bgenc\b|were asked|was asked|they asked|asked (me|us)|questions? asked|selected|rejected|got (an |the )?offer/i;

// Titles of posts that mention interviews but are not experiences: onboarding waits, salary
// talk, resume/career advice requests, offer comparisons, scam checks, "what to expect" / prep queries
const NOISE = /onboarding|joining date|bgv|background verification|\bctc\b|salary|appraisal|layoff|resume|roast my|referral|suggestion|advice|\bscam\b|what to expect|what am i doing wrong|callbacks?\b|looking to switch|should i\b|how should i|can i expect|\bvs\.?\s|which (one|offer)|upcoming|next (?:week|month)|\bin \d+ (?:days?|weeks?|months?)\b|what are my chances|chances of|\bprep(?:aration)?\b|any (?:tips|advice|guidance)|mock interview|am i cooked|looking for (?:tips|insights|guidance|advice)/i;

// Signals that the body actually describes questions
const QUESTION_SIGNALS = /\bquestion|\bdsa\b|leetcode|array|string|tree|graph|linked list|\bdp\b|dynamic programming|sql|dbms|\bos\b|oops|system design|aptitude|puzzle|coding/i;

function assessPost(post) {
    const text = `${post.title}\n${post.selftext}`;
    const companies = detectCompanies(text);
    const reasons = [];

    if (!post.selftext || post.selftext === '[removed]' || post.selftext === '[deleted]') reasons.push('no body');
    else if (post.selftext.length < config.minPostLength) reasons.push('too short');
    if (companies.length === 0) reasons.push('no supported company');
    if (!EXPERIENCE_SIGNALS.test(text)) reasons.push('not an interview experience');
    if (!QUESTION_SIGNALS.test(post.selftext || '')) reasons.push('no question content');
    if (NOISE.test(post.title)) reasons.push('off-topic title');

    return { keep: reasons.length === 0, reasons, companies };
}

function prefilter(posts) {
    const kept = [];
    const dropped = {};
    for (const post of posts) {
        const verdict = assessPost(post);
        if (verdict.keep) kept.push({ ...post, companies: verdict.companies });
        else for (const reason of verdict.reasons) dropped[reason] = (dropped[reason] || 0) + 1;
    }
    return { kept, dropped };
}

module.exports = { prefilter, assessPost };
