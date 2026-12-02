import type { OrchestratorPorts } from '../domain/gyms/orchestrators';
import type { PlatformDatabase } from './connection';

export function platformOrchestratorPorts(platform: PlatformDatabase): OrchestratorPorts {
  return {
    list: () =>
      platform
        .selectFrom('people')
        .select(['id as personId', 'email'])
        .where('is_orchestrator', '=', true)
        .orderBy('email')
        .execute(),

    findConfirmedPerson: (email) =>
      platform
        .selectFrom('people')
        .select(['id as personId', 'email'])
        .where('email', '=', email)
        .where('email_confirmed_at', 'is not', null)
        .executeTakeFirst(),

    async grant(personId) {
      await platform
        .updateTable('people')
        .set({ is_orchestrator: true })
        .where('id', '=', personId)
        .execute();
    },

    revoke: (personId) =>
      platform.transaction().execute(async (trx) => {
        // Lock every orchestrator row so concurrent removals see each other (FR-013).
        const orchestrators = await trx
          .selectFrom('people')
          .select('id')
          .where('is_orchestrator', '=', true)
          .forUpdate()
          .execute();
        if (!orchestrators.some((o) => o.id === personId)) return 'not_found' as const;
        if (orchestrators.length === 1) return 'last' as const;
        await trx
          .updateTable('people')
          .set({ is_orchestrator: false })
          .where('id', '=', personId)
          .execute();
        return 'ok' as const;
      }),
  };
}
