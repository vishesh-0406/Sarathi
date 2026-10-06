/**
 * Minimal JSON-schema validator for the subset used by EXTRACTION_SCHEMA
 * (type, enum, required, properties, additionalProperties:false, items, anyOf).
 * Returns a list of error strings; empty means valid.
 */
function typeOf(value) {
    if (value === null) return 'null';
    if (Array.isArray(value)) return 'array';
    if (Number.isInteger(value)) return 'integer';
    return typeof value;
}

function validate(schema, value, path = '$') {
    if (schema.anyOf) {
        const ok = schema.anyOf.some(option => validate(option, value, path).length === 0);
        return ok ? [] : [`${path}: does not match any allowed shape`];
    }

    const actual = typeOf(value);
    const expected = schema.type;
    const typeOk = expected === actual || (expected === 'number' && actual === 'integer');
    if (expected && !typeOk) return [`${path}: expected ${expected}, got ${actual}`];

    if (schema.enum && !schema.enum.includes(value)) {
        return [`${path}: ${JSON.stringify(value)} is not one of the allowed values`];
    }

    const errors = [];
    if (expected === 'object') {
        for (const key of schema.required || []) {
            if (!(key in value)) errors.push(`${path}.${key}: missing`);
        }
        for (const [key, child] of Object.entries(value)) {
            const childSchema = schema.properties?.[key];
            if (!childSchema) {
                if (schema.additionalProperties === false) errors.push(`${path}.${key}: unexpected field`);
                continue;
            }
            errors.push(...validate(childSchema, child, `${path}.${key}`));
        }
    }
    if (expected === 'array' && schema.items) {
        value.forEach((item, i) => errors.push(...validate(schema.items, item, `${path}[${i}]`)));
    }
    return errors;
}

module.exports = { validate };
