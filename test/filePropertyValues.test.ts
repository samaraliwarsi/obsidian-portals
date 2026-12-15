import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
    FILE_PROPERTIES,
    formatFilePropertyValues,
    getFilePropertyDefinition,
    isAppearanceRuleComplete,
    listFilePropertyDefinitions,
    matchFileProperty,
    matchesExtension,
    parseExtensionList,
    splitExtensionList,
} from '../src/utils/filePropertyValues';
import type { AppearanceRule } from '../src/types';

test('extension lists are normalised from plain comma input', () => {
    assert.deepEqual(splitExtensionList('md, pdf'), ['md', 'pdf']);
    assert.deepEqual(splitExtensionList('{ MD, .PDF }'), ['md', 'pdf']);
    assert.deepEqual(splitExtensionList('md, md,  PDF,,png'), ['md', 'pdf', 'png']);
});

test('extension parsing reports syntax errors and unknown extensions', () => {
    const known = new Set(['md', 'pdf']);
    assert.deepEqual(parseExtensionList('', known).error, 'Enter at least one extension, for example md, pdf.');
    assert.equal(parseExtensionList('md, pdf', known).error, null);
    assert.deepEqual(parseExtensionList('md, canvas', known).unknown, ['canvas']);
    assert.equal(parseExtensionList('md, pdf', known).unknown.length, 0);
    assert.match(parseExtensionList('md, bad/ext', known).error ?? '', /Not a valid extension/);
});

test('extension matching is case-insensitive', () => {
    assert.equal(matchesExtension('MD', ['md', 'pdf']), true);
    assert.equal(matchesExtension('pdf', ['md']), false);
});

test('blank editor rows are not complete rules', () => {
    const base: AppearanceRule = { id: 'r', property: '', value: '', icon: '', color: '' };
    assert.equal(isAppearanceRuleComplete(base), false);
    assert.equal(isAppearanceRuleComplete({ ...base, property: 'category', value: 'Animation' }), true);
    assert.equal(isAppearanceRuleComplete({ ...base, property: '', value: '' }), false);
    assert.equal(isAppearanceRuleComplete({ ...base, fileProperty: 'extension', fileValues: [] }), false);
    assert.equal(isAppearanceRuleComplete({ ...base, fileProperty: 'extension', fileValues: ['md'] }), true);
});
test('file property registry drives extension parsing, matching and grouping', () => {
    const definition = getFilePropertyDefinition('extension');
    assert.ok(definition);
    assert.equal(definition.id, 'extension');
    assert.equal(definition.label, 'Extension');
    assert.ok(listFilePropertyDefinitions().some(item => item.id === 'extension'));
    assert.equal(getFilePropertyDefinition('missing'), undefined);

    const files = [{ extension: 'md' }, { extension: 'pdf' }];
    const parsed = definition.parse('md, canvas', files);
    assert.deepEqual(parsed.values, ['md', 'canvas']);
    assert.deepEqual(parsed.unknown, ['canvas']);
    assert.equal(parsed.error, null);
    assert.match(definition.describeUnknown?.(['averyveryverylongextensionname']) ?? '', /…/);

    assert.equal(matchFileProperty('extension', { extension: 'MD' }, ['md']), true);
    assert.equal(matchFileProperty('extension', { extension: 'pdf' }, ['md']), false);
    assert.equal(formatFilePropertyValues('extension', ['md', 'pdf']), 'md, pdf');
    assert.equal(FILE_PROPERTIES.extension.clinicGroupValue?.({ extension: 'md' }), 'md');
    assert.equal(FILE_PROPERTIES.extension.clinicGroupValue?.({ extension: '' }), 'None');
});
