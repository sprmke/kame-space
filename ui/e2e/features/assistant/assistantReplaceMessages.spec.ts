import { expect, test, type Page } from '@playwright/test';

import {
  installAssistantConfirmMocks,
  openAssistantPanel,
  queueAssistantChatBlocks,
  sendAssistantMessage,
} from './shared/assistantConfirmHarness';
import { openAssistantFromQuickAccess } from './shared/assistantQuickAccess';

const QUESTION = 'How many check-ins today?';
const ANSWER = 'You have 3 check-ins today.';
const REFUSAL = 'Daily AI limit reached for this organization. It resets at 8 AM Manila time.';

const refusedTurn = `data: ${JSON.stringify({ type: 'error', message: REFUSAL })}\n\n`;
/** The stream ends before any answer, as when the connection drops. */
const cutTurn = `data: ${JSON.stringify({
  type: 'turn_started',
  conversationId: 'conv-e2e-assistant-001',
})}\n\n`;

/** The assistant's own message limit is a normal response with nothing saved. */
const limitNotice = `data: ${JSON.stringify({
  type: 'blocks',
  conversationId: 'conv-e2e-assistant-001',
  upgradeHook: true,
  blocks: [{ type: 'text', text: "You've reached the daily message limit for the AI assistant." }],
})}\n\n`;

/** An answered question; every later turn gets the next of `turns`. `saved` is what the server
 * has when the client asks again. */
async function answeredThread(page: Page, turns: string[]) {
  queueAssistantChatBlocks([
    { type: 'text', text: ANSWER },
    { type: 'quick_actions', actions: [{ label: 'Show tomorrow', prompt: 'Show tomorrow' }] },
  ]);
  await installAssistantConfirmMocks(page);
  await openAssistantPanel(page);
  await sendAssistantMessage(page, QUESTION);
  const panel = page.getByRole('dialog', { name: 'AI Assistant' });
  await expect(panel.getByText(ANSWER)).toBeVisible();

  const requests: Record<string, unknown>[] = [];
  const saved: { messages: Record<string, unknown>[] } = {
    messages: [
      { id: 'msg-e2e-user-1', role: 'user', content_text: QUESTION, blocks: [] },
      {
        id: 'msg-e2e-assistant-1',
        role: 'assistant',
        content_text: ANSWER,
        blocks: [{ type: 'text', text: ANSWER }],
      },
    ],
  };
  await page.route('**/functions/v1/dashboard-assistant-chat', (route) => {
    const body = turns[Math.min(requests.length, turns.length - 1)];
    requests.push(route.request().postDataJSON());
    return route.fulfill({ contentType: 'text/event-stream', body });
  });
  await page.route('**/functions/v1/dashboard-assistant-conversations?conversation_id=*', (route) =>
    route.fulfill({
      json: {
        success: true,
        data: {
          conversation: { id: 'conv-e2e-assistant-001', title: 'E2E conversation' },
          messages: saved.messages.map((row) =>
            row.id === 'new-answer' ? { ...row, id: requests.at(-1)?.answerId } : row
          ),
          feedback: {},
        },
      },
    })
  );
  return { panel, requests, saved };
}

/** The saved thread once the edit has its answer. */
const editedThread = [
  { id: 'new-user', role: 'user', content_text: 'How many check-outs today?', blocks: [] },
  {
    id: 'new-answer',
    role: 'assistant',
    content_text: 'You have 1 check-out today.',
    blocks: [{ type: 'text', text: 'You have 1 check-out today.' }],
  },
];

async function editQuestion(page: Page, text: string) {
  const panel = page.getByRole('dialog', { name: 'AI Assistant' });
  await panel.getByText(QUESTION).hover();
  await panel.getByRole('button', { name: 'Edit message' }).click();
  await panel.getByRole('textbox', { name: 'Edit message' }).fill(text);
  await panel.getByRole('button', { name: 'Send', exact: true }).click();
}

