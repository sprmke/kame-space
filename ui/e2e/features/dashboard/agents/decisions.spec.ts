import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

import {
  decisionFixture,
  installDecisionsMocks,
  noteDecisionFixture,
} from './shared/decisionsHarness';
import {
  installPropertyTeamRbacMocks,
  TEAM_E2E_ORG_SLUG,
  TEAM_E2E_PROPERTY_SLUG,
} from '../../team/shared/propertyTeamRbacHarness';

/*
 * Decisions (AI agents, #846): the host reviews AI-prepared maintenance items. The
 * `agent-suggestions` mock is stateful, so approving or declining moves the card between tabs.
 */

const PROPERTY_DECISIONS = `/org/${TEAM_E2E_ORG_SLUG}/property/${TEAM_E2E_PROPERTY_SLUG}/decisions`;
const ORG_DECISIONS = `/org/${TEAM_E2E_ORG_SLUG}/decisions`;
const WCAG_TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'];

async function openDecisions(
  page: Page,
  opts?: Parameters<typeof installDecisionsMocks>[1],
  rbac?: Parameters<typeof installPropertyTeamRbacMocks>[2]
) {
  await installPropertyTeamRbacMocks(page, 'full_access', rbac);
  const state = await installDecisionsMocks(page, opts);
  await page.goto(PROPERTY_DECISIONS);
  await expect(page.getByRole('heading', { name: 'Decisions', exact: true }).first()).toBeVisible({
    timeout: 20_000,
  });
  return state;
}

function card(page: Page) {
  return page.getByTestId('decision-card');
}

