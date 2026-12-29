import { expect, test, type Page } from '@playwright/test';

import {
  installAssistantConfirmMocks,
  openAssistantPanel,
  queueAssistantChatBlocks,
  sendAssistantMessage,
} from './shared/assistantConfirmHarness';

const QUESTION = 'How many check-ins today?';
const ANSWER = 'You have 3 check-ins today.';
const REFUSAL = 'Daily AI limit reached for this organization. It resets at 8 AM Manila time.';

const refusedTurn = `data: ${JSON.stringify({ type: 'error', message: REFUSAL })}\n\n`;
/** The stream ends before any answer, as when the connection drops. */
const cutTurn = `data: ${JSON.stringify({
  type: 'turn_started',
  conversationId: 'conv-e2e-assistant-001',
  userMessageId: 'new-user',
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
  queueAssistantChatBlocks([{ type: 'text', text: ANSWER }]);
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
          messages: saved.messages,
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

test.describe('@ci AI assistant - a failed turn keeps the messages it would replace', () => {
  test('Regenerate', async ({ page }) => {
    const { panel } = await answeredThread(page, [refusedTurn]);
    await panel.getByText(ANSWER).hover();
    await panel.getByRole('button', { name: 'Regenerate response' }).click();

    await expect(panel.getByRole('alert')).toContainText(REFUSAL);
    await expect(panel.getByText(ANSWER)).toBeVisible();
  });

  test('edit and resend, and the edit opens again with its text', async ({ page }) => {
    const { panel } = await answeredThread(page, [refusedTurn]);
    await editQuestion(page, 'How many check-outs today?');

    await expect(panel.getByRole('alert')).toContainText(REFUSAL);
    await expect(panel.getByText(ANSWER)).toBeVisible();
    await expect(panel.getByRole('textbox', { name: 'Edit message' })).toHaveValue(
      'How many check-outs today?'
    );
  });

  test('a message being typed stays in the composer', async ({ page }) => {
    const { panel } = await answeredThread(page, [refusedTurn]);
    const composer = panel.getByRole('textbox', { name: 'Message', exact: true });
    await composer.fill('Typed before');
    await editQuestion(page, 'How many check-outs today?');

    await expect(panel.getByRole('textbox', { name: 'Edit message' })).toBeFocused();
    await expect(composer).toHaveValue('Typed before');
  });

  test('the message limit of the assistant', async ({ page }) => {
    const { panel } = await answeredThread(page, [limitNotice]);
    await panel.getByText(ANSWER).hover();
    await panel.getByRole('button', { name: 'Regenerate response' }).click();

    await expect(panel.getByText('daily message limit').first()).toBeVisible();
    await expect(panel.getByText(ANSWER)).toBeVisible();
  });

  test('stopping it', async ({ page }) => {
    const { panel } = await answeredThread(page, [refusedTurn]);
    await page.route('**/functions/v1/dashboard-assistant-chat', () => new Promise(() => {}));
    await editQuestion(page, 'How many check-outs today?');
    await panel.getByRole('button', { name: 'Stop response' }).click();

    await expect(panel.getByText(ANSWER)).toBeVisible();
    await expect(panel.getByRole('textbox', { name: 'Edit message' })).toHaveValue(
      'How many check-outs today?'
    );
  });

  test('a cut connection: the edit is not sent twice', async ({ page }) => {
    const { panel, requests } = await answeredThread(page, [cutTurn]);
    await editQuestion(page, 'How many check-outs today?');

    await expect(panel.getByRole('alert')).toContainText('Connection interrupted', {
      timeout: 10_000,
    });
    await expect(panel.getByText(ANSWER)).toBeVisible();
    expect(requests).toHaveLength(1);
  });

  test('a cut connection while another tab got an answer', async ({ page }) => {
    const { panel, saved } = await answeredThread(page, [cutTurn]);
    saved.messages.push(
      { id: 'other-user', role: 'user', content_text: 'Another tab', blocks: [] },
      { id: 'other-answer', role: 'assistant', content_text: 'Another answer', blocks: [] }
    );
    await editQuestion(page, 'How many check-outs today?');

    await expect(panel.getByRole('alert')).toContainText('Connection interrupted', {
      timeout: 10_000,
    });
    await expect(panel.getByRole('textbox', { name: 'Edit message' })).toHaveValue(
      'How many check-outs today?'
    );
  });

  test('a new chat opened while it asks the server keeps its own Stop button', async ({ page }) => {
    const { panel } = await answeredThread(page, [cutTurn]);
    await editQuestion(page, 'How many check-outs today?');
    await expect(panel.getByText(ANSWER)).toBeVisible();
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

  test('another tab replaced the message: the edit stays open', async ({ page }) => {
    const { panel, saved } = await answeredThread(page, [cutTurn]);
    saved.messages = [
      { id: 'other-user', role: 'user', content_text: 'Another tab', blocks: [] },
      { id: 'other-answer', role: 'assistant', content_text: 'Another answer', blocks: [] },
    ];
    await editQuestion(page, 'How many check-outs today?');

    await expect(panel.getByRole('alert')).toContainText('Connection interrupted', {
      timeout: 10_000,
    });
    await expect(panel.getByRole('textbox', { name: 'Edit message' })).toHaveValue(
      'How many check-outs today?'
    );
  });

  test('regenerating while the failed edit is open keeps its text', async ({ page }) => {
    const { panel } = await answeredThread(page, [refusedTurn]);
    await editQuestion(page, 'How many check-outs today?');
    const editor = panel.getByRole('textbox', { name: 'Edit message' });
    await editor.fill('How many check-outs tomorrow?');
    await panel.getByText(ANSWER).hover();
    await panel.getByRole('button', { name: 'Regenerate response' }).click();

    await expect(panel.getByRole('alert')).toContainText(REFUSAL);
    await expect(editor).toHaveValue('How many check-outs tomorrow?');
  });

  test('a cut connection and no answer from the server either', async ({ page }) => {
    const { panel } = await answeredThread(page, [cutTurn]);
    await page.route(
      '**/functions/v1/dashboard-assistant-conversations?conversation_id=*',
      () => new Promise(() => {})
    );
    await editQuestion(page, 'How many check-outs today?');

    await expect(panel.getByRole('textbox', { name: 'Edit message' })).toHaveValue(
      'How many check-outs today?',
      { timeout: 15_000 }
    );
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
    await expect(panel.getByRole('textbox', { name: 'Edit message' })).toHaveValue(
      'Cancel the pending invitation'
    );
  });

  test('an open edit cannot be sent while another turn runs', async ({ page }) => {
    const { panel } = await answeredThread(page, [refusedTurn]);
    await editQuestion(page, 'How many check-outs today?');
    const editor = panel.getByRole('textbox', { name: 'Edit message' });
    await expect(editor).toBeVisible();
    await page.route('**/functions/v1/dashboard-assistant-chat', () => new Promise(() => {}));
    await panel.getByText(ANSWER).hover();
    await panel.getByRole('button', { name: 'Regenerate response' }).click();
    await editor.press('Enter');

    await expect(panel.getByRole('button', { name: 'Send', exact: true })).toBeDisabled();
    await expect(editor).toHaveValue('How many check-outs today?');
  });

  test('a cut connection after a message limit notice', async ({ page }) => {
    const { panel } = await answeredThread(page, [limitNotice, cutTurn]);
    await panel.getByText(ANSWER).hover();
    await panel.getByRole('button', { name: 'Regenerate response' }).click();
    await expect(panel.getByText('daily message limit').first()).toBeVisible();
    await editQuestion(page, 'How many check-outs today?');

    await expect(panel.getByRole('alert')).toContainText('Connection interrupted', {
      timeout: 10_000,
    });
    await expect(panel.getByText(ANSWER)).toBeVisible();
    await expect(panel.getByRole('textbox', { name: 'Edit message' })).toHaveValue(
      'How many check-outs today?'
    );
  });

  test('a cut connection after the edit was saved shows the new answer', async ({ page }) => {
    const { panel, saved } = await answeredThread(page, [cutTurn]);
    saved.messages = editedThread;
    await editQuestion(page, 'How many check-outs today?');

    await expect(panel.getByText('You have 1 check-out today.').first()).toBeVisible();
    await expect(panel.getByRole('alert')).toHaveCount(0);
    await expect(panel.getByRole('textbox', { name: 'Edit message' })).toHaveCount(0);
  });
});
