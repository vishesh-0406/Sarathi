process.env.JWT_SECRET = process.env.JWT_SECRET || 'unit-test-secret-at-least-16-chars';
// Harness tests run programs as local processes; tests/sandbox.test.js covers the Docker mode
process.env.CODE_RUNNER = 'local';

const test = require('node:test');
const assert = require('node:assert/strict');
const security = require('../utils/security');
const { inputSignature, getHiddenTestCases } = require('../services/hiddenTestCasesService');
const codeExecutionService = require('../services/codeExecutionService');
const complexityAnalyzerService = require('../services/complexityAnalyzerService');
const emailService = require('../services/emailService');

test('OTPs are 6 digits and only match their own hash', () => {
    const otp = security.generateOtp();
    assert.match(otp, /^\d{6}$/);
    const stored = security.hashOtp(otp);
    assert.notEqual(stored, otp);
    assert.equal(security.otpMatches(otp, stored), true);
    assert.equal(security.otpMatches('000000' === otp ? '111111' : '000000', stored), false);
    assert.equal(security.otpMatches(otp, undefined), false);
});

test('escapeRegex and escapeHtml neutralise special characters', () => {
    assert.equal(new RegExp(`^${security.escapeRegex('C++')}$`).test('C++'), true);
    assert.equal(security.escapeHtml('<b>"x"</b>'), '&lt;b&gt;&quot;x&quot;&lt;/b&gt;');
});

test('inputSignature extracts argument names, ignoring commas inside brackets', () => {
    assert.equal(inputSignature('nums = [1, 2, 3], target = 9'), 'nums,target');
    assert.equal(inputSignature('grid = [[1,2],[3,4]]'), 'grid');
    assert.equal(inputSignature(''), '');
});

test('hidden cases are only used when argument names match the samples', () => {
    const twoSum = { title: 'Two Sum', testCases: [{ input: 'nums = [2,7], target = 9', output: '[0,1]' }] };
    assert.ok(getHiddenTestCases(twoSum).length > 0);

    const mismatched = { title: 'Vehicle Wheel Count', testCases: [{ input: 'V = 200, W = 540', output: 'x' }] };
    assert.equal(getHiddenTestCases(mismatched).length, 0);

    const variant = { title: 'Best Time to Buy and Sell Stock II', testCases: [{ input: 'prices = [1,2]', output: '1' }] };
    assert.equal(getHiddenTestCases(variant).length, 0);
});

test('output comparison is whitespace/JSON tolerant but never matches an empty expectation', () => {
    assert.equal(codeExecutionService.outputsMatch('[0, 1]', '[0,1]'), true);
    assert.equal(codeExecutionService.outputsMatch('"abc"', 'abc'), true);
    assert.equal(codeExecutionService.outputsMatch('True', 'true'), true);
    assert.equal(codeExecutionService.outputsMatch('[1,0]', '[0,1]'), false);
    assert.equal(codeExecutionService.outputsMatch('anything', ''), false);
});

test('"any order" problems accept any ordering, others stay order-sensitive', () => {
    const expected = '[["bat"],["nat","tan"],["ate","eat","tea"]]';
    const reordered = '[["tea","ate","eat"],["bat"],["tan","nat"]]';
    assert.equal(codeExecutionService.outputsMatch(reordered, expected, true), true);
    assert.equal(codeExecutionService.outputsMatch(reordered, expected, false), false);
    assert.equal(codeExecutionService.outputsMatch('[1,2,2]', '[2,1]', true), false, 'multisets, not sets');
});

test('submissions using the harness marker or oversized payloads are rejected', () => {
    assert.match(codeExecutionService.validateSubmission('print("SARATHI_CASE")'), /reserved/);
    assert.match(codeExecutionService.validateSubmission('x'.repeat(60000)), /too long/);
    assert.equal(codeExecutionService.validateSubmission('print(1)'), null);
});

test('child processes do not inherit server secrets', () => {
    process.env.SARATHI_TEST_SECRET = 'should-not-leak';
    const env = codeExecutionService.childEnv();
    assert.equal(env.SARATHI_TEST_SECRET, undefined);
    assert.equal(env.JWT_SECRET, undefined);
    assert.ok(Object.keys(env).some(k => k.toUpperCase() === 'PATH'));
});

test('a run without an expected output is "Executed", never "Accepted"', () => {
    const result = codeExecutionService.formatResult(null, '42\n', '', 5, '');
    assert.equal(result.status, 'Executed');
    assert.equal(result.passed, false);
});

test('complexity report is labelled as an estimate and carries no invented benchmarks', () => {
    const report = complexityAnalyzerService.evaluateSubmission('for a in x:\n    for b in x:\n        pass', 'python', { title: 'Two Sum' }, 17);
    assert.equal(report.isEstimate, true);
    assert.equal(report.runtimeMs, 17);
    assert.equal(report.userTimeComplexity, 'O(N^2)');
    for (const key of ['runtimePercentile', 'memoryMB', 'memoryPercentile', 'runtimeDistribution', 'totalTestcases']) {
        assert.equal(key in report, false, `${key} should not be reported`);
    }
});

