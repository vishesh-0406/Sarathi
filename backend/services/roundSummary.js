/**
 * Describes a company's rounds using only the real questions placed in them, so the roadmap and
 * tracker never show hand-written claims about what a company asks. Shared by both.
 */

const TYPE_LABELS = {
    online_assessment: 'online assessments',
    technical: 'technical interviews',
    managerial: 'managerial interviews',
    hr: 'HR interviews',
    group_discussion: 'group discussions',
    other: 'other rounds'
};

const CATEGORY_LABELS = {
    DSA: 'coding (DSA)',
    Aptitude: 'aptitude',
    Interview: 'interview (HR, projects, core CS)'
};

// Only questions that came through the reviewed Reddit pipeline are real reports
const isReal = (question) => question.dataOrigin === 'pipeline';

// Topics of the real questions. "General" is the schema's default for records without a topic,
// not something a post reported.
const UNSET_TOPIC = 'General';
const reportedTopicsOf = (questions) =>
    questions.filter(isReal).map(q => q.topic).filter(t => t && t !== UNSET_TOPIC);

const listJoin = (items) =>
    (items.length <= 1 ? items.join('') : `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}`);

function topCounts(values, limit) {
    const counts = new Map();
    for (const v of values) counts.set(v, (counts.get(v) || 0) + 1);
    return [...counts.entries()]
        .sort((a, b) => b[1] - a[1] || String(a[0]).localeCompare(String(b[0])))
        .slice(0, limit)
        .map(([value, count]) => ({ value, count }));
}

// Distinct source posts a question was reported in
function sourceUrlsOf(question) {
    const urls = (question.provenance?.sources || []).map(s => s.url).filter(Boolean);
    if (!urls.length && question.sourceUrl) urls.push(question.sourceUrl);
    return urls;
}

/**
 * Plain-language version of the round's `accepts` rule, e.g. "Holds aptitude questions that posts
 * reported from online assessments." It explains Sarathi's grouping; it says nothing about the company.
 */
function placementRule(round, rounds) {
    const { roundTypes = [], categories, topics } = round.accepts || {};
    const what = categories ? `${listJoin(categories.map(c => CATEGORY_LABELS[c] || c))} questions` : 'questions';
    const from = listJoin(roundTypes.map(t => TYPE_LABELS[t] || t));
    let rule = `Holds ${what} that posts reported from ${from}`;
    if (topics) {
        rule += ` on ${listJoin(topics)}`;
    } else {
        // A general round shares its round types with later topic rounds; say where those topics go
        const topicSiblings = rounds.filter(r => r !== round && r.accepts?.topics &&
            r.accepts.roundTypes.some(t => roundTypes.includes(t)));
        if (topicSiblings.length) {
            rule += ` (some topics are grouped in Round ${listJoin(topicSiblings.map(r => r.roundNumber))} instead)`;
        }
    }
    return `${rule}.`;
}

/**
 * Summary of one round from the questions placed in it.
 * Returns { description, placementRule, reportedTopics, reportedRoundNames, postCount }.
 */
function summariseRound(round, questions, rounds) {
    const real = questions.filter(isReal);
    const notReal = questions.length - real.length;
    const postCount = new Set(real.flatMap(sourceUrlsOf)).size;
    const reportedTopics = topCounts(reportedTopicsOf(real), 4)
        .map(({ value, count }) => ({ topic: value, count }));
    const reportedRoundNames = topCounts(real.map(q => String(q.round || '').trim()).filter(Boolean), 3)
        .map(({ value }) => value);

    let description = 'No real reports placed in this round yet.';
    if (real.length) {
        const n = real.length;
        description = `${n} real question${n === 1 ? '' : 's'}`;
        if (postCount) description += ` from ${postCount} post${postCount === 1 ? '' : 's'}`;
        description += '.';
        if (reportedRoundNames.length) {
            description += ` Posts called the round: ${reportedRoundNames.map(name => `"${name}"`).join(', ')}.`;
        }
    }
    // Older records (e.g. the removed curated bank, until `npm run seed` runs) are never called real
    if (notReal) description += ` Also holds ${notReal} question${notReal === 1 ? '' : 's'} not taken from real posts.`;

    return {
        description,
        placementRule: placementRule(round, rounds),
        reportedTopics,
        reportedRoundNames,
        postCount
    };
}

// Most reported topics across a company's real questions: [{ topic, count }]
function topReportedTopics(questions, limit = 5) {
    return topCounts(reportedTopicsOf(questions), limit)
        .map(({ value, count }) => ({ topic: value, count }));
}

module.exports = { summariseRound, topReportedTopics, placementRule, reportedTopicsOf, isReal };
