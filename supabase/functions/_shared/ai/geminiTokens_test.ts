import { assert, assertEquals } from 'https://deno.land/std@0.208.0/assert/mod.ts';

import { geminiTokenFloor } from './geminiTokens.ts';

Deno.test('geminiTokenFloor - images and PDFs count once each, text by length', () => {
  const file = (mimeType: string) => ({ inlineData: { mimeType, data: 'x'.repeat(400_000) } });
  assertEquals(
    geminiTokenFloor(
      {
        system: 's'.repeat(100),
        parts: [{ text: 't'.repeat(400) }, file('image/jpeg'), file('application/pdf')],
      },
      { text: 'a'.repeat(50) }
    ),
    { inputTokens: 100 + 2 * 256, outputTokens: 10 }
  );
});

Deno.test('geminiTokenFloor - stays under what Gemini counted for the live eval prompts', () => {
  // [prompt characters, images, Gemini input tokens, answer characters, Gemini output tokens]
  const measured: Array<[number, number, number, number, number]> = [
    [2367, 1, 1676, 267, 118],
    [2367, 1, 1640, 253, 84],
    [1687, 1, 1528, 208, 70],
    [6418, 0, 1524, 1018, 314],
    [6364, 0, 1507, 789, 230],
  ];
  for (const [chars, images, input, answerChars, output] of measured) {
    const floor = geminiTokenFloor(
      {
        system: '',
        parts: [
          { text: 'x'.repeat(chars) },
          ...Array(images).fill({ inlineData: { mimeType: 'image/jpeg', data: '' } }),
        ],
      },
      { text: 'x'.repeat(answerChars) }
    );
    assert(floor.inputTokens <= input && floor.outputTokens <= output);
  }
});
