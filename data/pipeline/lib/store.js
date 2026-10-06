const fs = require('fs');
const path = require('path');

const readJson = (file, fallback) => {
    try {
        return JSON.parse(fs.readFileSync(file, 'utf-8'));
    } catch (err) {
        if (err.code === 'ENOENT') return fallback;
        throw err;
    }
};

// Write to a temp file first so an interrupted run never leaves a half-written JSON file
const writeJson = (file, data) => {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    const tmp = `${file}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(data, null, 2) + '\n');
    fs.renameSync(tmp, file);
};

module.exports = { readJson, writeJson };
