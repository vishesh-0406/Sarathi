/**
 * Decides which of a company's rounds a question belongs to, using facts extracted from the
 * source post (roundType, category, topic) and each round's `accepts` declaration in
 * config/companyRoundsConfig.js. Shared by the roadmap, mock tests and the tracker so all
 * three always agree.
 */

const ROUND_TYPES = ['online_assessment', 'technical', 'managerial', 'hr', 'group_discussion', 'other'];

// Older records may only have the free-text round name; infer the type from common wording
function inferRoundType(question) {
    // Aptitude is asked in assessments; the schema's default round name ("Technical Round") says nothing
    if (question.category === 'Aptitude') return 'online_assessment';
    const name = String(question.round || '').toLowerCase();
    if (/online|assessment|\boa\b|test|screening|hackerrank|codility|nqt/.test(name)) return 'online_assessment';
    if (/\bhr\b|human resource|behaviou?ral|culture/.test(name)) return 'hr';
    if (/manager|director|bar raiser|leadership|googleyness|\baa\b/.test(name)) return 'managerial';
    if (/group discussion|\bgd\b/.test(name)) return 'group_discussion';
    if (/technical|coding|interview|onsite|phone|machine/.test(name)) return 'technical';
    if (question.category === 'Aptitude') return 'online_assessment';
    if (question.category === 'Interview') return 'hr';
    return 'technical';
}

const roundTypeOf = (question) =>
    (ROUND_TYPES.includes(question.roundType) ? question.roundType : inferRoundType(question));

const acceptsCategory = (round, question) =>
    !round.accepts?.categories || round.accepts.categories.includes(question.category);

/**
 * Returns the roundNumber the question belongs to.
 * 1. Rounds that accept the question's round type (and category, if the round restricts it).
 * 2. Among several (e.g. Google's three technical rounds), the one listing the question's topic,
 *    otherwise the first one without a topic list.
 * 3. If no round accepts that type, fall back by category: aptitude to the first assessment,
 *    DSA to the first technical round, interview questions to the final round.
 */
function assignRound(question, rounds) {
    const type = roundTypeOf(question);
    const candidates = rounds.filter(r => r.accepts?.roundTypes?.includes(type) && acceptsCategory(r, question));

    if (candidates.length) {
        const byTopic = candidates.find(r => r.accepts.topics?.includes(question.topic));
        const general = candidates.find(r => !r.accepts.topics);
        return (byTopic || general || candidates[0]).roundNumber;
    }

    const firstAccepting = (t) => rounds.find(r => r.accepts?.roundTypes?.includes(t) && acceptsCategory(r, question));
    if (question.category === 'Aptitude') return (firstAccepting('online_assessment') || rounds[0]).roundNumber;
    if (question.category === 'DSA') return (firstAccepting('technical') || firstAccepting('online_assessment') || rounds[0]).roundNumber;
    return rounds[rounds.length - 1].roundNumber;
}

// Groups questions into { [roundNumber]: question[] }, with every round present
function partitionByRound(questions, rounds) {
    const groups = Object.fromEntries(rounds.map(r => [r.roundNumber, []]));
    for (const q of questions) groups[assignRound(q, rounds)].push(q);
    return groups;
}

module.exports = { assignRound, partitionByRound, roundTypeOf, ROUND_TYPES };
