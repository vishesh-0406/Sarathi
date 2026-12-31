/**
 * Runs one program for the code runner, either inside a throwaway Docker container
 * (CODE_RUNNER=docker, the default) or directly on this machine (CODE_RUNNER=local, for
 * development without Docker).
 *
 * Every submission gets its own temporary folder (workDir). Commands and arguments refer to
 * files *inside* that folder, so the same call works in both modes:
 *     run({ workDir, command: 'python', args: ['main.py'], timeoutMs: 4500 })
 *
 * Docker mode isolation (each flag is one "wall" around the student's code):
 *   --network none                   no internet: can't send data out or download anything
 *   --memory / --memory-swap         RAM cap; going over kills the program (exit 137)
 *   --cpus                           at most one CPU core, so the server stays responsive
 *   --pids-limit                     caps processes/threads: a fork bomb dies harmlessly
 *   --read-only + --tmpfs /tmp       the container's own files can't be changed; /tmp is in-memory
 *   --cap-drop ALL, no-new-privileges  no special Linux privileges, ever
 *   --user 10001                     an unprivileged user, never root
 *   -v workDir:/code                 the ONLY host folder it can see: this submission's files
 *   --rm                             the container is deleted when the run ends
 *   timeout (inside the container)   the program's own time limit, separate from container start-up
 */
const { execFile } = require('child_process');
const crypto = require('crypto');
const path = require('path');
const fs = require('fs');

const MODE = () => (process.env.CODE_RUNNER || 'docker').toLowerCase();
const IMAGE = process.env.SANDBOX_IMAGE || 'sarathi-runner';

const LIMITS = {
    memory: process.env.SANDBOX_MEMORY || '512m',
    cpus: process.env.SANDBOX_CPUS || '1',
    pids: process.env.SANDBOX_PIDS || '128'
};

// Extra time allowed for creating/starting/removing the container, on top of the program's limit
const STARTUP_ALLOWANCE_MS = 15000;

// Exit codes can't tell "too slow" from "too much memory": a program stuck at the memory cap may
// thrash until the time limit, and `timeout` force-kills (137) look like OOM kills (137). So after
// the program ends, read the kernel's own counters for this container (cgroup v2 memory.events and
// memory.peak vs memory.max, since WSL2/reclaim can stall just below the cap without firing oom_kill).
// Uses a per-run random marker so submitted code cannot spoof Memory Limit Exceeded via stderr.
function buildRunWrapper(memoryMarker) {
    return [
        'timeout -k 1 "$0" "$@"',
        'code=$?',
        "oom=$(sed -n 's/^oom_kill //p' /sys/fs/cgroup/memory.events 2>/dev/null)",
        "hits=$(sed -n 's/^max //p' /sys/fs/cgroup/memory.events 2>/dev/null)",
        'peak=$(cat /sys/fs/cgroup/memory.peak 2>/dev/null)',
        'limit=$(cat /sys/fs/cgroup/memory.max 2>/dev/null)',
        'near_cap=0',
        'if [ "$code" -ne 0 ] && [ -n "$peak" ] && [ -n "$limit" ] && [ "$limit" != "max" ]; then',
        '  peak_k=$((peak / 1024)); limit_k=$((limit / 1024))',
        '  if [ "$limit_k" -gt 0 ] && [ $((peak_k * 20)) -ge $((limit_k * 19)) ]; then near_cap=1; fi',
        'fi',
        `if [ "\${oom:-0}" -gt 0 ] || [ "$near_cap" -eq 1 ] || { [ "$code" -ne 0 ] && [ "\${hits:-0}" -gt 0 ]; }; then echo ${memoryMarker} >&2; fi`,
        'exit $code'
    ].join('\n');
}

// Program names inside the Linux image (Windows uses `python`, Debian uses `python3`)
const DOCKER_COMMANDS = { python: 'python3' };

// Only these variables reach programs in local mode, so server secrets
// (JWT_SECRET, MONGO_URI, SMTP credentials) are never visible to submitted code.
const CHILD_ENV_WHITELIST = new Set([
    'PATH', 'PATHEXT', 'SYSTEMROOT', 'WINDIR', 'COMSPEC', 'TEMP', 'TMP', 'TMPDIR',
    'HOME', 'USERPROFILE', 'JAVA_HOME', 'LANG', 'LC_ALL',
    'NUMBER_OF_PROCESSORS', 'PROCESSOR_ARCHITECTURE'
]);

function localEnv(extraPathDir) {
    const env = { PYTHONIOENCODING: 'utf-8' };
    for (const key of Object.keys(process.env)) {
        if (CHILD_ENV_WHITELIST.has(key.toUpperCase())) env[key] = process.env[key];
    }
    if (extraPathDir) {
        const pathKey = Object.keys(env).find(k => k.toUpperCase() === 'PATH') || 'PATH';
        env[pathKey] = extraPathDir + path.delimiter + (env[pathKey] || '');
    }
    return env;
}

