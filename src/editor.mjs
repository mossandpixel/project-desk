// The full-page view: an untitled .projectdesk file opens here. Its content is not used, but the
// editor still subscribes to the document so Orca knows it has loaded.
import { startDesk } from './ui.mjs';

globalThis.orca?.document?.onDidChange?.(() => {});
await startDesk(globalThis.orca, document);
