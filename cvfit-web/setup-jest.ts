import { setupZonelessTestEnv } from 'jest-preset-angular/setup-env/zoneless';
import { toHaveNoViolations } from 'jest-axe';

setupZonelessTestEnv();
expect.extend(toHaveNoViolations);
