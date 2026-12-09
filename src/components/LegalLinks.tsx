import { useEffect, useId, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { TERMS_VERSION } from '../auth/terms.ts';
import './LegalLinks.css';

type Policy = 'privacy' | 'terms';

const projectContact = (
  <p>
    For questions, contact the UniVerse maintainers through the{' '}
    <a href="https://github.com/mderyugaTheYounger/UniVerse/issues">project issue tracker</a>.
    Keep account details and other personal information out of public issues.
  </p>
);

function PrivacyPolicy() {
  return (
    <>
      <h3>Sign-in and your account</h3>
      <p>
        When you sign in with Google, UniVerse receives your campus email, Google account ID, and,
        when provided, your display name and profile picture URL. We use this information to
        verify campus eligibility, identify your account, and display your profile.
      </p>
      <h3>Profile and activity</h3>
      <p>
        UniVerse stores your account and profile information, including optional details you
        enter, such as contact information or gender identity. It can also store roommate
        preferences, saved roommates, connection requests, reviews, posts, and shared course
        plans. Other users can see information you publish, such as reviews and roommate
        listings. Uploaded profile pictures are stored in Amazon S3 when uploads are available.
      </p>
      <h3>Cookies and browser storage</h3>
      <p>
        A session cookie keeps you signed in. Browser storage remembers some profile edits
        and preferences, and whether you dismissed the privacy notice. UniVerse records
        the Terms version and acceptance time when you create an account.
      </p>
      {projectContact}
    </>
  );
}

function TermsOfService() {
  return (
    <>
      <p>Version {TERMS_VERSION}</p>
      <h3>Accounts and eligibility</h3>
      <p>
        Use your own eligible UNC Charlotte Google account. Keep access to your account secure
        and use UniVerse features only for their intended purposes.
      </p>
      <h3>Community conduct</h3>
      <p>
        Treat other users respectfully. Do not impersonate others, harass or spam users, or
        publish someone else’s private information without their permission. Only share content
        you have permission to post.
      </p>
      <h3>Using UniVerse information</h3>
      <p>
        UniVerse is a student project. Course planning, housing information, and user posts are
        informational. Confirm degree requirements with university resources and verify housing
        details before making a decision.
      </p>
      {projectContact}
    </>
  );
}

export function LegalPage({ policy }: { policy: Policy }) {
  const isPrivacy = policy === 'privacy';

  return (
    <main className="legal-page">
      <header>
        <Link to="/">&larr; Back to UniVerse Home</Link>
        <h1 data-page-title tabIndex={-1}>
          {isPrivacy ? 'Privacy Policy' : 'Terms of Service'}
        </h1>
      </header>
      {isPrivacy ? <PrivacyPolicy /> : <TermsOfService />}
    </main>
  );
}

function LegalDialog({ policy, onClose }: { policy: Policy; onClose: () => void }) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const isPrivacy = policy === 'privacy';

  useEffect(() => {
    const dialog = dialogRef.current;
    if (dialog && !dialog.open) dialog.showModal();
  }, []);

  return (
    <dialog className="legal-dialog" ref={dialogRef} aria-labelledby={titleId} onClose={onClose}>
      <header>
        <h2 id={titleId}>{isPrivacy ? 'Privacy Policy' : 'Terms of Service'}</h2>
        <button type="button" autoFocus onClick={() => dialogRef.current?.close()}>Close</button>
      </header>
      {isPrivacy ? <PrivacyPolicy /> : <TermsOfService />}
    </dialog>
  );
}

export default function LegalLinks() {
  const [policy, setPolicy] = useState<Policy | null>(null);

  return (
    <>
      <div className="legal-links">
        <button type="button" aria-haspopup="dialog" onClick={() => setPolicy('privacy')}>
          Privacy Policy
        </button>
        <button type="button" aria-haspopup="dialog" onClick={() => setPolicy('terms')}>
          Terms of Service
        </button>
      </div>
      {policy && <LegalDialog policy={policy} onClose={() => setPolicy(null)} />}
    </>
  );
}
