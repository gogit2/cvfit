import { ChangeDetectionStrategy, Component } from '@angular/core';
import { RouterLink } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';

@Component({
  selector: 'app-privacy-page',
  imports: [RouterLink, MatButtonModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <article class="privacy cv-card">
      <h1>Privacy notice</h1>
      <p>CVFit is built to keep as little of your information as possible.</p>
      <h2>What happens to your CV</h2>
      <ul>
        <li>Your CV and the job description are processed <strong>only for the request you make</strong>.</li>
        <li>They are <strong>not saved</strong> on our servers and their content is <strong>not written to logs</strong> or error reports.</li>
        <li>Before any analysis, <strong>contact details are removed</strong> from your CV text: email addresses, phone numbers and web/profile links.</li>
        <li>Where the text goes depends on the analysis option you choose, which is always named before you submit:
          <ul>
            <li><strong>Claude</strong>: sent to Anthropic for analysis.</li>
            <li><strong>Local model</strong>: analyzed by a model on the CVFit server; not sent to an outside AI.</li>
            <li><strong>Google Gemini</strong>: sent to Google. On Google's free tier, Google may use the content to improve its
              products and it may be reviewed by people; this option asks for your separate consent.</li>
            <li><strong>Groq</strong>: sent to Groq, which runs an open AI model. Groq says it doesn't keep the content by
              default, but may log it for a while to fix errors or look into abuse.</li>
            <li><strong>Use your own AI / Open in Claude</strong>: CVFit reads your file only to build a prompt. You send that prompt
              to an AI service of your choice yourself; CVFit does not send it to any AI.</li>
          </ul>
        </li>
        <li>The results live only in your browser tab. Refreshing or closing the page clears them; your CV, the job description and the results are never kept in browser storage.</li>
        <li>CVFit remembers only two things on your device: your Light / Dark / System theme choice, and your AI key
          if you tick "Remember this key".</li>
      </ul>
      <h2>Your AI key</h2>
      <ul>
        <li>Claude, Gemini and Groq run on <strong>your own account</strong>, with the API key you enter.</li>
        <li>Your key goes to the CVFit server with each AI request, and from there only to the AI you chose. It is
          <strong>never saved or written to logs</strong> on the server.</li>
        <li>Your browser forgets the key when you refresh or close the page, unless you tick "Remember this key".
          Untick it to remove the saved key.</li>
      </ul>
      <h2>Power my CV (LaTeX)</h2>
      <ul>
        <li>Your <code>.tex</code> file is processed <strong>in memory for this request only</strong> and is not saved.</li>
        <li>Only the text of your CV is used. Your header (name, contact details), LaTeX comments and layout commands are
          <strong>never sent to an AI or put in a prompt</strong>, and contact details are removed from the text that is.</li>
        <li>The same options apply as above. With "Use your own AI" / "Open in Claude", your file's text comes back to your
          browser so it can be checked again with the AI's answer; CVFit still sends nothing to an AI.</li>
        <li>Your tailored file is <strong>built in your browser</strong>. It is never stored on our servers.</li>
      </ul>
      <h2>Find jobs</h2>
      <ul>
        <li>Your CV is used to suggest searches. The job-related parts (skills, titles, years, languages) and the
          <strong>text of the jobs found</strong> are sent to the AI you choose. Nothing is saved.</li>
        <li>If you type job titles instead, no CV or AI is used. Your search goes only to the job boards you choose.</li>
        <li>The CVFit extension looks only for jobs, in the windows it opens, on the boards you allow. It never reads
          your messages, passwords or cookies.</li>
        <li>Where CVFit searches Facebook by itself, it also opens your groups, public job groups and your home page, to find job posts. Posts that are not about jobs
          never leave that page.</li>
        <li>The job boards see your visits like any other visit. If you use your own account, the board may limit or ban it.</li>
        <li>Your searches and results are cleared when you refresh or close the page.
          If you download them, the Excel file is made in your browser and saved only on your device.</li>
      </ul>
      <h2>No account, no history</h2>
      <p>You don't need to sign in, and CVFit does not keep a history of your analyses.</p>
      <h2>Your consent</h2>
      <p>We ask for your consent each time before your CV is analysed. If you don't agree, don't submit your CV.</p>
      <p><a mat-stroked-button routerLink="/">Back to CVFit</a></p>
    </article>
  `,
  styles: `
    :host { display: block; padding: var(--cv-space-4); }
    .privacy { max-width: 760px; margin: var(--cv-space-4) auto; padding: var(--cv-space-5) var(--cv-space-6); }
    h1 { font: var(--mat-sys-headline-medium); font-weight: 700; margin-top: 0; }
    h2 { font: var(--mat-sys-title-medium); margin-top: var(--cv-space-5); }
    li { margin-bottom: var(--cv-space-2); }
    @media (max-width: 599.98px) {
      :host { padding: var(--cv-space-3); }
      .privacy { padding: var(--cv-space-4); margin-top: 0; }
    }
  `,
})
export class PrivacyPage {}
