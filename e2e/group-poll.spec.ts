import { test, expect, type BrowserContext } from '@playwright/test';
import { registerAccount } from './helpers';

test.describe('Group availability poll', () => {
  test('a member proposes dates, the group answers, and the kept slot becomes a group night', async ({
    browser,
  }) => {
    let hostContext: BrowserContext | undefined;
    let memberContext: BrowserContext | undefined;

    try {
      hostContext = await browser.newContext({ locale: 'fr-FR' });
      memberContext = await browser.newContext({ locale: 'fr-FR' });
      const host = await hostContext.newPage();
      const member = await memberContext.newPage();

      await registerAccount(host, 'HoteSondage');
      await host.goto('/groupes');
      await host.getByRole('button', { name: 'Créer un groupe' }).click();
      const createDialog = host.getByRole('dialog', { name: 'Nouveau groupe' });
      await createDialog.getByLabel('Nom').fill('Groupe sondage E2E');
      await createDialog.getByRole('button', { name: 'Créer le groupe' }).click();
      const membersDialog = host.getByRole('dialog', { name: /^Membres de/ });
      await membersDialog.getByRole('button', { name: 'Créer un lien d’invitation' }).click();
      const inviteLink = membersDialog.getByRole('textbox', { name: 'Lien d’invitation' });
      await expect(inviteLink).toHaveValue(/\/g\/[^/]+\/rejoindre$/, { timeout: 15_000 });
      const invitePath = new URL(await inviteLink.inputValue()).pathname;
      await membersDialog.getByRole('button', { name: 'Terminé' }).click();

      await registerAccount(member, 'AmieSondage');
      await member.goto(invitePath);
      await member
        .getByRole('button', { name: /rejoindre/i })
        .first()
        .click();
      await expect(
        member.getByRole('heading', { name: 'Groupe sondage E2E', exact: true })
      ).toBeVisible({
        timeout: 15_000,
      });

      await member.getByRole('button', { name: 'Proposer des dates' }).first().click();
      const pollDialog = member.getByRole('dialog', { name: 'Proposer des dates au groupe' });
      await pollDialog.getByLabel('Titre').fill('Soirée Nolan');
      await pollDialog.getByRole('button', { name: 'Envoyer au groupe' }).click();
      await expect(pollDialog).toBeHidden({ timeout: 15_000 });
      const memberPoll = member.getByRole('article', { name: 'Quand êtes-vous libre ?' });
      await expect(memberPoll).toContainText('Vous avez proposé 2 créneaux pour « Soirée Nolan »');
      await memberPoll.getByRole('radio', { name: 'Libre' }).first().click();

      await host.reload();
      const hostPoll = host.getByRole('article', { name: 'Quand êtes-vous libre ?' });
      await expect(hostPoll).toContainText('Proposé par AmieSondage');
      await hostPoll.getByRole('radio', { name: 'Libre' }).first().click();
      await expect(hostPoll).toContainText('Tout le monde a répondu.', { timeout: 15_000 });
      await expect(hostPoll.getByRole('button', { name: /^Retenir/ })).toHaveCount(0);

      await member.reload();
      await expect(memberPoll).toContainText('Tout le monde a répondu.', { timeout: 15_000 });
      await memberPoll
        .getByRole('button', { name: /^Retenir/ })
        .first()
        .click();
      const nightDialog = member.getByRole('dialog', { name: 'Nouvelle soirée' });
      await expect(nightDialog).toContainText('Créneau retenu dans le sondage du groupe.');
      await nightDialog.getByRole('button', { name: 'Créer la soirée' }).click();
      await member
        .getByRole('dialog', { name: 'Soirée créée' })
        .getByRole('button', { name: 'Ouvrir la soirée' })
        .click();
      await expect(member).toHaveURL(/\/e\/[^/?]+/, { timeout: 15_000 });

      await host.reload();
      await expect(hostPoll).toBeHidden();
      await expect(host.getByRole('heading', { name: /^Soirée Nolan|^Soirée du / })).toBeVisible();
    } finally {
      await hostContext?.close();
      await memberContext?.close();
    }
  });
});
