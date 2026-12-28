import { assert, assertEquals } from 'https://deno.land/std@0.208.0/assert/mod.ts';

import { geminiTokenFloor, geminiToolTokenFloor } from './geminiTokens.ts';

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

Deno.test('geminiToolTokenFloor - counts history, tools and calls, not JSON punctuation', () => {
  const floor = geminiToolTokenFloor(
    {
      system: 's'.repeat(100),
      history: [
        {
          role: 'user',
          parts: [
            { text: 't'.repeat(50) },
            { inlineData: { mimeType: 'image/png', data: 'x'.repeat(9000) } },
          ],
        },
        { role: 'model', parts: [{ functionCall: { name: 'n'.repeat(6), args: { id: 'B1' } } }] },
        {
          role: 'user',
          parts: [
            { functionResponse: { name: 'n'.repeat(4), response: { list: [12, null, 34] } } },
          ],
        },
      ],
      // name + description + parameters keys (26), then 24 characters of values.
      tools: [{ name: 'a'.repeat(4), description: 'b'.repeat(20), parameters: {} }],
    },
    { text: null, toolCalls: [{ name: 'c'.repeat(5), arguments: { k: true } }] }
  );
  // 100 + 50 + (4+6+4+2+2) + (4+4+8+4+2+2) + (26-1+24) = 241 characters and one image.
  assertEquals(floor, { inputTokens: 48 + 256, outputTokens: 4 });
});
