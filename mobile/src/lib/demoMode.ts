// The switch of demo mode, without any other import so that the lowest
// layers (network, local storage) can read it.
//
// Memory only: closing the app always ends the demo.

let on = false;

/** Signed in as nobody: no row of any real account has this id. */
export const DEMO_USER_ID = '00000000-0000-4000-8000-00000000de40';

export function isDemo(): boolean {
  return on;
}

/** What the demo writes to the phone. Kept in memory and dropped with it. */
let notes = new Map<string, string>();

export function demoNotes(): Map<string, string> {
  return notes;
}

export function setDemo(next: boolean): void {
  on = next;
  notes = new Map();
}
