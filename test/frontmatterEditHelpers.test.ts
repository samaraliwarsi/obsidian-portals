import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
    applyFrontmatterMutation,
    collectPropertyValueOptions,
    collectTypedPropertyValues,
    findOriginalScalarValue,
    inferPropertyType,
    mergeInlineListValue,
    toDatetimeLocalValue,
} from '../src/utils/frontmatterEditHelpers';

test('adding an existing tag appends only that tag without copying sibling tags from other files', () => {
    const note5: Record<string, unknown> = { tags: ['azmeen', '3diculous', 'contextnote'] };
    const note6: Record<string, unknown> = { tags: ['help', 'clippings'] };
    const vaultFms = [note6, note5];

    const originalScalarValue = findOriginalScalarValue('tags', 'clippings', vaultFms, 'YYYY-MM-DD');
    assert.equal(originalScalarValue, 'clippings');

    const changed = applyFrontmatterMutation(note5, {
        op: 'add',
        propertyName: 'tags',
        propertyType: 'list',
        value: 'clippings',
        propertyIsExisting: true,
        valueIsExisting: true,
        originalScalarValue,
        dateDisplayFormat: 'YYYY-MM-DD',
    });

    assert.equal(changed, true);
    assert.deepEqual(note5.tags, ['azmeen', '3diculous', 'contextnote', 'clippings']);
    assert.deepEqual(note6.tags, ['help', 'clippings']);

    // Adding an already-present tag is a no-op
    const duplicateChanged = applyFrontmatterMutation(note5, {
        op: 'add',
        propertyName: 'tags',
        propertyType: 'list',
        value: 'clippings',
        propertyIsExisting: true,
        valueIsExisting: true,
        originalScalarValue,
        dateDisplayFormat: 'YYYY-MM-DD',
    });
    assert.equal(duplicateChanged, false);
    assert.deepEqual(note5.tags, ['azmeen', '3diculous', 'contextnote', 'clippings']);
});

test('custom typed tags strip leading #, promote legacy scalar tags, and preserve commas in existing aliases', () => {
    const legacyNote: Record<string, unknown> = { tags: 'solo' };
    const changed = applyFrontmatterMutation(legacyNote, {
        op: 'add',
        propertyName: 'tags',
        propertyType: 'list',
        value: '#alpha, beta, #alpha',
        propertyIsExisting: true,
        valueIsExisting: false,
        dateDisplayFormat: 'YYYY-MM-DD',
    });
    assert.equal(changed, true);
    assert.deepEqual(legacyNote.tags, ['solo', 'alpha', 'beta']);

    // Existing alias containing a comma is added as one entry when picked from dropdown
    const aliasNote: Record<string, unknown> = { aliases: ['Primary'] };
    const aliasChanged = applyFrontmatterMutation(aliasNote, {
        op: 'add',
        propertyName: 'aliases',
        propertyType: 'list',
        value: 'Warsi, Samar',
        propertyIsExisting: true,
        valueIsExisting: true,
        originalScalarValue: 'Warsi, Samar',
        dateDisplayFormat: 'YYYY-MM-DD',
    });
    assert.equal(aliasChanged, true);
    assert.deepEqual(aliasNote.aliases, ['Primary', 'Warsi, Samar']);
});

test('removing a specific list value filters only matches and passes non-matching files through silently', () => {
    const withMultiple: Record<string, unknown> = { tags: ['azmeen', 'clippings'] };
    const withOnlyTarget: Record<string, unknown> = { tags: ['clippings'] };
    const withoutTarget: Record<string, unknown> = { tags: ['azmeen'] };
    const withoutProp: Record<string, unknown> = { status: 'open' };

    const baseParams = {
        op: 'remove' as const,
        propertyName: 'tags',
        propertyType: 'list' as const,
        value: 'clippings',
        propertyIsExisting: true,
        valueIsExisting: true,
        dateDisplayFormat: 'YYYY-MM-DD' as const,
    };

    assert.equal(applyFrontmatterMutation(withMultiple, baseParams), true);
    assert.deepEqual(withMultiple.tags, ['azmeen']);

    assert.equal(applyFrontmatterMutation(withOnlyTarget, baseParams), true);
    assert.equal('tags' in withOnlyTarget, false);

    assert.equal(applyFrontmatterMutation(withoutTarget, baseParams), false);
    assert.deepEqual(withoutTarget.tags, ['azmeen']);

    assert.equal(applyFrontmatterMutation(withoutProp, baseParams), false);
    assert.deepEqual(withoutProp, { status: 'open' });
});

