// Fail fast: never sign tokens with a secret that is committed to the repository
const JWT_SECRET = process.env.JWT_SECRET;

if (!JWT_SECRET || JWT_SECRET.length < 16) {
    throw new Error('JWT_SECRET must be set in backend/.env (at least 16 characters).');
}

module.exports = { JWT_SECRET };
