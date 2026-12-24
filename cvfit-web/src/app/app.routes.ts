import { Routes } from '@angular/router';

export const routes: Routes = [
  {
    path: '',
    pathMatch: 'full',
    title: 'CVFit — Make your CV fit the job',
    loadComponent: () => import('./features/wizard/wizard.component').then((m) => m.WizardComponent),
  },
  {
    path: 'power',
    title: 'Power my CV — CVFit',
    loadComponent: () =>
      import('./features/power/power-wizard.component').then((m) => m.PowerWizardComponent),
  },
  {
    path: 'privacy',
    title: 'Privacy — CVFit',
    loadComponent: () => import('./features/privacy/privacy.page').then((m) => m.PrivacyPage),
  },
  { path: '**', redirectTo: '' },
];