test('removing a scalar property with a value deletes only when matching; empty value deletes unconditionally', () => {
    const draftNote: Record<string, unknown> = { status: 'draft' };
    const publishedNote: Record<string, unknown> = { status: 'published' };
    const noStatusNote: Record<string, unknown> = { title: 'Note' };

    const conditionalRemove = {
        op: 'remove' as const,
        propertyName: 'status',
        propertyType: 'string' as const,
        value: 'draft',
        propertyIsExisting: true,
        valueIsExisting: true,
        dateDisplayFormat: 'YYYY-MM-DD' as const,
    };

    assert.equal(applyFrontmatterMutation(draftNote, conditionalRemove), true);
    assert.equal('status' in draftNote, false);

    assert.equal(applyFrontmatterMutation(publishedNote, conditionalRemove), false);
    assert.equal(publishedNote.status, 'published');

    assert.equal(applyFrontmatterMutation(noStatusNote, conditionalRemove), false);

    // Empty value removes the entire property regardless of current value
    const unconditionalRemove = { ...conditionalRemove, value: '', valueIsExisting: false };
    assert.equal(applyFrontmatterMutation(publishedNote, unconditionalRemove), true);
    assert.equal('status' in publishedNote, false);
});

test('date display formats round-trip cleanly without MM-DD-YYYY vs DD-MM-YYYY ambiguity', () => {
    const vaultFms = [
        { remind_at: '2026-04-05' },
        { remind_at: null },
    ];

    assert.equal(inferPropertyType('remind_at', vaultFms), 'date');
    const { options, displayToRaw } = collectPropertyValueOptions('remind_at', 'date', vaultFms, 'MM-DD-YYYY');
    assert.deepEqual(options, ['04-05-2026']);
    assert.equal(displayToRaw.get('04-05-2026'), '2026-04-05');

    const original = findOriginalScalarValue('remind_at', '04-05-2026', vaultFms, 'MM-DD-YYYY', displayToRaw);
    assert.equal(original, '2026-04-05');

    const target: Record<string, unknown> = {};
    assert.equal(applyFrontmatterMutation(target, {
        op: 'add',
        propertyName: 'remind_at',
        propertyType: 'date',
        value: '04-05-2026',
        propertyIsExisting: true,
        valueIsExisting: true,
        originalScalarValue: original,
        dateDisplayFormat: 'MM-DD-YYYY',
        displayToRaw,
    }), true);
    assert.equal(target.remind_at, '2026-04-05');

    // Conditional remove matches formatted display date and ignores non-matching dates
    const otherDate: Record<string, unknown> = { remind_at: '2026-05-04' };
    assert.equal(applyFrontmatterMutation(otherDate, {
        op: 'remove',
        propertyName: 'remind_at',
        propertyType: 'date',
        value: '04-05-2026',
        propertyIsExisting: true,
        valueIsExisting: true,
        dateDisplayFormat: 'MM-DD-YYYY',
        displayToRaw,
    }), false);
    assert.equal(otherDate.remind_at, '2026-05-04');

    assert.equal(applyFrontmatterMutation(target, {
        op: 'remove',
        propertyName: 'remind_at',
        propertyType: 'date',
        value: '04-05-2026',
        propertyIsExisting: true,
        valueIsExisting: true,
        dateDisplayFormat: 'MM-DD-YYYY',
        displayToRaw,
    }), true);
    assert.equal('remind_at' in target, false);
});

