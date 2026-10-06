// Helpers for reviewed, Reddit-sourced questions (provenance, MCQ detection, labels).
import { normalizeOptionLetter } from './mcq';
import { HIRING_TYPE_LABELS, ROUND_TYPE_LABELS } from '../constants/topics';

/** True when the question is a gradable multiple-choice question (2+ options and a known answer). */
export function isMcq(question) {
    return Array.isArray(question?.options)
        && question.options.filter(o => String(o ?? '').trim()).length >= 2
        && Boolean(normalizeOptionLetter(question.correctOption));
}

/**
 * True for questions candidates reported without answer options (e.g. aptitude questions
 * recalled from a post). These are shown as "reported questions", never as quizzes.
 */
export function isReportedQuestion(question) {
    return question?.category === 'Aptitude' && !isMcq(question);
}

/** True when the question has a close LeetCode equivalent. */
export function hasLeetCodeMatch(question) {
    return Array.isArray(question?.matchedProblems) && question.matchedProblems.length > 0 && !question.isNovel;
}

/** True when the question has test cases the server can grade a submission against. */
export function hasTestCases(question) {
    return Array.isArray(question?.testCases) && question.testCases.length > 0;
}

/** Source posts of a question ({ url, postTitle?, postedAt?, platform? }), falling back to sourceUrl. */
export function getSources(question) {
    const sources = (question?.provenance?.sources || []).filter(s => s?.url);
    if (sources.length > 0) return sources;
    return question?.sourceUrl ? [{ url: question.sourceUrl }] : [];
}

/** Number of distinct posts that reported this question. */
export function getReportCount(question) {
    const sources = getSources(question);
    return Math.max(question?.provenance?.reportCount || 0, sources.length);
}

/** Honest label for how much of the question the post actually contained. */
export function getDetailLevelLabel(question) {
    const level = question?.provenance?.detailLevel;
    if (level === 'full_statement') return 'Full question as reported';
    if (level === 'summary') return 'Summarised from the post';
    if (level === 'mention') return 'Only briefly mentioned in the post';
    if (question?.recollectionType === 'original') return 'Full question as reported';
    if (question?.recollectionType === 'randomised') return 'Summarised from the post';
    return null;
}

/** "Campus" / "Off-campus" / ... ('' for unknown). */
export function getHiringTypeLabel(hiringType) {
    return HIRING_TYPE_LABELS[hiringType] || '';
}

/** "Online assessment" / "HR interview" / ... */
export function getRoundTypeLabel(roundType) {
    return ROUND_TYPE_LABELS[roundType] || ROUND_TYPE_LABELS.other;
}

/** "Mar 4, 2026" (null when the date is missing or invalid). */
export function formatPostDate(value) {
    if (!value) return null;
    const d = new Date(value);
    if (Number.isNaN(d.getTime())) return null;
    return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
}

const QUARTER_MONTHS = ['Jan–Mar', 'Apr–Jun', 'Jul–Sep', 'Oct–Dec'];

/** '2026-Q3' -> 'Jul–Sep 2026'. */
export function formatQuarter(quarter) {
    const match = String(quarter || '').match(/^(\d{4})-Q([1-4])$/);
    if (!match) return String(quarter || '');
    return `${QUARTER_MONTHS[Number(match[2]) - 1]} ${match[1]}`;
}

/** Locale-formatted count, or an em dash while unknown. */
export function formatCount(value) {
    return typeof value === 'number' && Number.isFinite(value) ? value.toLocaleString() : '—';
}

/** Standard empty-state copy for a company without reviewed reports. */
export function noReportsMessage(company, what = 'real interview reports') {
    const subject = company && company !== 'All' ? ` for ${company}` : '';
    return `No ${what}${subject} yet. Sarathi only shows questions from real candidates' posts — check back after the next data update.`;
}
