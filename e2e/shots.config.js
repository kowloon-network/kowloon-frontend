// Layout screenshots (not tests): every main page, desktop + phone, in the
// normal left-to-right layout or mirrored right-to-left (SHOTS_DIR_MODE=rtl).
// Used to check RTL mirroring and that LTR didn't move. Run:
//   SHOTS_OUT=/some/dir SHOTS_DIR_MODE=ltr npx playwright test -c e2e/shots.config.js
import base from './playwright.config.js'
export default { ...base, testDir: './shots', retries: 0 }