test('inferPropertyType handles built-in lists, mixed scalar/array properties, and datetimes', () => {
    assert.equal(inferPropertyType('tags', []), 'list');
    assert.equal(inferPropertyType('aliases', [{ aliases: 'single-alias' }]), 'list');
    assert.equal(inferPropertyType('cssclasses', []), 'list');
    assert.equal(inferPropertyType('projects', [{ projects: 'Portals' }, { projects: ['Portals', 'Docs'] }]), 'list');
    assert.equal(inferPropertyType('priority', [{ priority: null }, { priority: 2 }]), 'number');
    assert.equal(inferPropertyType('published', [{ published: false }]), 'boolean');
    assert.equal(inferPropertyType('updated_at', [{ updated_at: '2026-04-17T14:30' }]), 'datetime');
    assert.equal(toDatetimeLocalValue('2026-04-17 14:30'), '2026-04-17T14:30');
    assert.equal(toDatetimeLocalValue('2026-04-17T09:15:00Z'), '2026-04-17T09:15:00');
});

test('typed inline choices preserve original scalar types and raw ISO dates', () => {
    const frontmatters = [
        { priority: 2, stage: 'Phase 3', tags: ['a', 'b'], due: '2026-10-25' },
        { priority: 1, stage: 'Phase 2', tags: 'legacy', due: '2026-11-01' },
    ];
    const choices = collectTypedPropertyValues('priority', frontmatters, 'MM-DD-YYYY');
    assert.equal(choices.get('2'), 2);
    assert.equal(choices.get('1'), 1);

    const stages = collectTypedPropertyValues('stage', frontmatters, 'MM-DD-YYYY');
    assert.equal(stages.get('Phase 3'), 'Phase 3');

    const tags = collectTypedPropertyValues('tags', frontmatters, 'MM-DD-YYYY');
    assert.equal(tags.get('a'), 'a');
    assert.equal(tags.get('legacy'), 'legacy');

    const due = collectTypedPropertyValues('due', frontmatters, 'MM-DD-YYYY');
    assert.equal(due.get('10-25-2026'), '2026-10-25');
    assert.equal(due.get('11-01-2026'), '2026-11-01');
});

test('inline list edits preserve existing items while adding new values', () => {
    const original = ['a', 'b', 'c'];
    assert.deepEqual(mergeInlineListValue(original, 'd'), ['a', 'b', 'c', 'd']);
    assert.deepEqual(mergeInlineListValue(original, 'b'), ['a', 'b', 'c']);
    assert.deepEqual(mergeInlineListValue(original, 2), ['a', 'b', 'c', 2]);
    assert.deepEqual(mergeInlineListValue(2, '2'), [2]);
    assert.deepEqual(mergeInlineListValue('legacy', 'new'), ['legacy', 'new']);
    assert.deepEqual(mergeInlineListValue(undefined, 'new'), ['new']);
    assert.deepEqual(original, ['a', 'b', 'c']);
});

test('empty property or empty add value never corrupts frontmatter', () => {
    const fm: Record<string, unknown> = { priority: 5, published: true };

    assert.equal(applyFrontmatterMutation(fm, {
        op: 'add',
        propertyName: '   ',
        propertyType: 'string',
        value: 'abc',
        propertyIsExisting: false,
        valueIsExisting: false,
        dateDisplayFormat: 'YYYY-MM-DD',
    }), false);

    assert.equal(applyFrontmatterMutation(fm, {
        op: 'add',
        propertyName: 'priority',
        propertyType: 'number',
        value: '   ',
        propertyIsExisting: true,
        valueIsExisting: false,
        dateDisplayFormat: 'YYYY-MM-DD',
    }), false);

    assert.deepEqual(fm, { priority: 5, published: true });
});
