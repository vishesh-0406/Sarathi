const User = require('../models/User');
const Question = require('../models/Question');
const mongoose = require('mongoose');
const { computeReadinessMetrics } = require('../services/aiReadinessService');
const { errorDetail } = require('../utils/security');

// "B) 10" or "b" -> "B"
const optionLetter = (value) => {
    const match = String(value || '').trim().match(/^[A-D]/i);
    return match ? match[0].toUpperCase() : '';
};

/**
 * @desc    Get Progress Tracker & Placement Readiness Dashboard
 * @route   GET /api/user/tracker
 * @access  Private
 */
const getTrackerDashboard = async (req, res) => {
    try {
        const user = await User.findById(req.user._id);
        if (!user) {
            return res.status(404).json({ message: 'User not found' });
        }

        const metrics = await computeReadinessMetrics(user);
        res.json({
            success: true,
            tracker: metrics
        });
    } catch (error) {
        console.error('Error fetching tracker dashboard:', error.message);
        res.status(500).json({ message: 'Failed to generate readiness metrics', error: errorDetail(error) });
    }
};

/**
 * @desc    Toggle bookmark state for a question
 * @route   POST /api/user/bookmark
 * @access  Private
 */
const toggleBookmark = async (req, res) => {
    try {
        const { questionId } = req.body;
        if (!questionId || !mongoose.isValidObjectId(questionId)) {
            return res.status(400).json({ message: 'A valid questionId is required' });
        }
        if (!(await Question.exists({ _id: questionId }))) {
            return res.status(404).json({ message: 'Question not found' });
        }

        const user = await User.findById(req.user._id);
        if (!user) {
            return res.status(404).json({ message: 'User not found' });
        }

        const existingIdx = user.bookmarks.findIndex(
            b => b.toString() === questionId.toString()
        );

        let bookmarked = false;
        if (existingIdx > -1) {
            user.bookmarks.splice(existingIdx, 1);
            bookmarked = false;
        } else {
            user.bookmarks.push(questionId);
            bookmarked = true;
        }

        await user.save();

        res.json({
            success: true,
            bookmarked,
            bookmarksCount: user.bookmarks.length,
            message: bookmarked ? 'Question bookmarked for revision' : 'Bookmark removed'
        });
    } catch (error) {
        console.error('Toggle bookmark error:', error.message);
        res.status(500).json({ message: 'Failed to toggle bookmark', error: errorDetail(error) });
    }
};

/**
 * @desc    Record an Aptitude / MCQ quiz attempt
 * @route   POST /api/user/quiz-attempt
 * @access  Private
 */
const recordQuizAttempt = async (req, res) => {
    try {
        const { questionId } = req.body;
        if (!questionId || !mongoose.isValidObjectId(questionId)) {
            return res.status(400).json({ message: 'A valid questionId is required' });
        }

        // Grade on the server: the client only says which option was picked
        const question = await Question.findById(questionId).select('correctOption options').lean();
        if (!question || !question.correctOption) {
            return res.status(404).json({ message: 'Multiple-choice question not found' });
        }
        const selectedOption = optionLetter(req.body.selectedOption);
        if (!selectedOption) {
            return res.status(400).json({ message: 'selectedOption must be A, B, C or D' });
        }
        const isCorrect = selectedOption === optionLetter(question.correctOption);

        const user = await User.findById(req.user._id);
        if (!user) {
            return res.status(404).json({ message: 'User not found' });
        }

        const existingIdx = user.quizAttempts.findIndex(
            qa => qa.questionId && qa.questionId.toString() === questionId.toString()
        );

        if (existingIdx > -1) {
            user.quizAttempts[existingIdx].selectedOption = selectedOption;
            user.quizAttempts[existingIdx].isCorrect = isCorrect;
            user.quizAttempts[existingIdx].attemptedAt = new Date();
        } else {
            user.quizAttempts.push({
                questionId,
                selectedOption,
                isCorrect,
                attemptedAt: new Date()
            });
        }

        await user.save();

        res.json({
            success: true,
            isCorrect,
            message: 'Quiz attempt recorded successfully'
        });
    } catch (error) {
        console.error('Record quiz attempt error:', error.message);
        res.status(500).json({ message: 'Failed to record quiz attempt', error: errorDetail(error) });
    }
};

/**
 * @desc    Update target company and recalculate readiness
 * @route   PUT /api/user/target-company
 * @access  Private
 */
const updateTargetCompany = async (req, res) => {
    try {
        const { targetCompany } = req.body;
        if (typeof targetCompany !== 'string' || !targetCompany.trim()) {
            return res.status(400).json({ message: 'targetCompany is required' });
        }

        const user = await User.findById(req.user._id);
        if (!user) {
            return res.status(404).json({ message: 'User not found' });
        }

        user.targetCompany = targetCompany.trim();
        await user.save();

        const updatedMetrics = await computeReadinessMetrics(user);

        res.json({
            success: true,
            targetCompany: user.targetCompany,
            tracker: updatedMetrics
        });
    } catch (error) {
        console.error('Update target company error:', error.message);
        res.status(500).json({ message: 'Failed to update target company', error: errorDetail(error) });
    }
};

/**
 * @desc    Update target placement drive date and recalculate countdown
 * @route   PUT /api/user/target-date
 * @access  Private
 */
const updateTargetPlacementDate = async (req, res) => {
    try {
        const { targetDate } = req.body;
        const parsedDate = new Date(targetDate);
        if (!targetDate || Number.isNaN(parsedDate.getTime())) {
            return res.status(400).json({ message: 'A valid targetDate is required' });
        }

        const user = await User.findById(req.user._id);
        if (!user) {
            return res.status(404).json({ message: 'User not found' });
        }

        user.targetPlacementDate = parsedDate;
        await user.save();

        const updatedMetrics = await computeReadinessMetrics(user);

        res.json({
            success: true,
            targetPlacementDate: user.targetPlacementDate,
            tracker: updatedMetrics
        });
    } catch (error) {
        console.error('Update target date error:', error.message);
        res.status(500).json({ message: 'Failed to update target placement date', error: errorDetail(error) });
    }
};

module.exports = {
    getTrackerDashboard,
    toggleBookmark,
    recordQuizAttempt,
    updateTargetCompany,
    updateTargetPlacementDate
};
