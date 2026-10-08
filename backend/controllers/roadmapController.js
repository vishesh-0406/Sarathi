const Question = require('../models/Question');
const Company = require('../models/Company');

const COMPANY_ROUNDS_CONFIG = require('../config/companyRoundsConfig');

const { escapeRegex, errorDetail } = require('../utils/security');
const { partitionByRound } = require('../services/roundAssignment');

const DIFFICULTY_ORDER = { Easy: 0, Medium: 1, Hard: 2 };
const byDifficultyThenTitle = (a, b) =>
    (DIFFICULTY_ORDER[a.difficulty] ?? 3) - (DIFFICULTY_ORDER[b.difficulty] ?? 3) ||
    String(a.title).localeCompare(String(b.title));

const getCompanyRoadmap = async (req, res) => {
    try {
        const companyName = req.params.company.trim();
        const compRegex = new RegExp(`^${escapeRegex(companyName)}$`, 'i');

        const companyDoc = await Company.findOne({ name: compRegex });
        const allQuestions = await Question.find({ company: compRegex });
        allQuestions.sort(byDifficultyThenTitle);

        const canonicalName = companyDoc ? companyDoc.name : companyName;
        const companyType = companyDoc ? companyDoc.type : (allQuestions[0]?.companyType || 'service');

        // Look up company-specific authentic round configuration
        let config = COMPANY_ROUNDS_CONFIG[canonicalName];
        if (!config) {
            const matchedKey = Object.keys(COMPANY_ROUNDS_CONFIG).find(k => k.toLowerCase() === canonicalName.toLowerCase());
            if (matchedKey) config = COMPANY_ROUNDS_CONFIG[matchedKey];
        }

        if (!config) {
            return res.status(404).json({
                success: false,
                message: `No recruitment pipeline configuration found for company: ${canonicalName}`
            });
        }

        // Every question goes to exactly one round, decided by the shared round-assignment rules
        const groups = partitionByRound(allQuestions, config.rounds);
        const milestoneRounds = config.rounds.map(roundDef => ({
            roundNumber: roundDef.roundNumber,
            id: roundDef.id,
            name: roundDef.name,
            subtitle: roundDef.subtitle,
            estimatedTime: roundDef.estimatedTime,
            focusPillars: roundDef.focusPillars,
            questionsCount: groups[roundDef.roundNumber].length,
            questions: groups[roundDef.roundNumber].map(q => ({
                ...q.toObject(),
                roundStageName: roundDef.name
            }))
        }));

        const dsaQuestions = allQuestions.filter(q => q.category === 'DSA');
        const aptitudeQuestions = allQuestions.filter(q => q.category === 'Aptitude');
        const interviewQuestions = allQuestions.filter(q => q.category === 'Interview');
        const novelDSA = dsaQuestions.filter(q => q.isNovel || !q.matchedProblems || q.matchedProblems.length === 0);
        const canonicalDSA = dsaQuestions.filter(q => !q.isNovel && q.matchedProblems && q.matchedProblems.length > 0);

        const stats = {
            totalQuestions: allQuestions.length,
            dsaCount: dsaQuestions.length,
            aptitudeCount: aptitudeQuestions.length,
            interviewCount: interviewQuestions.length,
            novelCount: novelDSA.length,
            canonicalCount: canonicalDSA.length,
            difficulty: {
                easy: allQuestions.filter(q => q.difficulty === 'Easy').length,
                medium: allQuestions.filter(q => q.difficulty === 'Medium').length,
                hard: allQuestions.filter(q => q.difficulty === 'Hard').length
            }
        };

        // Create recruitment pipeline stages for the blueprint card
        const recruitmentPipeline = milestoneRounds.map(r => ({
            step: `Round ${r.roundNumber}`,
            name: r.name.replace(/^Round \d+:\s*/i, ''),
            desc: r.subtitle
        }));

        return res.json({
            success: true,
            hasData: allQuestions.length > 0,
            company: {
                name: canonicalName,
                type: companyType,
                tier: config.tier,
                focusAreas: config.focusAreas,
                hiringProcess: recruitmentPipeline
            },
            stats,
            rounds: milestoneRounds,
            totalRounds: milestoneRounds.length
        });

    } catch (error) {
        return res.status(500).json({
            success: false,
            message: 'Failed to generate company roadmap',
            error: errorDetail(error)
        });
    }
};

module.exports = {
    getCompanyRoadmap
};