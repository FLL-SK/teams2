export type EventFeeSource = 'event' | 'program' | 'none';

/**
 * Odkiaľ sa berú poplatky za registráciu na turnaj (#339).
 * Turnaj s vlastnými poplatkami poplatky programu nikdy nepreberá – ani keď zatiaľ žiadne nemá.
 */
export function getEventFeeSource(event: {
  ownFeesAllowed?: boolean | null;
  inheritProgramFees?: boolean | null;
}): EventFeeSource {
  if (event.ownFeesAllowed) {
    return 'event';
  }
  return event.inheritProgramFees ? 'program' : 'none';
}
