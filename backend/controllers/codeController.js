const codeExecutionService = require('../services/codeExecutionService');
const complexityAnalyzerService = require('../services/complexityAnalyzerService');

const runCode = async (req, res) => {
    try {
        const { language, code, input, expectedOutput } = req.body;

        if (!language || typeof language !== 'string') {
            return res.status(400).json({
                status: 'Error',
                message: 'Programming language must be specified.'
            });
        }

        if (!code || typeof code !== 'string') {
            return res.status(400).json({
                status: 'Error',
                message: 'Code payload cannot be empty.'
            });
        }

        const result = await codeExecutionService.execute(language, code, input, expectedOutput);
        res.json(result);
    } catch (error) {
        res.status(500).json({
            status: 'Server Error',
            message: 'Internal execution service error',
            error: error.message
        });
    }
};

const runAllCode = async (req, res) => {
    try {
        const { language, code, testCases } = req.body;

        if (!language || typeof language !== 'string') {
            return res.status(400).json({
                status: 'Error',
                message: 'Programming language must be specified.'
            });
        }

        if (!code || typeof code !== 'string') {
            return res.status(400).json({
                status: 'Error',
                message: 'Code payload cannot be empty.'
            });
        }

        const cases = Array.isArray(testCases) && testCases.length > 0
            ? testCases
            : [{ input: req.body.input || '', output: req.body.expectedOutput || '' }];

        const batchRes = await codeExecutionService.executeBatch(language, code, cases);
        res.json(batchRes);
    } catch (error) {
        res.status(500).json({
            status: 'Server Error',
            message: 'Internal multi-testcase execution service error',
            error: error.message
        });
    }
};

const submitCode = async (req, res) => {
    try {
        const { language, code, question, testCases } = req.body;

        if (!language || typeof language !== 'string') {
            return res.status(400).json({
                status: 'Error',
                message: 'Programming language must be specified.'
            });
        }

        if (!code || typeof code !== 'string') {
            return res.status(400).json({
                status: 'Error',
                message: 'Code payload cannot be empty.'
            });
        }

        const cases = Array.isArray(testCases) && testCases.length > 0
            ? testCases
            : (Array.isArray(question?.testCases) && question.testCases.length > 0
                ? question.testCases
                : [{ input: '', output: '' }]);

        const batchRes = await codeExecutionService.executeBatch(language, code, cases);
        const overallStatus = batchRes.status;
        const totalDuration = batchRes.duration;
        const passedCount = batchRes.passedCount;
        const results = batchRes.cases || [];
        const failingCase = results.find(c => !c.passed) || null;
        const maxDuration = Math.max(0, ...results.map(c => c.duration || 0));

        // Evaluate complexity
        const complexityReport = complexityAnalyzerService.evaluateSubmission(
            code,
            language,
            question,
            maxDuration
        );

        const totalOfficialTestcases = complexityReport.totalTestcases || cases.length;
        const officialPassedCount = overallStatus === 'Accepted'
            ? totalOfficialTestcases
            : Math.max(1, Math.floor(totalOfficialTestcases * (passedCount / cases.length)));

        // Automatically record solved question to authenticated user profile
        let userRecorded = false;
        if (req.user && overallStatus === 'Accepted') {
            try {
                const User = require('../models/User');
                const Question = require('../models/Question');

                let targetQId = question?._id;
                if (!targetQId && question?.title) {
                    const foundQ = await Question.findOne({ title: question.title }).select('_id');
                    if (foundQ) targetQId = foundQ._id;
                }

                if (targetQId) {
                    const userDoc = await User.findById(req.user._id);
                    if (userDoc) {
                        const existingIdx = userDoc.solvedQuestions.findIndex(
                            sq => sq.questionId && sq.questionId.toString() === targetQId.toString()
                        );
                        if (existingIdx > -1) {
                            userDoc.solvedQuestions[existingIdx].status = 'Accepted';
                            userDoc.solvedQuestions[existingIdx].language = language;
                            userDoc.solvedQuestions[existingIdx].solvedAt = new Date();
                        } else {
                            userDoc.solvedQuestions.push({
                                questionId: targetQId,
                                status: 'Accepted',
                                language,
                                solvedAt: new Date()
                            });
                        }
                        await userDoc.save();
                        userRecorded = true;
                    }
                }
            } catch (saveErr) {
                console.error('Error saving user solved progress:', saveErr.message);
            }
        }

        res.json({
            status: overallStatus,
            passed: overallStatus === 'Accepted',
            passedCount: officialPassedCount,
            totalCount: totalOfficialTestcases,
            duration: complexityReport.runtimeMs !== undefined ? complexityReport.runtimeMs : totalDuration,
            runtimeDisplay: complexityReport.runtimeDisplay || `${complexityReport.runtimeMs || 0} ms`,
            memoryDisplay: complexityReport.memoryDisplay || `${complexityReport.memoryMB || 44.2} MB`,
            submittedAt: new Date().toISOString(),
            failingCase,
            cases: results,
            complexity: complexityReport,
            userRecorded
        });

    } catch (error) {
        res.status(500).json({
            status: 'Server Error',
            message: 'Internal submission service error',
            error: error.message
        });
    }
};

module.exports = {
    runCode,
    runAllCode,
    submitCode
};
