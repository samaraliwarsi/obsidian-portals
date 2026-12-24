import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseTasks } from '../src/utils/taskParser';

test('no tasks', () => {
    assert.deepEqual(parseTasks('just prose'), { total: 0, completed: 0, isComplete: false });
});

test('mixed states', () => {
    const content = ['- [ ] one', '- [x] two', '* [X] three', '+ [ ] four'].join('\n');
    assert.deepEqual(parseTasks(content), { total: 4, completed: 2, isComplete: false });
});

test('all complete reports complete', () => {
    assert.deepEqual(parseTasks('- [x] a\n- [x] b'), { total: 2, completed: 2, isComplete: true });
});

test('none complete is not complete', () => {
    assert.deepEqual(parseTasks('- [ ] a\n- [ ] b'), { total: 2, completed: 0, isComplete: false });
});

test('quoted and checklist variants are counted', () => {
    const content = ['> - [ ] quoted', '- [/] in progress', '- [-] cancelled'].join('\n');
    const stats = parseTasks(content);
    assert.equal(stats.total, 3);
    assert.equal(stats.completed, 0);
});

test('markers that do not begin a line are ignored', () => {
    assert.equal(parseTasks('a checkpoint - [ ] inline, not a task').total, 0);
});

test('parseTasks counts normal and quoted tasks', () => {
    const stats = parseTasks('- [ ] one\n* [x] two\n+ [X] three\n> - [ ] four');
    assert.deepEqual(stats, { total: 4, completed: 2, isComplete: false });
});

test('parseTasks ignores tasks inside backtick and tilde fences', () => {
    const stats = parseTasks([
        '- [ ] outside',
        '```md',
        '- [ ] inside backticks',
        '```',
        '- [x] done outside',
        '~~~',
        '- [x] inside tildes',
        '~~~',
        '- [ ] after',
    ].join('\n'));
    assert.deepEqual(stats, { total: 3, completed: 1, isComplete: false });
});

test('parseTasks handles info strings, longer fences and unclosed fences', () => {
    const stats = parseTasks([
        '```js',
        '- [ ] hidden',
        '````',
        '- [x] visible',
        '~~~',
        '- [ ] unclosed hides the rest',
        '- [x] also hidden',
    ].join('\n'));
    assert.deepEqual(stats, { total: 1, completed: 1, isComplete: true });
});
