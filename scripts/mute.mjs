// Silences every browser a check launches, for a machine someone is sitting at. Preload it:
//   NODE_OPTIONS="--import ./scripts/mute.mjs" npm run score -- --full
import {chromium} from 'playwright';

const launch=chromium.launch.bind(chromium);
chromium.launch=(options={})=>launch({...options,args:[...new Set([...(options.args??[]),'--mute-audio'])]});
