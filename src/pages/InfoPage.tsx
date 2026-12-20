import { ArrowLeft } from 'lucide-react';

interface InfoPageProps {
  section: 'about' | 'contact' | 'privacy';
  onBack: () => void;
}

const CONTENT = {
  about: {
    kicker: 'About BM Apps',
    title: 'Your Apps. One Place.',
    paragraphs: [
      'BM Apps is a personal Android APK distribution storefront designed to share official builds directly with friends, testers, and early users.',
      'Every application published here receives a dedicated download page with clear version details, Android compatibility requirements, file size, update history, and a direct APK download link.',
      'Only the site administrator can publish, update, replace, or remove applications.',
    ],
  },
  contact: {
    kicker: 'Contact',
    title: 'Get in Touch',
    paragraphs: [
      'Need an updated version of an app, want to report an installation issue, or have feedback about a build hosted on BM Apps?',
      'Reach out directly to the BM Apps publisher who shared the download link with you so they can verify your Android version and provide support.',
    ],
  },
  privacy: {
    kicker: 'Privacy Policy',
    title: 'Simple & Respectful Privacy',
    paragraphs: [
      'BM Apps does not require visitor accounts, does not display advertisements, and does not sell personal information.',
      'Public download counts are recorded solely as aggregate totals per application so the administrator knows how often a release has been downloaded.',
      'Administrator sessions use secure, HTTP-only authentication cookies solely to protect publishing and catalog management actions.',
    ],
  },
};

export function InfoPage({ section, onBack }: InfoPageProps) {
  const data = CONTENT[section];

  return (
    <div className="mx-auto max-w-3xl px-5 py-10 sm:px-6 lg:py-14">
      <button
        type="button"
        onClick={onBack}
        className="mb-6 inline-flex h-10 cursor-pointer items-center gap-2 rounded-xl px-3 text-sm font-medium text-[#4B5565] transition-colors hover:bg-[#0D1930]/5 hover:text-[#0D1930] dark:text-slate-300 dark:hover:bg-white/10 dark:hover:text-white"
      >
        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        <span>Back to home</span>
      </button>

      <article className="glass-panel rounded-3xl p-8 sm:p-12">
        <p className="text-xs font-medium text-[#936D1D] dark:text-[#E7C878]">{data.kicker}</p>
        <h1 className="font-display mt-2 text-3xl font-bold tracking-tight text-[#0D1930] dark:text-white sm:text-4xl">
          {data.title}
        </h1>
        <div className="mt-6 space-y-4 text-base leading-relaxed text-[#4B5565] dark:text-slate-300">
          {data.paragraphs.map((text, index) => (
            <p key={index}>{text}</p>
          ))}
        </div>
      </article>
    </div>
  );
}