test('commas inside string arguments do not split the input (LeetCode\'s own Valid Palindrome example)', { timeout: 30000 }, async () => {
    const cases = [
        { input: 's = "A man, a plan, a canal: Panama"', output: 'true' },
        { input: 's = "Madam, I\'m Adam"', output: 'true' },
        { input: 's = "race a car"', output: 'false' }
    ];
    const py = 'class Solution:\n    def isPalindrome(self, s):\n        t = [c.lower() for c in s if c.isalnum()]\n        return t == t[::-1]\n';
    const js = 'var isPalindrome = function(s) { const t = s.toLowerCase().replace(/[^a-z0-9]/g, ""); return t === [...t].reverse().join(""); };';
    for (const [language, code] of [['python', py], ['javascript', js]]) {
        const res = await codeExecutionService.executeBatch(language, code, cases);
        assert.equal(res.status, 'Accepted', `${language}: ${JSON.stringify(res.cases)}`);
    }
});

test('"modify in place" problems are judged by the modified first argument', { timeout: 30000 }, async () => {
    const cases = [{ input: 'nums = [0,1,0,3,12]', output: '[1,3,12,0,0]' }, { input: 'nums = [0]', output: '[0]' }];
    const py = 'class Solution:\n    def moveZeroes(self, nums):\n        k = 0\n        for x in nums:\n            if x != 0:\n                nums[k] = x; k += 1\n        for i in range(k, len(nums)):\n            nums[i] = 0\n';
    const js = 'var moveZeroes = function(nums) { let k = 0; for (const x of nums) if (x !== 0) nums[k++] = x; while (k < nums.length) nums[k++] = 0; };';
    for (const [language, code] of [['python', py], ['javascript', js]]) {
        const res = await codeExecutionService.executeBatch(language, code, cases);
        assert.equal(res.status, 'Accepted', `${language}: ${JSON.stringify(res.cases)}`);
    }
});

test('python and javascript harnesses grade LeetCode-style solutions', { timeout: 30000 }, async () => {
    const cases = [
        { input: 'nums = [2,7,11,15], target = 9', output: '[0,1]' },
        { input: 'nums = [3,2,4], target = 6', output: '[1,2]' }
    ];
    const py = 'class Solution:\n    def twoSum(self, nums, target):\n        print("debug")\n        seen = {}\n        for i, x in enumerate(nums):\n            if target - x in seen:\n                return [seen[target - x], i]\n            seen[x] = i\n';
    const js = 'var twoSum = function(nums, target) { console.log("debug"); const m = new Map(); for (let i = 0; i < nums.length; i++) { if (m.has(target - nums[i])) return [m.get(target - nums[i]), i]; m.set(nums[i], i); } };';

    for (const [language, code] of [['python', py], ['javascript', js]]) {
        const res = await codeExecutionService.executeBatch(language, code, cases);
        assert.equal(res.status, 'Accepted', `${language}: ${JSON.stringify(res.cases)}`);
        assert.equal(res.passedCount, 2);
    }
});

test('emailService resolves deliverable sender addresses and avoids placeholder domains', () => {
    const saved = {
        EMAIL_USER: process.env.EMAIL_USER,
        SMTP_USER: process.env.SMTP_USER,
        EMAIL_PASS: process.env.EMAIL_PASS,
        SMTP_PASS: process.env.SMTP_PASS,
        EMAIL_FROM: process.env.EMAIL_FROM,
        SMTP_HOST: process.env.SMTP_HOST
    };
    try {
        process.env.EMAIL_USER = 'founder@gmail.com';
        process.env.EMAIL_PASS = 'app-password-value';
        delete process.env.SMTP_USER;
        delete process.env.SMTP_PASS;
        delete process.env.SMTP_HOST;

        // Placeholder domains fall back to Gmail user for SPF/DMARC alignment
        process.env.EMAIL_FROM = 'Sarathi <no-reply@example.com>';
        assert.equal(emailService.resolveSenderAddress(), 'Sarathi <founder@gmail.com>');

        process.env.EMAIL_FROM = 'Sarathi <no-reply@sarathi.dev>';
        assert.equal(emailService.resolveSenderAddress(), 'Sarathi <founder@gmail.com>');

        delete process.env.EMAIL_FROM;
        assert.equal(emailService.resolveSenderAddress(), 'Sarathi <founder@gmail.com>');
        assert.equal(emailService.getConfigStatus().transportMode, 'gmail');
        assert.equal(emailService.getConfigStatus().passConfigured, true);

        // Custom SMTP respects valid verified domain
        process.env.SMTP_HOST = 'smtp.resend.com';
        process.env.EMAIL_FROM = 'Sarathi <hello@sarathi.co.in>';
        assert.equal(emailService.resolveSenderAddress(), 'Sarathi <hello@sarathi.co.in>');
        assert.equal(emailService.getConfigStatus().transportMode, 'custom_smtp');
    } finally {
        for (const [k, v] of Object.entries(saved)) {
            if (v === undefined) delete process.env[k];
            else process.env[k] = v;
        }
    }
});
