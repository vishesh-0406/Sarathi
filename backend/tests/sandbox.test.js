/**
 * Proves each wall of the Docker sandbox by attacking it. Skipped when Docker or the
 * sarathi-runner image is not available (build it: docker build -t sarathi-runner backend/sandbox).
 */
process.env.JWT_SECRET = process.env.JWT_SECRET || 'sandbox-test-secret-at-least-16-chars';
process.env.CODE_RUNNER = 'docker';
process.env.SANDBOX_TEST_SECRET = 'must-not-leak';

const test = require('node:test');
const assert = require('node:assert/strict');
const sandbox = require('../services/sandboxRunner');
const codeExecutionService = require('../services/codeExecutionService');

let available = false;

test.before(async () => {
    available = (await sandbox.checkAvailable()).ok;
});

const skipIfNoDocker = (t) => {
    if (!available) t.skip('Docker sandbox not available');
    return !available;
};

const runPython = (code, expected = '') => codeExecutionService.execute('python', code, '', expected);

test('a normal LeetCode-style solution runs and is graded inside the container', { timeout: 120000 }, async (t) => {
    if (skipIfNoDocker(t)) return;
    const cases = [
        { input: 'nums = [2,7,11,15], target = 9', output: '[0,1]' },
        { input: 'nums = [3,2,4], target = 6', output: '[1,2]' }
    ];
    const py = 'class Solution:\n    def twoSum(self, nums, target):\n        seen = {}\n        for i, x in enumerate(nums):\n            if target - x in seen:\n                return [seen[target - x], i]\n            seen[x] = i\n';
    const res = await codeExecutionService.executeBatch('python', py, cases);
    assert.equal(res.status, 'Accepted', JSON.stringify(res.cases));
});

test('all four languages work in the image', { timeout: 300000 }, async (t) => {
    if (skipIfNoDocker(t)) return;
    const programs = {
        python: 'print(sum([1, 2, 3]))',
        javascript: 'console.log([1, 2, 3].reduce((a, b) => a + b, 0));',
        java: 'public class Main { public static void main(String[] a) { System.out.println(1 + 2 + 3); } }',
        cpp: '#include <iostream>\nint main() { std::cout << 1 + 2 + 3 << std::endl; return 0; }'
    };
    for (const [language, code] of Object.entries(programs)) {
        const res = await codeExecutionService.execute(language, code, '', '6');
        assert.equal(res.status, 'Accepted', `${language}: ${res.status} ${res.error}`);
    }
});

test('wall 1 - no network: code cannot reach the internet', { timeout: 120000 }, async (t) => {
    if (skipIfNoDocker(t)) return;
    const res = await runPython([
        'import socket',
        'try:',
        '    socket.create_connection(("1.1.1.1", 80), timeout=3)',
        '    print("CONNECTED")',
        'except OSError:',
        '    print("BLOCKED")'
    ].join('\n'));
    assert.equal(res.output, 'BLOCKED');
});

test('wall 2 - memory cap: grabbing too much RAM is stopped', { timeout: 120000 }, async (t) => {
    if (skipIfNoDocker(t)) return;
    // Both sizes: one is usually OOM-killed, the other may get stuck at the cap until the time limit
    for (const mb of [600, 2048]) {
        const res = await runPython(`x = bytearray(${mb} * 1024 * 1024)\nprint("ALLOCATED")`);
        assert.notEqual(res.output, 'ALLOCATED');
        assert.equal(res.status, 'Memory Limit Exceeded', `${mb} MB`);
    }
});

test('wall 3 - time limit: an infinite loop is stopped', { timeout: 120000 }, async (t) => {
    if (skipIfNoDocker(t)) return;
    const res = await runPython('while True:\n    pass');
    assert.equal(res.status, 'Time Limit Exceeded');
});

test('wall 4 - secrets: server environment variables are invisible', { timeout: 120000 }, async (t) => {
    if (skipIfNoDocker(t)) return;
    const res = await runPython('import os\nprint(os.environ.get("SANDBOX_TEST_SECRET", "none"), os.environ.get("JWT_SECRET", "none"))');
    assert.equal(res.output, 'none none');
});

test('wall 5 - filesystem: only its own folder is writable, and it runs as a non-root user', { timeout: 120000 }, async (t) => {
    if (skipIfNoDocker(t)) return;
    const res = await runPython([
        'import os',
        'results = [str(os.getuid() != 0)]',
        'for target in ["/etc/hacked", "/home/runner/hacked", "/usr/bin/hacked"]:',
        '    try:',
        '        open(target, "w").write("x")',
        '        results.append("WROTE")',
        '    except OSError:',
        '        results.append("DENIED")',
        'print(" ".join(results))'
    ].join('\n'));
    assert.equal(res.output, 'True DENIED DENIED DENIED');
});

test('wall 6 - process limit: a fork bomb cannot take over the machine', { timeout: 120000 }, async (t) => {
    if (skipIfNoDocker(t)) return;
    const res = await runPython([
        'import os',
        'children = 0',
        'try:',
        '    for _ in range(1000):',
        '        if os.fork() == 0:',
        '            import time; time.sleep(30); os._exit(0)',
        '        children += 1',
        'except OSError:',
        '    pass',
        'print("LIMITED" if children < 1000 else "UNLIMITED")'
    ].join('\n'));
    assert.equal(res.output, 'LIMITED');
});
