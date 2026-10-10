/**
 * Readiness tracker (a transparent formula, not a trained model).
 *
 * Every goal is capped by the questions that actually exist: with real, sparse data a fixed goal
 * such as "solve 15 Amazon questions" can be impossible, which would show a diligent student as
 * "not ready". Only *gradable* questions count as practice:
 *   - DSA questions with test cases (a submission can be Accepted)
 *   - aptitude MCQs with answer options (an attempt can be checked)
 * Interview questions are listed for rehearsal but have no completion signal.
 * Advice and tips come from real reports only; no invented statistics.
 */
const Question = require('../models/Question');
const TopicReport = require('../models/TopicReport');
const COMPANY_ROUNDS_CONFIG = require('../config/companyRoundsConfig');
const { escapeRegex } = require('../utils/security');
const { partitionByRound } = require('./roundAssignment');
const { summariseRound, reportedTopicsOf, isReal } = require('./roundSummary');

// Six practice pillars built from the pipeline's fixed topic list
const PILLAR_TOPICS = {
    'Arrays & Strings': ['Arrays', 'Strings', 'Hashing', 'Two Pointers & Sliding Window', 'Sorting', 'Matrix', 'Binary Search', 'Stack & Queue', 'Linked List'],
    'Trees & Graphs': ['Trees', 'Graphs', 'Heap & Priority Queue'],
    'Dynamic Programming': ['Dynamic Programming', 'Recursion & Backtracking'],
    'Greedy & Math': ['Greedy', 'Math & Bit Manipulation'],
    'System Design & OOP': ['Design (LRU, etc.)', 'SQL Queries']
};
const APTITUDE_PILLAR = 'Aptitude & Logical';
const PILLARS = [...Object.keys(PILLAR_TOPICS), APTITUDE_PILLAR];

// Normal goals; each is capped by what is available
const PILLAR_BASE_GOAL = {
    'Arrays & Strings': 12, 'Trees & Graphs': 10, 'Dynamic Programming': 8,
    'Greedy & Math': 8, 'System Design & OOP': 6, [APTITUDE_PILLAR]: 15
};
const COMPANY_GOAL = 15;            // company questions solved
const BREADTH_GOAL = 40;            // difficulty points: Easy 1, Medium 2, Hard 3.5
const COUNTDOWN_BENCHMARK = 25;     // company questions before the drive
const DIFFICULTY_POINTS = { Easy: 1, Medium: 2, Hard: 3.5 };

const isMcq = (q) => q.category === 'Aptitude' && Array.isArray(q.options) && q.options.length >= 2 && Boolean(q.correctOption);
const isGradable = (q) => (q.category === 'DSA' && Array.isArray(q.testCases) && q.testCases.length > 0) || isMcq(q);

function pillarOf(q) {
    if (q.category === 'Aptitude') return APTITUDE_PILLAR;
    if (q.category !== 'DSA') return null;
    for (const [pillar, topics] of Object.entries(PILLAR_TOPICS)) {
        if (topics.includes(q.topic)) return pillar;
    }
    return 'Arrays & Strings';
}

// Neutral, factual tips per kind of round (no invented statistics)
const ROUND_TYPE_TIPS = {
    online_assessment: 'Timed online test: practise under a clock and handle edge cases before submitting.',
    technical: 'Live technical interview: think aloud, start from brute force, then optimise and dry-run your code.',
    managerial: 'Hiring-manager round: expect project deep dives and behavioural questions; prepare STAR stories.',
    hr: 'HR / behavioural round: prepare concise STAR stories about teamwork, conflict and ownership.',
    group_discussion: 'Group discussion: structure your points and let others speak.',
    other: 'Prepare structured examples from your projects and experience.'
};

/**
 * Generate Activity Heatmap across calendar days
 * Real-time aggregation of solved coding challenges and quiz attempts
 */
