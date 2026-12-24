import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
    buildBaseFolderFilterExpression,
    escapeBaseStringLiteral,
    yamlSingleQuote,
} from '../src/utils/baseFilters';

test('Bases filter expressions escape quotes and backslashes', () => {
    assert.equal(escapeBaseStringLiteral('Notes/O\'Brien "Quoted"'), 'Notes/O\'Brien \\"Quoted\\"');
    assert.equal(escapeBaseStringLiteral('a\\b'), 'a\\\\b');
    const expr = buildBaseFolderFilterExpression('Notes/O\'Brien "Quoted"');
    assert.equal(expr, 'file.inFolder("Notes/O\'Brien \\"Quoted\\"")');
});

test('YAML single-quoted scalars double apostrophes', () => {
    assert.equal(yamlSingleQuote("file.inFolder(\"O'Brien\")"), "'file.inFolder(\"O''Brien\")'");
});