// Starts the process, feeds stdin (always closing it so programs never wait forever),
// and resolves with the same shape as child_process callbacks.
function spawnAndCollect(file, args, options, stdin) {
    return new Promise((resolve) => {
        const child = execFile(file, args, options, (error, stdout, stderr) => {
            resolve({ error, stdout: String(stdout || ''), stderr: String(stderr || '') });
        });
        if (child.stdin) {
            child.stdin.on('error', () => {}); // program exited before reading its input
            if (stdin) child.stdin.write(stdin);
            child.stdin.end();
        }
    });
}

async function runLocal({ workDir, command, args = [], stdin, timeoutMs, maxBuffer, localCommand, localPathDir }) {
    return spawnAndCollect(localCommand || command, args, {
        cwd: workDir,
        timeout: timeoutMs,
        maxBuffer,
        env: localEnv(localPathDir),
        windowsHide: true
    }, stdin);
}

// `cpus` can be raised for trusted compile steps (javac/g++): only the compiler runs there, never
// the student's program, and a 1-core JVM start-up alone can exceed the compile time limit.
async function runDocker({ workDir, command, args = [], stdin, timeoutMs, maxBuffer, cpus = LIMITS.cpus }) {
    // Allow container uid 10001 to read/write the 0700 temp folder on Linux
    if (process.platform !== 'win32') fs.chmodSync(workDir, 0o777);
    const name = `sarathi-run-${crypto.randomBytes(6).toString('hex')}`;
    const memoryMarker = `SARATHI_MEM_${crypto.randomBytes(6).toString('hex')}`;
    const runWrapper = buildRunWrapper(memoryMarker);
    const seconds = (timeoutMs / 1000).toFixed(1);
    const dockerArgs = [
        'run', '--rm', '-i', '--name', name,
        '--network', 'none',
        '--memory', LIMITS.memory, '--memory-swap', LIMITS.memory,
        '--cpus', String(cpus),
        '--pids-limit', LIMITS.pids,
        '--read-only', '--tmpfs', '/tmp:rw,exec,size=64m',
        '--cap-drop', 'ALL', '--security-opt', 'no-new-privileges',
        '--user', '10001:10001',
        '-v', `${workDir}:/code`, '-w', '/code',
        '-e', 'HOME=/tmp', '-e', 'PYTHONIOENCODING=utf-8',
        IMAGE,
        // runWrapper: `timeout` (exit 124 when too slow; -k KILLs 1 s later if needed), then the
        // memory check. "$0" is the time limit and "$@" the program with its arguments.
        'sh', '-c', runWrapper, seconds,
        DOCKER_COMMANDS[command] || command, ...args
    ];

    const result = await spawnAndCollect('docker', dockerArgs, {
        timeout: timeoutMs + STARTUP_ALLOWANCE_MS,
        maxBuffer,
        windowsHide: true
    }, stdin);

    const hitMemoryCap = result.stderr.includes(memoryMarker);
    if (hitMemoryCap) {
        result.stderr = result.stderr.split(memoryMarker).join('').trim();
    }

    const { error } = result;
    if (error) {
        if (error.killed) {
            // The docker CLI itself was stopped; make sure the container doesn't keep running
            execFile('docker', ['rm', '-f', name], () => {});
        }
        if (hitMemoryCap) {
            error.memoryExceeded = true;   // reported as Memory Limit Exceeded
            error.killed = false;
        } else if (error.code === 124 || error.code === 137) {
            error.killed = true;           // reported as Time Limit Exceeded
        }
    }
    return result;
}

/**
 * Runs `command args...` inside `workDir`. Resolves { error, stdout, stderr } where `error`
 * mirrors child_process: null on success, with `.killed` on timeout and `.memoryExceeded`
 * when the sandbox's memory cap was hit.
 */
function run(options) {
    return MODE() === 'local' ? runLocal(options) : runDocker(options);
}

let availability = { checkedAt: 0, ok: false, reason: '' };

/**
 * In Docker mode, checks (and caches for 30 s) that the engine is running and the image exists,
 * so a missing sandbox gives a clear message instead of confusing runtime errors.
 */
async function checkAvailable() {
    if (MODE() === 'local') return { ok: true, mode: 'local' };
    if (Date.now() - availability.checkedAt < 30000) return availability;

    const { error, stderr } = await spawnAndCollect('docker', ['image', 'inspect', '--format', '{{.Id}}', IMAGE], { timeout: 15000, windowsHide: true });
    let reason = '';
    if (error) {
        if (error.code === 'ENOENT') reason = 'Docker is not installed on the server.';
        else if (/No such image/i.test(stderr)) reason = `The code-runner image is missing. Build it with: docker build -t ${IMAGE} backend/sandbox`;
        else reason = 'Docker is not running. Start Docker Desktop (or set CODE_RUNNER=local for development).';
    }
    availability = { checkedAt: Date.now(), ok: !error, reason, mode: 'docker' };
    return availability;
}

module.exports = { run, checkAvailable, localEnv, mode: MODE, LIMITS };
