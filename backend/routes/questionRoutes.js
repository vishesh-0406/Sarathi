const express = require('express');

const router = express.Router();

const {
    getQuestions,
    getRandomQuestion,
    getQuestionById,
    createQuestion,
    updateQuestion,
    deleteQuestion
} = require('../controllers/questionController');
const { protect, adminOnly } = require('../middleware/authMiddleware');

router.get('/', getQuestions);
router.get('/random', getRandomQuestion);
router.get('/:id', getQuestionById);

router.post('/', protect, adminOnly, createQuestion);
router.put('/:id', protect, adminOnly, updateQuestion);
router.delete('/:id', protect, adminOnly, deleteQuestion);

module.exports = router;
