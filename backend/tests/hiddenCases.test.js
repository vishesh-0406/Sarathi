/**
 * Verifies the hidden test data the way online judges do: a known-correct reference solution
 * must pass every hidden case of its problem. If someone edits a hidden case incorrectly,
 * this test fails instead of students' correct solutions being marked wrong.
 */
process.env.JWT_SECRET = process.env.JWT_SECRET || 'hidden-test-secret-at-least-16-chars';
process.env.CODE_RUNNER = 'local';

const test = require('node:test');
const assert = require('node:assert/strict');
const codeExecutionService = require('../services/codeExecutionService');
const { CANONICAL_HIDDEN_TEST_CASES } = require('../services/hiddenTestCasesService');

const py = (lines) => lines.join('\n');

// Standard, well-known correct solutions (Python), one per hidden-case group
const REFERENCE_SOLUTIONS = {
    'first unique character': py([
        'class Solution:',
        '    def firstUniqChar(self, s):',
        '        from collections import Counter',
        '        c = Counter(s)',
        '        for i, ch in enumerate(s):',
        '            if c[ch] == 1:',
        '                return i',
        '        return -1'
    ]),
    'subarray sum divisible': py([
        'class Solution:',
        '    def subarraysDivByK(self, nums, k):',
        '        count, prefix, seen = 0, 0, {0: 1}',
        '        for x in nums:',
        '            prefix = (prefix + x) % k',
        '            count += seen.get(prefix, 0)',
        '            seen[prefix] = seen.get(prefix, 0) + 1',
        '        return count'
    ]),
    'kadane': py([
        'class Solution:',
        '    def maxSubArray(self, nums):',
        '        best = cur = nums[0]',
        '        for x in nums[1:]:',
        '            cur = max(x, cur + x)',
        '            best = max(best, cur)',
        '        return best'
    ]),
    'majority element': py([
        'class Solution:',
        '    def majorityElement(self, nums):',
        '        count, cand = 0, None',
        '        for x in nums:',
        '            if count == 0:',
        '                cand = x',
        '            count += 1 if x == cand else -1',
        '        return cand'
    ]),
    // In-place problems: the method returns nothing; the harness judges the modified first argument
    'move zeroes': py([
        'class Solution:',
        '    def moveZeroes(self, nums):',
        '        k = 0',
        '        for x in nums:',
        '            if x != 0:',
        '                nums[k] = x; k += 1',
        '        for i in range(k, len(nums)):',
        '            nums[i] = 0'
    ]),
    'sort colors': py([
        'class Solution:',
        '    def sortColors(self, nums):',
        '        lo, mid, hi = 0, 0, len(nums) - 1',
        '        while mid <= hi:',
        '            if nums[mid] == 0:',
        '                nums[lo], nums[mid] = nums[mid], nums[lo]; lo += 1; mid += 1',
        '            elif nums[mid] == 1:',
        '                mid += 1',
        '            else:',
        '                nums[mid], nums[hi] = nums[hi], nums[mid]; hi -= 1'
    ]),
    'next permutation': py([
        'class Solution:',
        '    def nextPermutation(self, nums):',
        '        i = len(nums) - 2',
        '        while i >= 0 and nums[i] >= nums[i + 1]:',
        '            i -= 1',
        '        if i >= 0:',
        '            j = len(nums) - 1',
        '            while nums[j] <= nums[i]:',
        '                j -= 1',
        '            nums[i], nums[j] = nums[j], nums[i]',
        '        nums[i + 1:] = reversed(nums[i + 1:])'
    ]),
    'trapping rain water': py([
        'class Solution:',
        '    def trap(self, height):',
        '        l, r, lm, rm, water = 0, len(height) - 1, 0, 0, 0',
        '        while l < r:',
        '            if height[l] < height[r]:',
        '                lm = max(lm, height[l]); water += lm - height[l]; l += 1',
        '            else:',
        '                rm = max(rm, height[r]); water += rm - height[r]; r -= 1',
        '        return water'
    ]),
    'valid palindrome': py([
        'class Solution:',
        '    def isPalindrome(self, s):',
        '        t = [c.lower() for c in s if c.isalnum()]',
        '        return t == t[::-1]'
    ]),
    'palindrome number': py([
        'class Solution:',
        '    def isPalindrome(self, x):',
        '        return x >= 0 and str(x) == str(x)[::-1]'
    ]),
    'single number': py([
        'class Solution:',
        '    def singleNumber(self, nums):',
        '        r = 0',
        '        for x in nums:',
        '            r ^= x',
        '        return r'
    ]),
    'binary search': py([
        'class Solution:',
        '    def search(self, nums, target):',
        '        lo, hi = 0, len(nums) - 1',
        '        while lo <= hi:',
        '            mid = (lo + hi) // 2',
        '            if nums[mid] == target: return mid',
        '            if nums[mid] < target: lo = mid + 1',
        '            else: hi = mid - 1',
        '        return -1'
    ]),
    'climbing stairs': py([
        'class Solution:',
        '    def climbStairs(self, n):',
        '        a, b = 1, 1',
        '        for _ in range(n):',
        '            a, b = b, a + b',
        '        return a'
    ]),
    'coin change': py([
        'class Solution:',
        '    def coinChange(self, coins, amount):',
        '        dp = [0] + [float("inf")] * amount',
        '        for a in range(1, amount + 1):',
        '            for c in coins:',
        '                if c <= a: dp[a] = min(dp[a], dp[a - c] + 1)',
        '        return dp[amount] if dp[amount] != float("inf") else -1'
    ]),
    'longest common prefix': py([
        'class Solution:',
        '    def longestCommonPrefix(self, strs):',
        '        prefix = strs[0] if strs else ""',
        '        for s in strs[1:]:',
        '            while not s.startswith(prefix): prefix = prefix[:-1]',
        '        return prefix'
    ]),
    'product of array': py([
        'class Solution:',
        '    def productExceptSelf(self, nums):',
        '        n = len(nums); out = [1] * n; left = 1',
        '        for i in range(n):',
        '            out[i] = left; left *= nums[i]',
        '        right = 1',
        '        for i in range(n - 1, -1, -1):',
        '            out[i] *= right; right *= nums[i]',
        '        return out'
    ]),
    'anagram': py([
        'class Solution:',
        '    def isAnagram(self, s, t):',
        '        return sorted(s) == sorted(t)'
    ]),
    'remove duplicates': py([
        'class Solution:',
        '    def removeDuplicates(self, nums):',
        '        k = 0',
        '        for x in nums:',
        '            if k == 0 or nums[k - 1] != x:',
        '                nums[k] = x; k += 1',
        '        return k'
    ]),
    'stock': py([
        'class Solution:',
        '    def maxProfit(self, prices):',
        '        low, best = float("inf"), 0',
        '        for p in prices:',
        '            low = min(low, p); best = max(best, p - low)',
        '        return best'
    ]),
    'boats to save people': py([
        'class Solution:',
        '    def numRescueBoats(self, people, limit):',
        '        people.sort(); i, j, boats = 0, len(people) - 1, 0',
        '        while i <= j:',
        '            if people[i] + people[j] <= limit: i += 1',
        '            j -= 1; boats += 1',
        '        return boats'
    ]),
    '3sum': py([
        'class Solution:',
        '    def threeSum(self, nums):',
        '        nums.sort(); res = []',
        '        for i in range(len(nums) - 2):',
        '            if i and nums[i] == nums[i - 1]: continue',
        '            l, r = i + 1, len(nums) - 1',
        '            while l < r:',
        '                s = nums[i] + nums[l] + nums[r]',
        '                if s < 0: l += 1',
        '                elif s > 0: r -= 1',
        '                else:',
        '                    res.append([nums[i], nums[l], nums[r]])',
        '                    while l < r and nums[l] == nums[l + 1]: l += 1',
        '                    l += 1; r -= 1',
        '        return res'
    ]),
    'container with most water': py([
        'class Solution:',
        '    def maxArea(self, height):',
        '        l, r, best = 0, len(height) - 1, 0',
        '        while l < r:',
        '            best = max(best, (r - l) * min(height[l], height[r]))',
        '            if height[l] < height[r]: l += 1',
        '            else: r -= 1',
        '        return best'
    ]),
    'house robber': py([
        'class Solution:',
        '    def rob(self, nums):',
        '        a, b = 0, 0',
        '        for x in nums:',
        '            a, b = b, max(b, a + x)',
        '        return b'
    ]),
    'jump game': py([
        'class Solution:',
        '    def canJump(self, nums):',
        '        reach = 0',
        '        for i, x in enumerate(nums):',
        '            if i > reach: return False',
        '            reach = max(reach, i + x)',
        '        return True'
    ]),
    'excel sheet': py([
        'class Solution:',
        '    def titleToNumber(self, columnTitle):',
        '        n = 0',
        '        for ch in columnTitle:',
        '            n = n * 26 + (ord(ch) - 64)',
        '        return n'
    ]),
    'edit distance': py([
        'class Solution:',
        '    def minDistance(self, word1, word2):',
        '        m, n = len(word1), len(word2)',
        '        dp = [[0] * (n + 1) for _ in range(m + 1)]',
        '        for i in range(m + 1): dp[i][0] = i',
        '        for j in range(n + 1): dp[0][j] = j',
        '        for i in range(1, m + 1):',
        '            for j in range(1, n + 1):',
        '                if word1[i - 1] == word2[j - 1]: dp[i][j] = dp[i - 1][j - 1]',
        '                else: dp[i][j] = 1 + min(dp[i - 1][j], dp[i][j - 1], dp[i - 1][j - 1])',
        '        return dp[m][n]'
    ]),
    'two sum': py([
        'class Solution:',
        '    def twoSum(self, nums, target):',
        '        seen = {}',
        '        for i, x in enumerate(nums):',
        '            if target - x in seen: return [seen[target - x], i]',
        '            seen[x] = i'
    ]),
    'fizzbuzz': py([
        'class Solution:',
        '    def fizzBuzz(self, n):',
        '        return ["FizzBuzz" if i % 15 == 0 else "Fizz" if i % 3 == 0 else "Buzz" if i % 5 == 0 else str(i) for i in range(1, n + 1)]'
    ])
};
REFERENCE_SOLUTIONS['maximum subarray'] = REFERENCE_SOLUTIONS.kadane;

test('every hidden-case group has a reference solution', () => {
    const missing = Object.keys(CANONICAL_HIDDEN_TEST_CASES).filter(k => !REFERENCE_SOLUTIONS[k]);
    assert.deepEqual(missing, [], `groups without a reference solution: ${missing.join(', ')}`);
});

for (const [group, cases] of Object.entries(CANONICAL_HIDDEN_TEST_CASES)) {
    test(`hidden cases for "${group}" are all correct`, { timeout: 60000 }, async (t) => {
        const solution = REFERENCE_SOLUTIONS[group];
        if (!solution) {
            t.skip('no reference solution');
            return;
        }
        const res = await codeExecutionService.executeBatch('python', solution, cases);
        const wrong = res.cases.filter(c => !c.passed).map(c => `${c.input} expected ${c.expected}, correct answer is ${c.output}`);
        assert.deepEqual(wrong, [], `${group}:\n${wrong.join('\n')}`);
    });
}