test.describe('@ci decisions', () => {
  test('shows the prepared item with the guest words and approves it', async ({ page }) => {
    const state = await openDecisions(page);

    await expect(card(page)).toContainText('Fix leaking bathroom sink');
    await expect(card(page)).toContainText('High');
    await expect(card(page)).toContainText('the bathroom sink is leaking');
    await expect(card(page)).toContainText("Thanks for letting us know. We've scheduled a fix.");
    await expect(card(page).getByRole('link', { name: 'Open chat' })).toHaveAttribute(
      'href',
      /messages\?conversationId=/
    );

    await card(page).getByRole('button', { name: 'Approve', exact: true }).click();
    await expect(page.getByText('Approved and added to maintenance')).toBeVisible();
    await expect
      .poll(() => state.posts.at(-1))
      .toMatchObject({
        action: 'approve',
        suggestion_id: 'decision-e2e-001',
        expected_version: 1,
      });
    await expect(page.getByText('Nothing to review')).toBeVisible();

    await page.getByRole('tab', { name: 'Done' }).click();
    await expect(card(page)).toContainText('Approved');
    await expect(card(page)).toContainText('Guest updated');
  });

  test('edits fields before approving', async ({ page }) => {
    const state = await openDecisions(page);

    await card(page).getByRole('button', { name: 'Edit' }).click();
    const task = page.getByLabel('Task');
    await task.fill('Replace sink trap');
    await page.getByRole('button', { name: 'Approve with changes' }).click();

    await expect(page.getByText('Approved and added to maintenance')).toBeVisible();
    const post = state.posts.at(-1) as { payload?: { label?: string } };
    expect(post.payload?.label).toBe('Replace sink trap');
  });

  test('asks before closing an edit with changes', async ({ page }) => {
    await openDecisions(page);

    await card(page).getByRole('button', { name: 'Edit' }).click();
    await page.getByLabel('Task').fill('Something else');
    await page.getByRole('button', { name: 'Cancel' }).click();
    await expect(page.getByRole('button', { name: 'Keep editing' })).toBeVisible();
  });

  test('declines with a reason', async ({ page }) => {
    const state = await openDecisions(page);

    await card(page).getByRole('button', { name: 'Decline' }).click();
    const submit = page.getByRole('dialog').getByRole('button', { name: 'Decline', exact: true });
    await expect(submit).toBeDisabled();
    await page.getByRole('radio', { name: 'Already handled' }).click();
    await submit.click();

    await expect(page.getByText('Declined', { exact: true }).first()).toBeVisible();
    await expect
      .poll(() => state.posts.at(-1))
      .toMatchObject({ action: 'decline', reason: 'already_handled' });
    await page.getByRole('tab', { name: 'Declined' }).click();
    await expect(card(page)).toContainText('Fix leaking bathroom sink');
  });

  test('tells the AI what to change and keeps the card waiting', async ({ page }) => {
    const state = await openDecisions(page);

    await card(page).getByRole('button', { name: 'Tell AI' }).click();
    await page.getByLabel('What should change?').fill('Not urgent, do it later this week');
    await page.getByRole('button', { name: 'Update draft' }).click();

    await expect(page.getByText('Draft updated')).toBeVisible();
    await expect.poll(() => state.posts.at(-1)).toMatchObject({ action: 'revise' });
    await expect(card(page)).toContainText('Normal');
    await expect(card(page).getByRole('button', { name: 'Approve', exact: true })).toBeVisible();
  });

  test('a fact told to the AI becomes a note to save', async ({ page }) => {
    await page.addInitScript(() => window.localStorage.setItem('kh-cookie-consent', 'declined'));
    const state = await openDecisions(page);

    await card(page).getByRole('button', { name: 'Tell AI' }).click();
    await page.getByLabel('What should change?').fill("Call Mang Jun, he's our plumber");
    await page.getByRole('button', { name: 'Update draft' }).click();
    await expect(page.getByText('Draft updated')).toBeVisible();
    await expect(page.getByText('The AI also suggested a note')).toBeVisible();

    const note = page.getByRole('article', {
      name: /^Note( for [^:]+)?: Our plumber is Mang Jun\.$/,
    });
    await expect(note).toContainText('Our plumber is Mang Jun.');
    await expect(note.getByRole('button', { name: 'Tell AI' })).toHaveCount(0);

    await note.getByRole('button', { name: 'Edit' }).click();
    await page
      .getByRole('dialog')
      .getByLabel('Note', { exact: true })
      .fill('Our plumber is Mang Jun. Call him first for leaks.');
    await page.getByRole('radio', { name: 'How to' }).click();
    await page.getByRole('button', { name: 'Save note' }).click();

    await expect(page.getByText('Note saved')).toBeVisible();
    await expect
      .poll(() => state.posts.at(-1))
      .toMatchObject({
        action: 'approve',
        suggestion_id: 'decision-e2e-note',
        payload: {
          content: 'Our plumber is Mang Jun. Call him first for leaks.',
          kind: 'procedure',
        },
      });
  });

  test('a member without the AI notes permission sees the note read-only', async ({ page }) => {
    await openDecisions(page, {
      rows: [
        noteDecisionFixture({
          can: { decide: false, undo: false, openChat: false, messageGuest: false },
        }),
      ],
    });
    await expect(card(page)).toContainText('Our plumber is Mang Jun.');
    await expect(card(page).getByRole('button', { name: 'Save note' })).toHaveCount(0);
  });

  test('a full notes list keeps the note waiting', async ({ page }) => {
    await openDecisions(page, { rows: [noteDecisionFixture()], notesFull: true });
    await card(page).getByRole('button', { name: 'Save note' }).click();
    await expect(
      page.getByText('You can keep up to 200 notes. Remove one in Settings first.')
    ).toBeVisible();
    await expect(card(page)).toContainText('Our plumber is Mang Jun.');
  });

  test('saving again from the edit sheet after a full notes list uses the new version', async ({
    page,
  }) => {
    const state = await openDecisions(page, { rows: [noteDecisionFixture()], notesFull: true });
    await card(page).getByRole('button', { name: 'Edit' }).click();
    const dialog = page.getByRole('dialog');
    await dialog
      .getByLabel('Note', { exact: true })
      .fill('Our plumber is Mang Jun. Call him first.');
    await dialog.getByRole('button', { name: 'Save note' }).click();
    await expect(
      page.getByText('You can keep up to 200 notes. Remove one in Settings first.')
    ).toBeVisible();

    state.notesFull = false;
    await dialog.getByRole('button', { name: 'Save note' }).click();
    await expect(page.getByText('Note saved')).toBeVisible();
    await expect
      .poll(() => state.posts.at(-1))
      .toMatchObject({ action: 'approve', expected_version: 2 });
  });

  test('undoes an automatic action from Done', async ({ page }) => {
    const auto = decisionFixture({
      status: 'auto_executed',
      decidedAt: new Date().toISOString(),
      undoUntil: new Date(Date.now() + 3_600_000).toISOString(),
    });
    const state = await openDecisions(page, { rows: [auto] });

    await page.getByRole('tab', { name: 'Done' }).click();
    await expect(card(page)).toContainText('Done by AI');
    await card(page).getByRole('button', { name: 'Undo' }).click();
    await expect(page.getByText('Undone', { exact: true }).first()).toBeVisible();
    await expect.poll(() => state.posts.at(-1)).toMatchObject({ action: 'undo' });
  });

  test('says when agents are off and links to settings', async ({ page }) => {
    // Owner org access, so the page offers the settings link.
    await openDecisions(page, { rows: [], enabled: false }, { orgHub: true });

    await expect(page.getByText('AI agents are off')).toBeVisible();
    await expect(page.getByRole('link', { name: 'Turn on in settings' })).toHaveAttribute(
      'href',
      /settings#section-ai/
    );
  });

  test('org page lists decisions with the property name', async ({ page }) => {
    await installPropertyTeamRbacMocks(page, 'full_access', { orgHub: true });
    await installDecisionsMocks(page);
    await page.goto(ORG_DECISIONS);

    await expect(page.getByRole('heading', { name: 'Decisions', exact: true }).first()).toBeVisible(
      {
        timeout: 20_000,
      }
    );
    await expect(card(page)).toContainText('Fix leaking bathroom sink');
  });

  test('loads the rest of a long list on Show more', async ({ page }) => {
    const rows = Array.from({ length: 51 }, (_, i) => decisionFixture({ id: `decision-${i}` }));
    await openDecisions(page, { rows });
    await expect(card(page)).toHaveCount(50);
    await page.getByRole('button', { name: 'Show more' }).click();
    await expect(card(page)).toHaveCount(51);
    await expect(page.getByRole('button', { name: 'Show more' })).toHaveCount(0);
  });

  test('phone layout keeps actions reachable', async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 812 });
    await openDecisions(page);

    const approve = card(page).getByRole('button', { name: 'Approve', exact: true });
    await expect(approve).toBeVisible();
    const box = await approve.boundingBox();
    expect(box?.height ?? 0).toBeGreaterThanOrEqual(44);
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth + 1
    );
    expect(overflow).toBe(false);
  });

  test('Quick Access never covers a decision button on a phone', async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 812 });
    await page.addInitScript(() => window.localStorage.setItem('kh-cookie-consent', 'declined'));
    const rows = Array.from({ length: 51 }, (_, i) => decisionFixture({ id: `decision-${i}` }));
    await openDecisions(page, { rows });
    const middleCard = card(page).nth(25);
    for (const button of [
      middleCard.getByRole('button', { name: 'Approve', exact: true }),
      middleCard.getByRole('button', { name: 'Decline' }),
      page.getByRole('button', { name: 'Show more' }),
    ]) {
      // Heights beside and around the floating button, corner to corner.
      for (const y of [640, 680, 700, 720]) {
        const result = await button.evaluate((el, targetY) => {
          let scroller = el.parentElement;
          while (scroller && !/auto|scroll/.test(getComputedStyle(scroller).overflowY)) {
            scroller = scroller.parentElement;
          }
          const at = el.getBoundingClientRect();
          (scroller ?? document.documentElement).scrollBy({
            top: at.top + at.height / 2 - targetY,
            behavior: 'instant',
          });
          const box = el.getBoundingClientRect();
          const missed = [0.02, 0.5, 0.98].flatMap((fx) =>
            [0.2, 0.5, 0.8].flatMap((fy) => {
              const hit = document.elementFromPoint(
                box.left + box.width * fx,
                box.top + box.height * fy
              );
              return hit && el.contains(hit)
                ? []
                : [hit?.closest('[aria-label]')?.getAttribute('aria-label') ?? 'nothing'];
            })
          );
          const end = scroller ?? document.documentElement;
          const atEnd = end.scrollTop + end.clientHeight >= end.scrollHeight - 1;
          return { middle: box.top + box.height / 2, missed, atEnd };
        }, y);
        // The last button cannot go higher than the end of the page lets it.
        if (!result.atEnd) expect(Math.abs(result.middle - y)).toBeLessThan(2);
        expect(result.middle).toBeGreaterThan(600);
        expect(result.middle).toBeLessThan(740);
        expect(result.missed).toEqual([]);
      }
    }
  });

  test('a card that changed is not approved and says so in view', async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 812 });
    await page.addInitScript(() => window.localStorage.setItem('kh-cookie-consent', 'declined'));
    const conversationId = '00000000-0000-4000-8000-000000000001';
    const message = (excerpt: string) => ({ kind: 'message' as const, excerpt, conversationId });
    // Long enough that Approve and the top of the card are never on screen together.
    const evidence = Array.from({ length: 20 }, (_, n) => message(`Message ${n + 1}`));
    const state = await openDecisions(page, { rows: [decisionFixture({ evidence })] });
    await expect(card(page)).toContainText('20 guest messages');
    state.rows[0].payloadVersion += 1;
    state.rows[0].evidence.push(message('Now the lights flicker too'));
    await card(page).getByRole('button', { name: 'Approve', exact: true }).click();
    await expect(page.getByText('This changed. Look again.')).toBeInViewport();
    await expect(card(page)).toContainText('21 guest messages');
    await expect(card(page)).toContainText('Now the lights flicker too');
  });

  test('shows a view-only member the card without actions', async ({ page }) => {
    await openDecisions(page, {
      rows: [
        decisionFixture({
          can: { decide: false, undo: false, openChat: false, messageGuest: false },
        }),
      ],
    });

    await expect(card(page)).toContainText('Fix leaking bathroom sink');
    for (const name of ['Approve', 'Edit', 'Tell AI', 'Decline']) {
      await expect(card(page).getByRole('button', { name })).toHaveCount(0);
    }
    await expect(card(page).getByRole('link', { name: 'Open chat' })).toHaveCount(0);
  });

  test('has no serious accessibility violations', async ({ page }) => {
    await openDecisions(page);
    await expect(card(page)).toBeVisible();
    const results = await new AxeBuilder({ page }).include('main').withTags(WCAG_TAGS).analyze();
    const serious = results.violations.filter(
      (v) => v.impact === 'serious' || v.impact === 'critical'
    );
    expect(serious).toEqual([]);
  });
});
