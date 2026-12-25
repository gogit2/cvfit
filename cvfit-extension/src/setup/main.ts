import { api } from '../api';
import { BOARDS } from '../boards/boards';
import { Board } from '../types';

const NAMES: Record<Board, string> = {
  WUZZUF: 'Wuzzuf', INDEED: 'Indeed', NAUKRIGULF: 'NaukriGulf', BAYT: 'Bayt', LINKEDIN: 'LinkedIn', FACEBOOK: 'Facebook',
};

/** Browsers grant site access only from a click on the extension's own page, so it is done here. */
const list = document.getElementById('boards')!;
for (const [board, name] of Object.entries(NAMES) as [Board, string][]) {
  const origins = [`https://*.${BOARDS[board].host}/*`];
  const row = document.createElement('li');
  const button = document.createElement('button');
  row.append(name, button);
  list.append(row);
  let allowed = false;
  const show = async () => {
    allowed = await api.permissions.contains({ origins });
    button.textContent = allowed ? 'Remove' : 'Allow';
    button.setAttribute('aria-label', `${button.textContent} ${name}`);
  };
  button.addEventListener('click', () => {
    const change = allowed ? api.permissions.remove({ origins }) : api.permissions.request({ origins });
    void change.then(show, show);
  });
  void show();
}

void api.extension.isAllowedIncognitoAccess().then((ok) => {
  document.getElementById('private')!.textContent = ok
    ? 'Done: private windows are allowed.'
    : 'Not allowed yet. Firefox: open Add-ons, choose CVFit Job Search, and set "Run in Private Windows" to Allow. ' +
      'Chrome or Edge: open the extension\u2019s details and turn on "Allow in Incognito" or "Allow in InPrivate".';
});
