const mongoose = require('mongoose');
const codeExecutionService = require('../services/codeExecutionService');
const complexityAnalyzerService = require('../services/complexityAnalyzerService');
const { getHiddenTestCases } = require('../services/hiddenTestCasesService');
const Question = require('../models/Question');
const User = require('../models/User');
const { errorDetail } = require('../utils/security');

const SUPPORTED_LANGUAGES = ['python', 'py', 'python3', 'javascript', 'js', 'node', 'java', 'cpp', 'c++'];

// Shared validation for every execution endpoint; returns an error message or null
const validatePayload = (language, code, cases = []) => {
    if (!language || typeof language !== 'string' || !SUPPORTED_LANGUAGES.includes(language.toLowerCase())) {
        return 'Programming language must be one of: python, javascript, java, cpp.';
    }
    if (!code || typeof code !== 'string' || !code.trim()) {
        return 'Code payload cannot be empty.';
    }
    return codeExecutionService.validateSubmission(code, cases);
};

const normalizeCases = (cases) => (Array.isArray(cases) ? cases : [])
    .map(tc => ({ input: String(tc?.input ?? ''), output: String(tc?.output ?? ''), anyOrder: Boolean(tc?.anyOrder) }));

const runCode = async (req, res) => {
    try {
        const { language, code, input, expectedOutput } = req.body;

        const invalid = validatePayload(language, code);
        if (invalid) {
            return res.status(400).json({ status: 'Error', message: invalid });
        }

        const result = await codeExecutionService.execute(language, code, String(input ?? ''), String(expectedOutput ?? ''));
        res.json(result);
    } catch (error) {
        res.status(500).json({
            status: 'Server Error',
            message: 'Internal execution service error',
            error: errorDetail(error)
        });
    }
};

// "Run" button: executes the visible sample cases (plus any custom case) the client sends
const runAllCode = async (req, res) => {
    try {
        const { language, code } = req.body;
        const cases = normalizeCases(req.body.testCases);
        if (cases.length === 0) {
            cases.push({ input: String(req.body.input ?? ''), output: String(req.body.expectedOutput ?? '') });
        }

        const invalid = validatePayload(language, code, cases);
        if (invalid) {
            return res.status(400).json({ status: 'Error', message: invalid });
        }

        const batchRes = await codeExecutionService.executeBatch(language, code, cases);
        res.json(batchRes);
    } catch (error) {
        res.status(500).json({
            status: 'Server Error',
            message: 'Internal multi-testcase execution service error',
            error: errorDetail(error)
        });
    }
};

/**
 * "Submit" button: grades against the question's stored sample + hidden test cases.
 * Test cases sent by the client are ignored so a submission cannot grade itself.
 */
const submitCode = async (req, res) => {
    try {
        const { language, code } = req.body;
        const questionId = req.body.questionId || req.body.question?._id;

        if (!questionId || !mongoose.isValidObjectId(questionId)) {
            return res.status(400).json({ status: 'Error', message: 'A valid questionId is required to submit.' });
        }

        const question = await Question.findById(questionId).select('+hiddenTestCases').lean();
        if (!question) {
            return res.status(404).json({ status: 'Error', message: 'Question not found.' });
        }

        const gradable = tc => tc.output.trim();
        const sampleCases = normalizeCases(question.testCases).filter(gradable);
        const hiddenCases = normalizeCases(getHiddenTestCases(question)).filter(gradable);
        const cases = [...sampleCases, ...hiddenCases];

        if (cases.length === 0) {
            return res.status(422).json({
                status: 'Not Gradable',
                message: 'This question has no verified test cases yet, so submissions cannot be graded. Use Run to test your code.'
            });
        }

        const invalid = validatePayload(language, code, cases);
        if (invalid) {
            return res.status(400).json({ status: 'Error', message: invalid });
        }

        const batchRes = await codeExecutionService.executeBatch(language, code, cases);
        const overallStatus = batchRes.status;
        const results = batchRes.cases || [];
        const maxDuration = Math.max(0, ...results.map(c => c.duration || 0));
        const accepted = overallStatus === 'Accepted' && batchRes.passedCount === cases.length;

        // Hidden cases are graded but their inputs/outputs are never revealed
        const visibleResults = results.map((c, idx) => (idx < sampleCases.length
            ? c
            : { caseIdx: c.caseIdx, status: c.status, passed: c.passed, isHidden: true, duration: c.duration }));
        const firstFailIdx = results.findIndex(c => !c.passed);
        const failingCase = firstFailIdx === -1 ? null : visibleResults[firstFailIdx];

        const complexityReport = complexityAnalyzerService.evaluateSubmission(code, language, question, maxDuration);

        // Record solved question to the signed-in user's profile
        let userRecorded = false;
        if (accepted) {
            try {
                const userDoc = await User.findById(req.user._id);
                if (userDoc) {
                    const existing = userDoc.solvedQuestions.find(
                        sq => sq.questionId && sq.questionId.toString() === question._id.toString()
                    );
                    if (existing) {
                        existing.status = 'Accepted';
                        existing.language = language;
                        existing.solvedAt = new Date();
                    } else {
                        userDoc.solvedQuestions.push({
                            questionId: question._id,
                            status: 'Accepted',
                            language,
                            solvedAt: new Date()
                        });
                    }
                    await userDoc.save();
                    userRecorded = true;
                }
            } catch (saveErr) {
                console.error('Error saving user solved progress:', saveErr.message);
            }
        }

        res.json({
            status: accepted ? 'Accepted' : (overallStatus === 'Accepted' ? 'Wrong Answer' : overallStatus),
            passed: accepted,
            passedCount: batchRes.passedCount,
            totalCount: cases.length,
            sampleCount: sampleCases.length,
            hiddenCount: hiddenCases.length,
            duration: maxDuration,
            runtimeDisplay: `${maxDuration} ms`,
            submittedAt: new Date().toISOString(),
            failingCase,
            cases: visibleResults,
            complexity: complexityReport,
            userRecorded
        });
    } catch (error) {
        res.status(500).json({
            status: 'Server Error',
            message: 'Internal submission service error',
            error: errorDetail(error)
        });
    }
};

module.exports = {
    runCode,
    runAllCode,
    submitCode
};
