const express = require('express');
const router = express.Router();

const {
    getCompanies,
    createCompany,
    updateCompany,
    deleteCompany
} = require('../controllers/companyController');

const { getCompanyRoadmap } = require('../controllers/roadmapController');
const { getCompanyTrends } = require('../controllers/trendsController');
const { protect, adminOnly } = require('../middleware/authMiddleware');

router.get('/', getCompanies);
router.get('/:company/roadmap', getCompanyRoadmap);
router.get('/:company/trends', getCompanyTrends);
router.post('/', protect, adminOnly, createCompany);
router.put('/:id', protect, adminOnly, updateCompany);
router.delete('/:id', protect, adminOnly, deleteCompany);

module.exports = router;