function generateActivityHeatmap(user) {
    const activityMap = {};

    // 1. Gather all solved questions
    if (Array.isArray(user.solvedQuestions)) {
        user.solvedQuestions.forEach(sq => {
            if (sq.solvedAt) {
                const dateStr = new Date(sq.solvedAt).toISOString().split('T')[0];
                activityMap[dateStr] = (activityMap[dateStr] || 0) + 1;
            }
        });
    }

    // 2. Gather all quiz attempts
    if (Array.isArray(user.quizAttempts)) {
        user.quizAttempts.forEach(qa => {
            if (qa.attemptedAt) {
                const dateStr = new Date(qa.attemptedAt).toISOString().split('T')[0];
                activityMap[dateStr] = (activityMap[dateStr] || 0) + 1;
            }
        });
    }

    // 3. Each completed mock test counts as one activity
    if (Array.isArray(user.mockTestReports)) {
        user.mockTestReports.forEach(report => {
            if (report.completedAt) {
                const dateStr = new Date(report.completedAt).toISOString().split('T')[0];
                activityMap[dateStr] = (activityMap[dateStr] || 0) + 1;
            }
        });
    }

    // Rolling 28 weeks (196 days) ending on the current day
    const numDays = 196;
    const now = new Date();
    const todayStr = now.toISOString().split('T')[0];
    const baseDate = new Date(`${todayStr}T12:00:00.000Z`);

    const days = [];
    let totalActivities = 0;
    const activeDatesSet = new Set();

    for (let i = numDays - 1; i >= 0; i--) {
        const d = new Date(baseDate.getTime() - (i * 86400000));
        const dateStr = d.toISOString().split('T')[0];
        const count = activityMap[dateStr] || 0;
        totalActivities += count;

        let level = 0;
        if (count >= 5) level = 4;
        else if (count >= 3) level = 3;
        else if (count >= 2) level = 2;
        else if (count >= 1) level = 1;

        if (count > 0) activeDatesSet.add(dateStr);

        days.push({
            date: dateStr,
            count,
            level,
            dayOfWeek: d.getUTCDay() // 0 = Sun, 1 = Mon, ..., 6 = Sat
        });
    }

    // Calculate Streaks
    let currentStreak = 0;
    let longestStreak = 0;

    const yesterdayDate = new Date(baseDate.getTime() - 86400000);
    const yesterdayStr = yesterdayDate.toISOString().split('T')[0];

    // Current streak is active if today has activity OR yesterday had activity
    let checkDateMs = (activityMap[todayStr] && activityMap[todayStr] > 0)
        ? baseDate.getTime()
        : (activityMap[yesterdayStr] && activityMap[yesterdayStr] > 0)
            ? yesterdayDate.getTime()
            : null;

    if (checkDateMs !== null) {
        while (true) {
            const d = new Date(checkDateMs);
            const dStr = d.toISOString().split('T')[0];
            if (activityMap[dStr] && activityMap[dStr] > 0) {
                currentStreak++;
                checkDateMs -= 86400000;
            } else {
                break;
            }
        }
    }

    // Longest streak calculation across sorted active dates
    const sortedActiveDates = Object.keys(activityMap).sort();
    if (sortedActiveDates.length > 0) {
        let tempStreak = 1;
        longestStreak = 1;
        for (let i = 1; i < sortedActiveDates.length; i++) {
            const prev = new Date(sortedActiveDates[i - 1]);
            const curr = new Date(sortedActiveDates[i]);
            const diffDays = Math.round((curr - prev) / (1000 * 60 * 60 * 24));
            if (diffDays === 1) {
                tempStreak++;
                if (tempStreak > longestStreak) longestStreak = tempStreak;
            } else if (diffDays > 1) {
                tempStreak = 1;
            }
        }
        if (currentStreak > longestStreak) longestStreak = currentStreak;
    }

    return {
        days,
        totalActiveDays: activeDatesSet.size,
        totalActivities,
        currentStreak,
        longestStreak,
        activityMap
    };
}

/**
 * Per-round practice coverage: how many of the round's gradable real questions the student has
 * practised. This is coverage, not a probability of clearing the round.
 */