const composerOf = (page: Page) =>
  page
    .getByRole('dialog', { name: 'AI Assistant' })
    .getByRole('textbox', { name: 'Message', exact: true });

test.describe('@ci AI assistant - a failed turn keeps the messages it would replace', () => {
  test('Regenerate', async ({ page }) => {
    const { panel } = await answeredThread(page, [refusedTurn]);
    await panel.getByText(ANSWER).hover();
    await panel.getByRole('button', { name: 'Regenerate response' }).click();

    await expect(panel.getByRole('alert')).toContainText(REFUSAL);
    await expect(panel.getByText(ANSWER)).toBeVisible();
  });

  test('edit and resend, and the new text is kept', async ({ page }) => {
    const { panel } = await answeredThread(page, [refusedTurn]);
    await editQuestion(page, 'How many check-outs today?');

    await expect(panel.getByRole('alert')).toContainText(REFUSAL);
    await expect(panel.getByText(ANSWER)).toBeVisible();
    await expect(panel.getByText('Your text: How many check-outs today?')).toBeVisible();
  });

  test('restoring the new text swaps it with a message being typed', async ({ page }) => {
    const { panel } = await answeredThread(page, [refusedTurn]);
    await composerOf(page).fill('Typed before');
    await editQuestion(page, 'How many check-outs today?');
    await expect(panel.getByText('Your text: How many check-outs today?')).toBeVisible();
    await expect(composerOf(page)).toHaveValue('Typed before');

    await page.reload();
    await openAssistantFromQuickAccess(page);
    await panel.getByRole('button', { name: 'Restore', exact: true }).click();
    await expect(composerOf(page)).toHaveValue('How many check-outs today?');
    await expect(panel.getByText('Your text: Typed before')).toBeVisible();
    await panel.getByRole('button', { name: 'Restore', exact: true }).click();
    await expect(composerOf(page)).toHaveValue('Typed before');
  });

  test('the new text is not restored next to files of another message', async ({ page }) => {
    const { panel } = await answeredThread(page, [refusedTurn]);
    await editQuestion(page, 'How many check-outs today?');
    await expect(panel.getByText('Your text: How many check-outs today?')).toBeVisible();
    await panel
      .locator('input[type="file"]')
      .first()
      .setInputFiles({ name: 'receipt.png', mimeType: 'image/png', buffer: Buffer.from('x') });
    await expect(panel.getByText('receipt.png')).toBeVisible();
    await panel.getByRole('button', { name: 'Restore', exact: true }).click();

    await expect(page.getByText('Send or remove the files first')).toBeVisible();
    await expect(composerOf(page)).toHaveValue('');
  });

  test('a stopped quick question is not put next to files of another message', async ({ page }) => {
    const { panel } = await answeredThread(page, [refusedTurn]);
    await page.route('**/functions/v1/dashboard-assistant-chat', () => new Promise(() => {}));
    await panel
      .locator('input[type="file"]')
      .first()
      .setInputFiles({ name: 'receipt.png', mimeType: 'image/png', buffer: Buffer.from('x') });
    await expect(panel.getByText('receipt.png')).toBeVisible();
    await panel.getByRole('button', { name: 'Show tomorrow' }).click();
    await panel.getByRole('button', { name: 'Stop response' }).click();

    await expect(panel.getByText('Your text: Show tomorrow')).toBeVisible();
    await expect(composerOf(page)).toHaveValue('');
  });

  test('the new text is not restored during voice input', async ({ page }) => {
    await page.addInitScript(() => {
      class FakeRecognition {
        start() {}
        stop() {}
        abort() {}
      }
      Object.assign(window, {
        SpeechRecognition: FakeRecognition,
        webkitSpeechRecognition: FakeRecognition,
      });
      navigator.mediaDevices.getUserMedia = async () => new MediaStream();
    });
    const { panel } = await answeredThread(page, [refusedTurn]);
    await editQuestion(page, 'How many check-outs today?');
    await expect(panel.getByText('Your text: How many check-outs today?')).toBeVisible();
    await panel.getByRole('button', { name: 'Voice input', exact: true }).click();
    await panel.getByRole('button', { name: 'Restore', exact: true }).click();
    await expect(page.getByText('Stop voice input first')).toBeVisible();

    await panel.getByRole('button', { name: 'Stop voice input' }).click();
    await panel.getByRole('button', { name: 'Restore', exact: true }).click();
    await expect(composerOf(page)).toHaveValue('How many check-outs today?');
    await expect(composerOf(page)).toBeFocused();
  });

  test('the message limit of the assistant', async ({ page }) => {
    const { panel } = await answeredThread(page, [limitNotice]);
    for (let turn = 0; turn < 2; turn += 1) {
      await panel.getByText(ANSWER).hover();
      await panel.getByRole('button', { name: 'Regenerate response' }).click();
      await expect(panel.getByRole('alert')).toContainText('daily message limit');
    }

    await expect(panel.getByText('daily message limit')).toHaveCount(1);
    await expect(panel.getByText(ANSWER)).toBeVisible();
  });

  test('a refused new question offers no Regenerate, which would replace the answer before it', async ({
    page,
  }) => {
    const { panel } = await answeredThread(page, [limitNotice]);
    await expect(panel.getByRole('button', { name: 'Regenerate response' })).toHaveCount(1);
    await sendAssistantMessage(page, 'And tomorrow?');
    await expect(panel.getByText('daily message limit').first()).toBeVisible();
    await expect(panel.getByRole('button', { name: 'Regenerate response' })).toHaveCount(0);
  });

  test('voice input that is still starting does not write into another chat', async ({ page }) => {
    await page.addInitScript(() => {
      class FakeRecognition {
        start() {
          document.title = 'listening';
        }
        stop() {}
        abort() {}
      }
      Object.assign(window, {
        SpeechRecognition: FakeRecognition,
        webkitSpeechRecognition: FakeRecognition,
      });
      navigator.mediaDevices.getUserMedia = () =>
        new Promise((resolve) => {
          window.addEventListener('allow-mic', () => resolve(new MediaStream()));
        });
    });
    const { panel } = await answeredThread(page, [refusedTurn]);
    await panel.getByRole('button', { name: 'Voice input', exact: true }).click();
    await panel.getByRole('button', { name: 'Start new conversation' }).click();
    await page.evaluate(async () => {
      window.dispatchEvent(new Event('allow-mic'));
      await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    });
    await expect(panel.getByRole('button', { name: 'Voice input', exact: true })).toBeVisible();
    await expect(page).not.toHaveTitle('listening');
  });

  test('stopping it', async ({ page }) => {
    const { panel } = await answeredThread(page, [refusedTurn]);
    await page.route('**/functions/v1/dashboard-assistant-chat', () => new Promise(() => {}));
    await editQuestion(page, 'How many check-outs today?');
    await panel.getByRole('button', { name: 'Stop response' }).click();
    await expect(panel.getByText('Checking what was saved').first()).toBeVisible();
    await expect(panel.getByRole('button', { name: 'Stop response' })).toBeDisabled();

    await expect(panel.getByRole('alert')).toContainText('Some changes may already be made', {
      timeout: 10_000,
    });
    await expect(panel.getByText(ANSWER)).toBeVisible();
    await expect(panel.getByText('Your text: How many check-outs today?')).toBeVisible();
  });

  test('a cut connection: the edit is not sent twice', async ({ page }) => {
    const { panel, requests } = await answeredThread(page, [cutTurn]);
    await editQuestion(page, 'How many check-outs today?');

    await expect(panel.getByRole('alert')).toContainText('Connection lost', {
      timeout: 10_000,
    });
    await expect(panel.getByText(ANSWER)).toBeVisible();
    expect(requests).toHaveLength(1);
    expect(requests[0].lastMessageId).toBe('msg-e2e-assistant-1');
  });

  test('a cut connection while another tab got an answer', async ({ page }) => {
    const { panel, saved } = await answeredThread(page, [cutTurn]);
    saved.messages.push(
      { id: 'other-user', role: 'user', content_text: 'Another tab', blocks: [] },
      { id: 'other-answer', role: 'assistant', content_text: 'Another answer', blocks: [] }
    );
    await editQuestion(page, 'How many check-outs today?');

    await expect(panel.getByRole('alert')).toContainText('Connection lost', {
      timeout: 10_000,
    });
    await expect(panel.getByText('Your text: How many check-outs today?')).toBeVisible();
  });

  test('a new chat opened while it asks the server keeps its own Stop button', async ({ page }) => {
    const { panel } = await answeredThread(page, [cutTurn]);
    await editQuestion(page, 'How many check-outs today?');
    await expect(panel.getByText('Checking what was saved').first()).toBeVisible();
    await expect(panel.getByText(ANSWER)).toHaveCount(0);
    await panel.getByRole('button', { name: 'Start new conversation' }).click();
    await page.route('**/functions/v1/dashboard-assistant-chat', () => new Promise(() => {}));
    const asked = page.waitForResponse('**/dashboard-assistant-conversations?conversation_id=*');
    await sendAssistantMessage(page, 'A new question');
    await (await asked).finished();
    await panel.getByText('A new question').hover();

    await expect(panel.getByRole('button', { name: 'Stop response' })).toBeVisible();
    await expect(panel.getByText(ANSWER)).toHaveCount(0);
  });

  test('a cut connection while the server is still answering', async ({ page }) => {
    const { panel, saved } = await answeredThread(page, [cutTurn]);
    const asked = page.waitForResponse('**/dashboard-assistant-conversations?conversation_id=*');
    await editQuestion(page, 'How many check-outs today?');
    await asked;
    saved.messages = editedThread;

    await expect(panel.getByText('You have 1 check-out today.').first()).toBeVisible();
    await expect(panel.getByRole('alert')).toHaveCount(0);
  });

  test('a cut connection and no answer from the server either', async ({ page }) => {
    const { panel } = await answeredThread(page, [cutTurn]);
    await page.route(
      '**/functions/v1/dashboard-assistant-conversations?conversation_id=*',
      () => new Promise(() => {})
    );
    await editQuestion(page, 'How many check-outs today?');

    await expect(panel.getByText('Your text: How many check-outs today?')).toBeVisible({
      timeout: 15_000,
    });
  });

  test('changes applied without a saved answer: the list and the edit both show', async ({
    page,
  }) => {
    const appliedTurn = `data: ${JSON.stringify({
      type: 'error',
      message: 'Turn cancelled',
      aborted: true,
      appliedEffects: [{ toolName: 'propose_revoke_invitation', label: 'Invite gone', ok: true }],
    })}\n\n`;
    const { panel } = await answeredThread(page, [appliedTurn]);
    await editQuestion(page, 'Cancel the pending invitation');

    await expect(panel.getByText('Invite gone')).toBeVisible();
    await expect(panel.getByText(ANSWER)).toBeVisible();
    await expect(panel.getByText('Your text: Cancel the pending invitation')).toBeVisible();
  });

  test('a chat opened before the stream closes does not get the old answer', async ({ page }) => {
    const { panel } = await answeredThread(page, [cutTurn]);
    const answerTurn = `data: ${JSON.stringify({
      type: 'blocks',
      conversationId: 'conv-e2e-assistant-001',
      messageId: 'late-answer',
      blocks: [{ type: 'text', text: 'Late answer' }],
    })}\n\n`;
    // Playwright cannot hold a mocked stream open, so the page's own fetch does it.
    await page.evaluate((body) => {
      const realFetch = window.fetch;
      window.fetch = (input, init) => {
        if (!String(input).endsWith('/dashboard-assistant-chat')) return realFetch(input, init);
        const stream = new ReadableStream({
          start(controller) {
            controller.enqueue(new TextEncoder().encode(body));
            init?.signal?.addEventListener('abort', () =>
              controller.error(new DOMException('Aborted', 'AbortError'))
            );
            document.body.dataset.answerSent = 'true';
          },
        });
        return Promise.resolve(
          new Response(stream, { headers: { 'Content-Type': 'text/event-stream' } })
        );
      };
    }, answerTurn);
    await sendAssistantMessage(page, 'A question');
    await expect(page.locator('body')).toHaveAttribute('data-answer-sent', 'true');
    await panel.getByRole('button', { name: 'Start new conversation' }).click();
    await panel
      .getByRole('textbox', { name: 'Message', exact: true })
      .fill('Typed in the new chat');

    await expect(panel.getByText('Late answer')).toHaveCount(0);
    await expect(panel.getByText('A question')).toHaveCount(0);
  });

  test('a cut connection after a message limit notice', async ({ page }) => {
    const { panel } = await answeredThread(page, [limitNotice, cutTurn]);
    await panel.getByText(ANSWER).hover();
    await panel.getByRole('button', { name: 'Regenerate response' }).click();
    await expect(panel.getByText('daily message limit').first()).toBeVisible();
    await editQuestion(page, 'How many check-outs today?');

    await expect(panel.getByRole('alert')).toContainText('Connection lost', {
      timeout: 10_000,
    });
    await expect(panel.getByText(ANSWER)).toBeVisible();
    await expect(panel.getByText('Your text: How many check-outs today?')).toBeVisible();
  });

  test('a cut connection after the edit was saved shows the new answer', async ({ page }) => {
    const { panel, saved } = await answeredThread(page, ['']);
    saved.messages = [
      ...editedThread,
      { id: 'other-user', role: 'user', content_text: 'Another tab', blocks: [] },
    ];
    await editQuestion(page, 'How many check-outs today?');

    await expect(panel.getByText('You have 1 check-out today.').first()).toBeVisible();
    await expect(panel.getByText('Another tab')).toBeVisible();
    await expect(panel.getByRole('alert')).toHaveCount(0);
    await expect(panel.getByText('Your text:')).toHaveCount(0);
  });

  test('another tab replaced the message: its chat shows and the text is not lost', async ({
    page,
  }) => {
    const { panel, requests, saved } = await answeredThread(page, [refusedTurn]);
    saved.messages = saved.messages.map((row) => ({ ...row, id: `other-${row.id}` }));
    await editQuestion(page, 'How many check-outs today?');
    await expect(panel.getByText('Your text: How many check-outs today?')).toBeVisible();
    await expect(panel.getByText(ANSWER).first()).toBeVisible();

    await panel.getByRole('button', { name: 'Restore', exact: true }).click();
    await composerOf(page).press('Enter');
    await expect.poll(() => requests.length).toBe(2);
    expect([requests[1].message, requests[1].editMessageId]).toEqual([
      'How many check-outs today?',
      undefined,
    ]);
  });

  test('an open edit stays open while another turn runs', async ({ page }) => {
    const { panel } = await answeredThread(page, [refusedTurn]);
    await panel.getByText(QUESTION).hover();
    await panel.getByRole('button', { name: 'Edit message' }).click();
    const editor = panel.getByRole('textbox', { name: 'Edit message' });
    await editor.fill('How many check-outs today?');
    await page.route('**/functions/v1/dashboard-assistant-chat', () => new Promise(() => {}));
    await panel.getByText(ANSWER).hover();
    await panel.getByRole('button', { name: 'Regenerate response' }).click();
    await expect(panel.getByRole('button', { name: 'Stop response' })).toBeVisible();
    await expect(panel.getByRole('button', { name: 'Send', exact: true })).toBeDisabled();
    await editor.press('Enter');

    await expect(editor).toHaveValue('How many check-outs today?');
  });

  test('another chat opened during an edit: the new text waits in its own chat', async ({
    page,
  }) => {
    const { panel } = await answeredThread(page, [refusedTurn]);
    await page.route('**/functions/v1/dashboard-assistant-chat', () => new Promise(() => {}));
    await editQuestion(page, 'How many check-outs today?');
    await panel.getByRole('button', { name: 'Start new conversation' }).click();

    await expect
      .poll(() => page.evaluate(() => JSON.stringify(Object.entries(sessionStorage))), {
        timeout: 15_000,
      })
      .toMatch(/conv-e2e-assistant-001.*unsent.*How many check-outs today\?/);
    await expect(composerOf(page)).toHaveValue('');
  });

  test('another chat that does not load during an edit: the first chat shows everything again', async ({
    page,
  }) => {
    const { panel } = await answeredThread(page, [refusedTurn]);
    await page.route('**/functions/v1/dashboard-assistant-chat', () => new Promise(() => {}));
    await page.route(/dashboard-assistant-conversations\?(?!conversation_id)/, (route) =>
      route.fulfill({
        json: {
          success: true,
          data: {
            conversations: [
              { id: 'conv-other', title: 'Other chat', last_message_at: '2026-12-01T00:00:00Z' },
            ],
          },
        },
      })
    );
    let waitForNewChat = false;
    let failLoad = () => {};
    await page.route(
      '**/dashboard-assistant-conversations?conversation_id=conv-other*',
      (route) => {
        const fail = () =>
          route.fulfill({ status: 500, json: { success: false, error: 'Could not load' } });
        if (!waitForNewChat) return fail();
        failLoad = () => void fail();
      }
    );
    await editQuestion(page, 'How many check-outs today?');
    await expect(panel.getByText(ANSWER)).toHaveCount(0);
    await panel.getByRole('button', { name: 'View past conversations' }).click();
    await panel.getByText('Other chat').click();

    await expect(panel.getByText(ANSWER).first()).toBeVisible();

    // The same, but the host starts a new chat before the load fails.
    waitForNewChat = true;
    await editQuestion(page, 'How many check-outs today?');
    await panel.getByRole('button', { name: 'View past conversations' }).click();
    const loading = page.waitForRequest('**/*conversation_id=conv-other*');
    await panel.getByText('Other chat').click();
    await loading;
    await panel.getByRole('button', { name: 'Start new conversation' }).click();
    const failed = page.waitForResponse('**/*conversation_id=conv-other*');
    failLoad();
    await (await failed).finished();
    await composerOf(page).fill('A new question');
    await expect(panel.getByText(ANSWER)).toHaveCount(0);
  });

  test('an open edit stays open when a question is sent from the message box', async ({ page }) => {
    const { panel, requests } = await answeredThread(page, [refusedTurn]);
    await panel.getByText(QUESTION).hover();
    await panel.getByRole('button', { name: 'Edit message' }).click();
    const editor = panel.getByRole('textbox', { name: 'Edit message' });
    await editor.fill('How many check-outs today?');
    await composerOf(page).fill('A question');
    await composerOf(page).press('Enter');
    await expect.poll(() => requests.length).toBe(1);

    await expect(editor).toHaveValue('How many check-outs today?');
  });

  test('a refresh while an edit is being sent keeps its text', async ({ page }) => {
    const { panel, saved, requests } = await answeredThread(page, [refusedTurn]);
    let answerId = '';
    await page.route('**/functions/v1/dashboard-assistant-chat', (route) => {
      answerId = route.request().postDataJSON().answerId;
      return new Promise(() => {});
    });
    await editQuestion(page, 'How many check-outs today?');
    await expect.poll(() => answerId).not.toBe('');
    await page.reload();
    await openAssistantFromQuickAccess(page);
    await expect(panel.getByText('Your text: How many check-outs today?')).toBeVisible();

    saved.messages = editedThread.map((row) =>
      row.id === 'new-answer' ? { ...row, id: answerId } : row
    );
    await page.reload();
    await openAssistantFromQuickAccess(page);
    await expect(panel.getByText('You have 1 check-out today.').first()).toBeVisible();
    await expect(panel.getByText('Your text:')).toHaveCount(0);
    expect(requests).toHaveLength(0);
  });
});
