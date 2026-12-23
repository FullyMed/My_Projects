import React from 'react';
import LegalPageLayout from '../components/LegalPageLayout';
import { usePageMeta } from '../hooks/usePageMeta';

const PrivacyPage: React.FC = () => {
  usePageMeta(
    'Privacy Policy | JourneySet',
    'What JourneySet stores about you, where it keeps it, and how to delete it.',
    '/privacy'
  );

  return (
    <LegalPageLayout title="Privacy Policy" lastUpdated="December 23, 2026">
      <section>
        <h2>1. Overview</h2>
        <p>
          This Privacy Policy explains what JourneySet collects, how we use it and the choices you
          have. We only collect what we need to run the app. Your tasks, goals and events are
          yours, and we don't sell your data.
        </p>
      </section>

      <section>
        <h2>2. What we collect</h2>
        <ul>
          <li>The email address and name you give when you sign up.</li>
          <li>The tasks, goals (with their progress) and calendar events you create, including the titles, descriptions, dates, times and categories you enter.</li>
          <li>On your own device: your theme, your compact mode setting and an offline copy of your data. Your browser keeps these in <code>localStorage</code> so you can still see what you loaded before if the server can't be reached.</li>
          <li>Visit statistics from Google Analytics, only if you accept cookies. Section 5 lists what's in them.</li>
        </ul>
      </section>

      <section>
        <h2>3. How we use it</h2>
        <p>We use this information only to:</p>
        <ul>
          <li>Sign you in and keep your account secure.</li>
          <li>Store your planner, goals and calendar, and keep them in sync across your sessions and devices.</li>
          <li>Show your data back to you.</li>
          <li>Count visits and new sign-ups, if you accept cookies, so we know whether people find JourneySet.</li>
        </ul>
        <p>We don't use your data for advertising, and we don't sell or rent it to anyone.</p>
      </section>

      <section>
        <h2>4. Where your data is stored</h2>
        <p>
          Your data lives in a PostgreSQL database hosted by{' '}
          <a href="https://supabase.com" target="_blank" rel="noopener noreferrer">Supabase</a>.
          Every table uses Row Level Security, so the database only returns rows where{' '}
          <code>auth.uid() = user_id</code>. The database itself keeps your data apart from other
          users' data, on top of the checks in the app's code. Your browser also keeps a read-only
          offline copy of your own data in <code>localStorage</code>.
        </p>
      </section>

      <section>
        <h2>5. Cookies and local storage</h2>
        <p>
          JourneySet uses your browser's <code>localStorage</code> to remember your theme, your
          compact mode setting and your cookie choice, and to keep the offline copy of your
          planner, goals and events. Supabase also keeps your sign-in session in browser storage,
          so you stay signed in between visits. The app needs these to work.
        </p>
        <p>
          We'd also like to count visits with Google Analytics, but only if you choose{' '}
          <strong>Accept</strong> when we ask. Until then, nothing from Google Analytics loads. If
          you accept:
        </p>
        <ul>
          <li>It counts visits to the home page, Terms of Use and Privacy Policy, and it counts when someone creates an account.</li>
          <li>It collects which of those pages you opened, when and for how long, the site you came from, your browser, device type, screen size and language, and a rough location such as your city.</li>
          <li>It sets cookies whose names start with <code>_ga</code>. They hold a random number that tells Google you've visited before, and they last up to two years.</li>
          <li>It never gets your name, your email address, or your tasks, goals and events. We don't send it anything while you're using your planner, goals, calendar or settings.</li>
        </ul>
        <p>
          We've turned off Google's advertising features, so we don't use this to show you ads. To
          change your mind, choose <strong>Cookie settings</strong> at the bottom of this page. If
          you pick <strong>No thanks</strong>, we stop counting and delete the cookies.
        </p>
      </section>

      <section>
        <h2>6. Who we share data with</h2>
        <p>
          <a href="https://supabase.com" target="_blank" rel="noopener noreferrer">Supabase</a>{' '}
          hosts the database and the sign-in system that run the Service, so your account and
          everything you enter is stored there. If you accept cookies, Google gets the visit
          statistics described in section 5. Google explains{' '}
          <a href="https://policies.google.com/technologies/partner-sites" target="_blank" rel="noopener noreferrer">
            how it uses information from sites like ours
          </a>. We don't share your personal data with anyone else, and we don't share it for
          marketing.
        </p>
      </section>

      <section>
        <h2>7. How long we keep data, and deleting it</h2>
        <p>
          We keep your account and content for as long as your account exists. You can delete
          single tasks, goals and events in the app at any time. You can clear the offline copy
          from <strong>Settings → Clear offline copy</strong>, and signing out clears it too. You
          can delete your account, with all your tasks, goals and events, yourself from{' '}
          <strong>Settings → Delete account</strong>. The deletion happens straight away and
          can't be undone.
        </p>
      </section>

      <section>
        <h2>8. Your choices</h2>
        <p>At any time, you can:</p>
        <ul>
          <li>See and edit anything you've entered in the app. Your name is under <strong>Settings → Change name</strong>.</li>
          <li>Download everything you've entered as one file from <strong>Settings → Download my data</strong>.</li>
          <li>Print your planner, goals or calendar, or save them as a PDF, with the <strong>Export</strong> button.</li>
          <li>Delete single items, or clear the offline copy from Settings.</li>
          <li>Accept or turn off Google Analytics with <strong>Cookie settings</strong> at the bottom of this page.</li>
          <li>Sign out, which ends your session on this device and removes the offline copy of your data from this browser. To end your sessions everywhere, use <strong>Settings → Sign out on all devices</strong>.</li>
          <li>Delete your account and all its data from <strong>Settings → Delete account</strong>.</li>
        </ul>
      </section>

      <section>
        <h2>9. Children</h2>
        <p>
          JourneySet isn't meant for children under 13, and we don't knowingly collect
          information from them.
        </p>
      </section>

      <section>
        <h2>10. Changes to this policy</h2>
        <p>
          We may update this Privacy Policy. When we make a material change, we'll update the
          "Last updated" date above.
        </p>
      </section>

      <section>
        <h2>11. Contact</h2>
        <p>
          You can send questions about this policy, or requests to see or delete your data,
          through the project's{' '}
          <a href="https://github.com/FullyMed/My_Projects" target="_blank" rel="noopener noreferrer">
            GitHub repository
          </a>.
        </p>
      </section>
    </LegalPageLayout>
  );
};

export default PrivacyPage;
