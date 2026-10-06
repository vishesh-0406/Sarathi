const mongoose = require('mongoose');

/**
 * One reviewed Reddit post's "what came up" signals, e.g. Amazon OA: DSA/Graphs, Aptitude/Percentages.
 * Aggregated per company to show hiring trends over the last two years.
 */
const topicReportSchema = new mongoose.Schema({
    company: { type: String, required: true, trim: true, index: true },
    year: Number,
    postedAt: { type: Date, required: true },
    sourceUrl: { type: String, required: true, unique: true },
    postTitle: String,
    subreddit: String,
    role: String,
    hiringType: String,
    signals: [{
        _id: false,
        category: { type: String, enum: ['DSA', 'Aptitude', 'Interview'], required: true },
        topic: { type: String, required: true },
        roundType: String,
        roundName: String
    }]
}, { timestamps: true });

module.exports = mongoose.model('TopicReport', topicReportSchema);