function computeRoundCoverage(targetCompany, companyQuestions, practisedIds) {
    const config = COMPANY_ROUNDS_CONFIG[targetCompany];
    if (!config) return [];
    const groups = partitionByRound(companyQuestions, config.rounds);

    return config.rounds.map(round => {
        const questions = groups[round.roundNumber] || [];
        const gradable = questions.filter(isGradable);
        const practised = gradable.filter(q => practisedIds.has(q._id.toString())).length;
        const coveragePercent = gradable.length ? Math.round((practised / gradable.length) * 100) : 0;

        let status = 'Not started';
        let statusColor = '#64748b';
        if (questions.length === 0) {
            status = 'No real reports yet';
        } else if (gradable.length === 0) {
            status = 'Rehearse (no graded questions)';
        } else if (coveragePercent >= 100) {
            status = 'Fully practised';
            statusColor = '#10b981';
        } else if (practised > 0) {
            status = 'In progress';
            statusColor = '#fbbf24';
        }

        // Description and topics come from the real questions; the tip is general advice for the kind of round
        const summary = summariseRound(round, questions, config.rounds);
        const roundTip = ROUND_TYPE_TIPS[round.accepts?.roundTypes?.[0]] || ROUND_TYPE_TIPS.other;

        return {
            roundNumber: round.roundNumber,
            id: round.id,
            name: round.name,
            description: summary.description,
            placementRule: summary.placementRule,
            reportedTopics: summary.reportedTopics,
            totalQuestions: questions.length,
            gradableQuestions: gradable.length,
            practisedCount: practised,
            coveragePercent,
            status,
            statusColor,
            roundTip
        };
    });
}

function topCounts(values, limit) {
    const counts = new Map();
    for (const v of values) counts.set(v, (counts.get(v) || 0) + 1);
    return [...counts.entries()].sort((a, b) => b[1] - a[1]).slice(0, limit).map(([v]) => v);
}

/**
 * Countdown and pace. The benchmark is capped by the company's gradable questions.
 */
function computePlacementCountdown(user, companySolved, companyGradable) {
    const targetDate = user.targetPlacementDate || new Date(Date.now() + 45 * 24 * 60 * 60 * 1000);
    const daysRemaining = Math.max(1, Math.ceil((new Date(targetDate) - Date.now()) / (1000 * 60 * 60 * 24)));
    const targetBenchmark = Math.min(COUNTDOWN_BENCHMARK, companyGradable);
    const questionsRemaining = Math.max(0, targetBenchmark - companySolved);
    const dailyTargetPace = questionsRemaining === 0 ? 0 : Math.ceil(questionsRemaining / daysRemaining);

    return {
        targetPlacementDate: new Date(targetDate).toISOString(),
        formattedTargetDate: new Date(targetDate).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' }),
        daysRemaining,
        questionsRemaining,
        dailyTargetPace,
        targetBenchmark
    };
}

/**
 * One-line advice from real reports for the company (last 24 months), or an honest
 * "no data" message.
 */
async function companyAdvice(targetCompany, companyQuestions) {
    const since = new Date(Date.now() - 24 * 30.44 * 24 * 60 * 60 * 1000);
    const reports = await TopicReport.find({ company: new RegExp(`^${escapeRegex(targetCompany)}$`, 'i'), postedAt: { $gte: since } })
        .select('signals').lean();
    const realQuestions = companyQuestions.filter(isReal).length;
    if (reports.length === 0 && realQuestions === 0) {
        return `No real interview reports for ${targetCompany} yet. Practise core topics, and check back after the next data update.`;
    }
    const perReportTopics = reports.flatMap(r => [...new Set(r.signals.map(s => s.topic))]);
    const topics = topCounts(perReportTopics.length ? perReportTopics : reportedTopicsOf(companyQuestions), 3);
    const basis = reports.length
        ? `${reports.length} real report${reports.length === 1 ? '' : 's'}`
        : `${realQuestions} real question${realQuestions === 1 ? '' : 's'}`;
    if (!topics.length) return `Based on ${basis} for ${targetCompany}, no topic has been reported often enough to highlight yet.`;
    return `Based on ${basis} for ${targetCompany}, the most mentioned topics are ${topics.join(', ')}.`;
}

/**
 * Compute the tracker for one user.
 */
