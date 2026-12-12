import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { RouterLink, RouterOutlet } from '@angular/router';

import { ThemeService } from './core/theme.service';
import { ThemeToggleComponent } from './shared/theme-toggle/theme-toggle.component';

@Component({
  selector: 'app-root',
  imports: [RouterOutlet, RouterLink, ThemeToggleComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <a class="skip-link" href="#main">Skip to main content</a>
    <header class="app-header">
      <div class="header-inner">
        <a routerLink="/" class="brand" aria-label="CVFit home">
          <span class="logo" aria-hidden="true">
            <svg viewBox="0 0 24 24" width="20" height="20" focusable="false">
              <path
                d="M6 3h8l5 5v13a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1Zm2 10.5 2.5 2.5L16 10.5"
                fill="none"
                stroke="currentColor"
                stroke-width="2"
                stroke-linecap="round"
                stroke-linejoin="round"
              />
            </svg>
          </span>
          <span class="brand-name">CVFit</span>
        </a>
        <nav class="header-nav" aria-label="Site">
          <a routerLink="/privacy" class="nav-link">Privacy</a>
          <app-theme-toggle />
        </nav>
      </div>
    </header>
    <main id="main" tabindex="-1">
      <router-outlet />
    </main>
  `,
  styles: `
    :host { display: block; min-height: 100%; }
    .app-header {
      position: sticky; top: 0; z-index: 10;
      background: var(--cv-surface);
      backdrop-filter: blur(12px);
      border-bottom: 1px solid var(--cv-border);
      box-shadow: 0 1px 0 rgb(128 173 242 / 0.15);
    }
    .header-inner {
      max-width: 1200px; margin: 0 auto;
      display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap;
      gap: var(--cv-space-2) var(--cv-space-4);
      padding: var(--cv-space-2) var(--cv-space-4);
      min-height: 64px;
    }
    .brand {
      display: inline-flex; align-items: center; gap: var(--cv-space-2);
      min-height: 44px;
      color: var(--mat-sys-on-surface);
      text-decoration: none;
      font: var(--mat-sys-title-large);
      font-weight: 700;
    }
    .logo {
      display: inline-grid; place-items: center;
      width: 36px; height: 36px; border-radius: 10px;
      background: var(--cv-gradient-brand);
      color: var(--cv-on-pastel);
      box-shadow: 0 2px 8px rgb(128 173 242 / 0.35);
    }
    .header-nav { display: flex; align-items: center; gap: var(--cv-space-3); }
    .nav-link {
      display: inline-flex; align-items: center; min-height: 44px; padding: 0 var(--cv-space-2);
      color: var(--mat-sys-on-surface); font: var(--mat-sys-label-large); text-decoration: none;
      border-radius: var(--cv-radius-control);
    }
    .nav-link:hover { background: color-mix(in srgb, var(--cv-lavender) 35%, transparent); }
    main { display: block; outline: none; }
    .skip-link {
      position: absolute; left: -9999px; top: 0; z-index: 1000;
      background: var(--mat-sys-surface); color: var(--mat-sys-on-surface); padding: 8px 12px;
    }
    .skip-link:focus { left: 8px; top: 8px; }
    @media (max-width: 599.98px) {
      .header-inner { padding: var(--cv-space-2) var(--cv-space-3); }
    }
  `,
})
export class AppComponent {
  constructor() {
    // Apply the saved theme choice (or the device setting) before the first screen renders.
    inject(ThemeService);
  }
}
