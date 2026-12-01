import { describe, expect, it } from 'vitest';
import { parseQuestionId } from './parse-question-id';

const UUID = '00000000-0000-0000-0000-000000000001';

function formWithId(value: string): FormData {
  const formData = new FormData();
  formData.set('id', value);
  return formData;
}

describe('parseQuestionId', () => {
  it('accepts a UUID', () => {
    expect(parseQuestionId(formWithId(UUID))).toEqual({ ok: true, id: UUID });
  });

  it('lowercases uppercase UUIDs', () => {
    expect(parseQuestionId(formWithId(UUID.toUpperCase()))).toEqual({
      ok: true,
      id: UUID,
    });
  });

  it('ignores extra fields', () => {
    const formData = formWithId(UUID);
    formData.set('subject', 'english');
    expect(parseQuestionId(formData)).toEqual({ ok: true, id: UUID });
  });

  it.each([
    ['missing', new FormData()],
    ['empty', formWithId('')],
    ['non UUID', formWithId('not-a-uuid')],
    ['UUID with trailing text', formWithId(`${UUID}extra`)],
  ])('rejects %s values', (_label, formData) => {
    expect(parseQuestionId(formData)).toEqual({ ok: false });
  });

  it('rejects a non-string value', () => {
    const formData = new FormData();
    Object.defineProperty(formData, 'get', { value: () => 42 });
    expect(parseQuestionId(formData)).toEqual({ ok: false });
  });

  it('rejects a File value', () => {
    const formData = new FormData();
    formData.set('id', new Blob(['file value']), 'question.txt');

    expect(parseQuestionId(formData)).toEqual({ ok: false });
  });
});