async function computeReadinessMetrics(user) {
    const targetCompany = user.targetCompany || 'Amazon';
    const companyRegex = new RegExp(`^${escapeRegex(targetCompany)}$`, 'i');
    const solvedQuestionsList = user.solvedQuestions || [];
    const quizAttemptsList = user.quizAttempts || [];
    const bookmarkIds = (user.bookmarks || []).map(b => b.toString());

    const solvedIds = new Set(solvedQuestionsList.map(sq => sq.questionId && sq.questionId.toString()).filter(Boolean));
    const attemptedIds = new Set(quizAttemptsList.map(qa => qa.questionId && qa.questionId.toString()).filter(Boolean));
    const practisedIds = new Set([...solvedIds, ...attemptedIds]);

    // The whole pool is small; one query gives every goal its real cap.
    // dataOrigin and the source links are needed by the round summaries ("N real questions from M posts").
    const allQuestions = await Question.find()
        .select('_id title company category topic difficulty round roundType testCases options correctOption dataOrigin sourceUrl provenance.sources.url')
        .lean();
    const gradablePool = allQuestions.filter(isGradable);
    const companyQuestions = allQuestions.filter(q => companyRegex.test(q.company));
    const companyGradable = companyQuestions.filter(isGradable);

    const solvedDocList = allQuestions.filter(q => solvedIds.has(q._id.toString()));
    const docMap = new Map(allQuestions.map(q => [q._id.toString(), q]));

    // 1. Counts
    const targetCompanySolvedCount = solvedDocList.filter(q => companyRegex.test(q.company)).length;
    const easySolved = solvedDocList.filter(q => q.difficulty === 'Easy').length;
    const mediumSolved = solvedDocList.filter(q => q.difficulty === 'Medium').length;
    const hardSolved = solvedDocList.filter(q => q.difficulty === 'Hard').length;
    const correctQuizzes = quizAttemptsList.filter(qa => qa.isCorrect).length;

    // 2. Topic pillars: practised vs. a goal capped by what exists
    const topicStats = {};
    for (const pillar of PILLARS) {
        const available = gradablePool.filter(q => pillarOf(q) === pillar).length;
        const practised = gradablePool.filter(q => pillarOf(q) === pillar && practisedIds.has(q._id.toString())).length;
        const target = Math.min(PILLAR_BASE_GOAL[pillar], available);
        topicStats[pillar] = { solved: practised, target, available, isMastered: target > 0 && practised >= target };
    }

    // 3. Readiness score: each part counts only if it is achievable with the real data
    const parts = [];
    const companyGoal = Math.min(COMPANY_GOAL, companyGradable.length);
    if (companyGoal > 0) parts.push({ weight: 40, earned: Math.min(1, targetCompanySolvedCount / companyGoal) });

    const poolPoints = gradablePool.filter(q => q.category === 'DSA').reduce((sum, q) => sum + (DIFFICULTY_POINTS[q.difficulty] || 2), 0);
    const breadthGoal = Math.min(BREADTH_GOAL, poolPoints);
    if (breadthGoal > 0) {
        const points = easySolved * 1 + mediumSolved * 2 + hardSolved * 3.5;
        parts.push({ weight: 30, earned: Math.min(1, points / breadthGoal) });
    }

    if (gradablePool.some(isMcq)) {
        const accuracy = quizAttemptsList.length ? correctQuizzes / quizAttemptsList.length : 0;
        const volume = Math.min(1, quizAttemptsList.length / 10);
        parts.push({ weight: 15, earned: accuracy * (2 / 3) + volume * (1 / 3) });
    }

    const pillarsWithQuestions = PILLARS.filter(p => topicStats[p].available > 0);
    if (pillarsWithQuestions.length) {
        const active = pillarsWithQuestions.filter(p => topicStats[p].solved > 0).length;
        parts.push({ weight: 15, earned: active / pillarsWithQuestions.length });
    }

    const totalWeight = parts.reduce((s, p) => s + p.weight, 0);
    const readinessScore = totalWeight ? Math.round((parts.reduce((s, p) => s + p.weight * p.earned, 0) / totalWeight) * 100) : 0;

    let readinessTier = totalWeight ? 'Foundation Building' : 'Not enough data yet';
    let readinessColor = '#94a3b8';
    if (readinessScore >= 80) {
        readinessTier = 'Strong Coverage';
        readinessColor = '#34d399';
    } else if (readinessScore >= 55) {
        readinessTier = 'Good Progress';
        readinessColor = '#38bdf8';
    } else if (readinessScore >= 30) {
        readinessTier = 'Active Progression';
        readinessColor = '#fbbf24';
    }

    // 4. Heatmap, rounds, countdown
    const heatmap = generateActivityHeatmap(user);
    const roundClearance = computeRoundCoverage(targetCompany, companyQuestions, practisedIds);
    const countdown = computePlacementCountdown(user, targetCompanySolvedCount, companyGradable.length);

    // 5. Strengths and gaps among pillars that have questions
    const sortedTopics = pillarsWithQuestions.map(p => [p, topicStats[p]]).sort((a, b) => b[1].solved - a[1].solved);
    const strengths = sortedTopics.filter(([, s]) => s.solved >= 2).map(([name, s]) => `${name} (${s.solved} practised)`);
    const blindspots = sortedTopics.filter(([, s]) => s.solved === 0).map(([name]) => name);

    // 6. Recommendations: unpractised gradable questions for the target company first
    const recommendedQuestions = [
        ...companyGradable.filter(q => !practisedIds.has(q._id.toString())),
        ...gradablePool.filter(q => !companyRegex.test(q.company) && !practisedIds.has(q._id.toString()))
    ].slice(0, 3).map(({ _id, title, difficulty, category, topic, round, company }) => ({ _id, title, difficulty, category, topic, round, company }));

    // 7. History and bookmarks
    const solvedHistory = solvedQuestionsList.map(sq => {
        const doc = docMap.get(sq.questionId ? sq.questionId.toString() : '');
        return {
            questionId: sq.questionId,
            title: doc ? doc.title : 'Question no longer available',
            company: doc ? doc.company : '—',
            difficulty: doc ? doc.difficulty : '—',
            category: doc ? doc.category : 'DSA',
            language: sq.language || 'python',
            solvedAt: sq.solvedAt,
            isBookmarked: bookmarkIds.includes(sq.questionId ? sq.questionId.toString() : '')
        };
    }).sort((a, b) => new Date(b.solvedAt) - new Date(a.solvedAt));

    const bookmarksList = bookmarkIds
        .map(id => docMap.get(id))
        .filter(Boolean)
        .map(({ _id, title, difficulty, category, company, topic }) => ({ _id, title, difficulty, category, company, topic }));

    const dayNumber = Math.max(1, Math.floor((Date.now() - new Date(user.onboardedAt || user.createdAt || Date.now()).getTime()) / (1000 * 60 * 60 * 24)) + 1);

    return {
        targetCompany,
        readinessScore,
        readinessTier,
        readinessColor,
        dayNumber,
        hasCompletedOnboarding: user.hasCompletedOnboarding || false,
        onboardedAt: user.onboardedAt,
        targetPlacementDate: user.targetPlacementDate,
        mockTestReports: (user.mockTestReports || []).slice(-10).reverse(),
        stats: {
            totalSolved: solvedDocList.length,
            targetCompanySolved: targetCompanySolvedCount,
            targetCompanyGradable: companyGradable.length,
            easySolved,
            mediumSolved,
            hardSolved,
            totalBookmarks: bookmarkIds.length,
            totalQuizzesAttempted: quizAttemptsList.length,
            correctQuizzes
        },
        topicMastery: topicStats,
        roundClearance,
        heatmap,
        countdown,
        insights: {
            strengths,
            blindspots,
            strategicAdvice: await companyAdvice(targetCompany, companyQuestions)
        },
        recommendedQuestions,
        solvedHistory: solvedHistory.slice(0, 15),
        bookmarks: bookmarksList
    };
}

module.exports = {
    computeReadinessMetrics,
    generateActivityHeatmap,
    computeRoundCoverage,
    computePlacementCountdown,
    isGradable,
    pillarOf
};
