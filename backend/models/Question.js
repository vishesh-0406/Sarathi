const mongoose = require('mongoose');

const questionSchema = new mongoose.Schema({
    company: {
        type: String,
        required: true,
        trim: true
    },
    companyType: {
        type: String,
        enum: ['service', 'product']
    },
    title: {
        type: String,
        default: 'Interview Problem'
    },
    slug: {
        type: String,
        trim: true
    },
    problemStatement: {
        type: String,
        required: true
    },
    constraints: [{
        type: String
    }],
    testCases: [{
        input: {
            type: String,
            default: ''
        },
        output: {
            type: String,
            default: ''
        },
        explanation: {
            type: String,
            default: ''
        },
        // The problem accepts the answer in any order (e.g. "return the groups in any order")
        anyOrder: {
            type: Boolean,
            default: false
        }
    }],
    // Extra grading cases that are never sent to the browser
    hiddenTestCases: {
        type: [{
            input: { type: String, default: '' },
            output: { type: String, default: '' }
        }],
        select: false
    },
    recollectionType: {
        type: String,
        enum: ['original', 'randomised', 'constraint'],
        default: 'randomised'
    },
    difficulty: {
        type: String,
        enum: ['Easy', 'Medium', 'Hard'],
        default: 'Medium'
    },
    category: {
        type: String,
        enum: ['DSA', 'Interview', 'Aptitude'],
        default: 'DSA'
    },
    topic: {
        type: String,
        default: 'General'
    },
    round: {
        type: String,
        default: 'Technical Round'
    },
    // Kind of round the post says this was asked in; used to place it in the company's rounds
    roundType: {
        type: String,
        enum: ['online_assessment', 'technical', 'managerial', 'hr', 'group_discussion', 'other']
    },
    // For Aptitude MCQs
    options: [{
        type: String
    }],
    correctOption: {
        type: String
    },
    explanation: {
        type: String
    },
    // For HR & Technical Interviews (STAR Method / Evaluation Tips)
    answerTips: {
        type: String
    },
    year: {
        type: Number,
        default: 2025
    },
    batch: {
        type: String,
        default: '2024–2026'
    },
    source: {
        type: String,
        default: 'Interview Experience'
    },
    sourceUrl: {
        type: String
    },
    sourceStatus: {
        type: String,
        enum: ['live', 'archived_removed', 'unknown'],
        default: 'unknown'
    },
    matchedProblems: [{
        platform: {
            type: String,
            enum: ['LeetCode', 'Codeforces', 'GeeksforGeeks']
        },
        problemName: String,
        problemUrl: String,
        slug: String,
        similarityScore: Number,
        isPremium: {
            type: Boolean,
            default: false
        }
    }],
    isNovel: {
        type: Boolean,
        default: false
    },
    novelDescription: {
        type: String
    },
    // Where this record came from: hand-curated seed data, a moderated user submission,
    // or the automated ETL pipeline (which always stores a verifiable sourceUrl)
    dataOrigin: {
        type: String,
        enum: ['curated', 'community', 'pipeline'],
        default: 'curated'
    },
    // For pipeline questions: the real posts this question was reported in
    provenance: {
        reportCount: Number,
        sources: [{
            _id: false,
            platform: String,
            url: String,
            postedAt: Date,
            postTitle: String
        }],
        extractedBy: String,
        confidence: Number,
        detailLevel: { type: String, enum: ['full_statement', 'summary', 'mention'] },
        role: String,
        hiringType: String
    }
}, { timestamps: true });

questionSchema.index({ company: 1, category: 1 });

const Question = mongoose.model('Question', questionSchema);

module.exports = Question;