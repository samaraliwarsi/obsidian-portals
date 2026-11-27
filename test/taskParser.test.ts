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
