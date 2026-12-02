import { useEffect, useState } from 'react';
import { ArrowLeft, Check, Clipboard, ShieldCheck } from 'lucide-react';
import { getPrivacyPolicy } from '@/lib/adminService';

const sections = [
  {
    title: '1. Services Covered by This Policy',
    content: (
      <>
        <p>This Privacy Policy applies to information collected through services including:</p>
        <ul>
          <li><strong>VindiStream</strong> - streaming, TV channels, live broadcasting, video content, live chat, and media services.</li>
          <li><strong>VindiBiz</strong> - business profiles, online stores, product catalogues, business teams, marketplace services, business management tools, subscriptions, and related services.</li>
          <li><strong>Vindi-Edu</strong> - school, teacher, student, parent, education, assignments, assessments, and online-class services.</li>
          <li><strong>VindiStream Marketplace</strong> - business listings, products, services, orders, and related marketplace activities.</li>
          <li><strong>Video and Data Analysis Services</strong> - video processing, sports analysis, AI-assisted analysis, reports, and related tools.</li>
        </ul>
        <p>Different services may collect different categories of information depending on the features you use.</p>
      </>
    ),
  },
  {
    title: '2. Information We Collect',
    content: (
      <>
        <h3>2.1 Account Information</h3>
        <p>When you create or use an account, we may collect:</p>
        <ul><li>Full name</li><li>Email address</li><li>Phone number</li><li>Username</li><li>Password or authentication information</li><li>Profile photograph</li><li>Account type</li><li>Organisation information</li><li>User role</li><li>Account preferences</li><li>Subscription information</li></ul>
        <h3>2.2 VindiBiz Information</h3>
        <p>When you use VindiBiz, we may collect and process information relating to your business, including:</p>
        <ul><li>Business name, description, category, contact information, location, profile information, logo, and images</li><li>Products and services, descriptions, prices, images, and inventory information</li><li>Business operating information and team-member information</li><li>Customer information submitted by the business</li><li>Orders, transaction information, subscription information, and business analytics</li></ul>
        <p>VindiBiz may allow businesses to create an online presence, display products and services, manage business teams, interact with customers, and participate in marketplace activities.</p>
        <p>Businesses are responsible for ensuring that information they submit about customers, employees, team members, or other individuals is collected and used lawfully.</p>
      </>
    ),
  },
  {
    title: '3. VindiBiz Business Teams',
    content: <><p>Where VindiBiz provides business-team functionality, we may process information relating to:</p><ul><li>Business owners, administrators, employees, and team members</li><li>Assigned roles and permissions</li><li>Account activity and invitations</li><li>Business-related communications</li></ul><p>Business administrators may control access and permissions for members of their organisation. Users should only be granted access appropriate to their role and responsibilities.</p></>,
  },
  {
    title: '4. VindiBiz Products and Online Stores',
    content: <><p>VindiBiz may allow businesses to create digital catalogues or online stores. Information may include product names, descriptions, categories, prices, images, stock information, store information, promotions, customer enquiries, and orders.</p><p>Information displayed publicly through a business profile or online store may be visible to other users or visitors. Businesses should avoid publishing unnecessary personal information about customers or other individuals in public product listings.</p></>,
  },
  {
    title: '5. Marketplace Information',
    content: <><p>If you use the VindiStream Marketplace or VindiBiz marketplace features, we may process seller information, buyer information, business information, product listings, orders, delivery information, customer communications, transaction information, and payment-related information.</p><p>Where payments are processed by a third-party payment provider, the provider may process payment information under its own privacy policy and terms. VindiStream/VindiBiz may receive limited transaction information necessary to confirm or manage a transaction.</p></>,
  },
  {
    title: '6. Streaming and Media Information',
    content: <><p>When using VindiStream streaming and TV-channel services, we may process video and audio content, live streams, channel information, stream schedules, stream keys, broadcast information, viewer interactions, live-chat messages, comments, logos, advertisements, graphics, and uploaded media.</p><p>Users are responsible for ensuring that they have the necessary rights, permissions, and licences for content uploaded or broadcast through VindiStream.</p></>,
  },
  {
    title: '7. Education Information',
    content: <><p>When using Vindi-Edu, information may include school information, teacher profiles, student profiles, parent or guardian information, classes, subjects, assignments, tests, assessments, attendance information, educational content, online-class information, and teacher-student communications.</p><p>Schools and educational organisations are responsible for ensuring that they have appropriate authority and permissions to provide information to VindiStream.</p></>,
  },
  {
    title: '8. AI and Data Analysis',
    content: <><p>Some VindiStream, VindiBiz, Vindi-Edu, and video-analysis features may use artificial intelligence or automated data-processing technologies for business assistance, educational assistance, content generation, automated summaries, video and sports analysis, business analytics, recommendations, data organisation, and platform administration.</p><p>AI-generated information may not always be accurate and should be reviewed by users before being relied upon for important decisions.</p><p>Users should avoid submitting sensitive personal information to AI tools unless necessary and appropriately authorised.</p></>,
  },
  {
    title: '9. Information About Customers and Other Individuals',
    content: <><p>Businesses using VindiBiz may enter information relating to their customers, suppliers, employees, contractors, or other individuals.</p><p>The business providing such information is responsible for ensuring that it has a lawful basis and appropriate authority to collect and provide that information to VindiBiz. VindiBiz may process such information only as reasonably necessary to provide the relevant business services and platform functionality.</p></>,
  },
  {
    title: '10. Technical Information',
    content: <><p>We may automatically collect technical information such as:</p><ul><li>IP address, device type, browser type, and operating system</li><li>Approximate location and login information</li><li>Usage activity and pages and features accessed</li><li>Error, diagnostic, and security information</li></ul><p>This information may be used to maintain platform security, improve performance, troubleshoot problems, and understand how our services are used.</p></>,
  },
  {
    title: '11. How We Use Information',
    content: <><p>We may use information to:</p><ul><li>Create and manage accounts</li><li>Provide VindiStream, VindiBiz, Vindi-Edu, streaming, marketplace, AI, and data-analysis services</li><li>Create and manage business profiles, stores, catalogues, teams, subscriptions, and payments</li><li>Provide customer support and communicate with users</li><li>Improve our services and develop new products and features</li><li>Detect fraud and abuse and protect platform security</li><li>Send service notifications</li><li>Comply with applicable legal requirements</li></ul></>,
  },
  {
    title: '12. Payments and Subscriptions',
    content: <><p>VindiBiz and other VindiStream services may provide paid subscriptions, purchases, or other transactions. Payment information may be processed through authorised third-party payment providers.</p><p>We may retain transaction reference, amount, currency, date, subscription type, and payment status. We do not necessarily store complete payment-card information when payment processing is handled by an external payment provider.</p></>,
  },
  {
    title: '13. Cookies and Similar Technologies',
    content: <><p>We may use cookies, local storage, analytics tools, pixels, and similar technologies to keep users signed in, remember preferences, maintain security, analyse usage, improve performance, support platform functionality, and understand user interactions.</p><p>Users may be able to control cookies through their browser or device settings.</p></>,
  },
  {
    title: '14. How We Share Information',
    content: <><p>We may share information with trusted service providers where necessary to operate our services, including providers for cloud hosting, databases, authentication, video processing, AI services, payment processing, email, communications, analytics, security, and technical infrastructure.</p><p>We may also disclose information where required or permitted by applicable law.</p></>,
  },
  {
    title: '15. Business Information That Is Public',
    content: <><p>Information that a VindiBiz user chooses to publish publicly may be visible to other users or members of the public. This may include business name, description, category, location, contact details, logo, product information, product images, prices, store information, and public business posts.</p><p>Users should consider carefully what information they choose to publish publicly.</p></>,
  },
  {
    title: '16. Data Security',
    content: <><p>We use reasonable technical and organisational measures designed to protect information against unauthorised access, unauthorised disclosure, loss, misuse, alteration, and destruction. No online platform can guarantee complete security.</p><p>Users are responsible for protecting their account credentials and should notify us if they believe their account has been compromised.</p></>,
  },
  {
    title: '17. Data Retention',
    content: <><p>We may retain information for as long as reasonably necessary to provide our services, maintain accounts and business records, complete transactions, meet contractual obligations, comply with legal requirements, resolve disputes, prevent fraud and abuse, and maintain technical and security records.</p><p>Retention periods may vary depending on the type and purpose of the information.</p></>,
  },
  {
    title: "18. Children's Privacy",
    content: <><p>Some VindiStream services, particularly Vindi-Edu, may be used by schools and may involve students.</p><p>Where children or students are involved, schools, parents, guardians, and authorised organisations are responsible for ensuring that appropriate permissions and legal requirements are satisfied.</p><p>VindiStream does not encourage children to provide unnecessary personal information directly to the platform.</p></>,
  },
  {
    title: '19. Your Privacy Rights',
    content: <><p>Depending on applicable law, you may have rights to:</p><ul><li>Request access to personal information</li><li>Request correction of inaccurate information</li><li>Request deletion of certain information</li><li>Request restriction of certain processing</li><li>Object to certain processing</li><li>Withdraw consent where applicable</li><li>Request information about how your data is processed</li></ul><p>Certain rights may be subject to legal, contractual, security, or operational limitations.</p></>,
  },
  {
    title: '20. Third-Party Services',
    content: <><p>VindiStream, VindiBiz, and related services may integrate with third-party services, including payment providers, AI providers, hosting providers, communication services, social-media platforms, and other external systems.</p><p>Third-party services may have separate privacy policies. We are not responsible for privacy practices outside our control.</p></>,
  },
  {
    title: '21. International Data Processing',
    content: <p>Our service providers or technical infrastructure may operate in countries different from the country in which you live. Where information is transferred internationally, we will take reasonable steps to address applicable data-protection requirements.</p>,
  },
  {
    title: '22. Organisations Using VindiStream and VindiBiz',
    content: <><p>Businesses, schools, churches, sports organisations, clubs, companies, and other organisations using our services may provide information relating to their members, employees, customers, students, or other individuals.</p><p>Such organisations are responsible for providing appropriate privacy notices, obtaining required permissions, using the platform lawfully, ensuring submitted information is accurate, managing access permissions, and protecting information they control.</p></>,
  },
  {
    title: '23. Account Closure and Data Deletion',
    content: <><p>Users may request closure of their account or deletion of eligible personal information.</p><p>Some information may need to be retained where required for legal compliance, financial records, fraud prevention, security, dispute resolution, contractual obligations, or legitimate business purposes.</p><p>Deleting an account may also result in loss of access to associated VindiBiz business profiles, stores, content, or services.</p></>,
  },
  {
    title: '24. Changes to This Privacy Policy',
    content: <><p>We may update this Privacy Policy from time to time due to new products or services, changes to VindiStream or VindiBiz, changes in technology, changes in data-processing practices, or changes in applicable laws.</p><p>The “Last Updated” date at the beginning of this policy will be changed when the policy is updated.</p></>,
  },
  {
    title: '25. Contact Us',
    content: <><p>For questions, privacy requests, or concerns regarding this Privacy Policy, please contact us.</p><p><strong>VindiStream</strong><br />Website: <a href="http://www.vindistream.com">www.vindistream.com</a><br />Products: VindiStream | VindiBiz | Vindi-Edu | VindiStream Marketplace<br />Privacy Email: Insert privacy email address<br />Business Address: Insert registered business address</p></>,
  },
];

export default function PrivacyPolicy() {
  const [publishedPolicy, setPublishedPolicy] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    getPrivacyPolicy()
      .then((policy) => setPublishedPolicy(policy))
      .catch((error) => console.error('Failed to load published privacy policy:', error));
  }, []);

  const copyPolicyUrl = async () => {
    try {
      await navigator.clipboard.writeText(`${window.location.origin}/privacy-policy`);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch (error) {
      console.error('Failed to copy privacy policy URL:', error);
    }
  };

  return (
    <main className="min-h-screen bg-gray-950 text-gray-200">
      <div className="mx-auto max-w-4xl px-4 py-8 sm:px-6 sm:py-12">
        <a href="/" className="mb-8 inline-flex items-center gap-2 text-sm text-gray-400 transition-colors hover:text-white">
          <ArrowLeft className="h-4 w-4" /> Back to VindiStream
        </a>
        <article className="rounded-2xl border border-gray-800 bg-gray-900/80 p-6 shadow-2xl sm:p-10">
          <header className="border-b border-gray-800 pb-8">
            <div className="mb-5 inline-flex items-center gap-2 rounded-full border border-purple-500/30 bg-purple-500/10 px-3 py-1 text-xs font-semibold uppercase tracking-wider text-purple-300">
              <ShieldCheck className="h-4 w-4" /> Privacy
            </div>
            <h1 className="text-3xl font-bold tracking-tight text-white sm:text-4xl">VindiStream &amp; VindiBiz Privacy Policy</h1>
            <div className="mt-3 flex flex-col gap-3 text-sm text-gray-400 sm:flex-row sm:items-center sm:justify-between">
              <p>Last Updated: {publishedPolicy ? 'Published policy' : '17 September 2026'}</p>
              <button onClick={() => void copyPolicyUrl()} className="inline-flex items-center gap-2 self-start rounded-lg border border-gray-700 px-3 py-2 text-xs font-semibold text-gray-300 transition-colors hover:border-purple-400/50 hover:text-white">
                {copied ? <Check className="h-4 w-4 text-emerald-400" /> : <Clipboard className="h-4 w-4" />}
                {copied ? 'URL copied' : 'Copy policy URL'}
              </button>
            </div>
            <p className="mt-6 leading-7 text-gray-300">VindiStream (“VindiStream”, “we”, “us”, or “our”) is a digital platform providing streaming, media, education, business, marketplace, communication, and data-analysis services.</p>
            <p className="mt-4 leading-7 text-gray-300">This Privacy Policy applies to VindiStream and its related products, applications, websites, and services, including <strong className="text-white">VindiBiz</strong> and <strong className="text-white">Vindi-Edu</strong>. It explains how we collect, use, store, protect, and share personal and business information when you use our services.</p>
          </header>
          {publishedPolicy ? (
            <div className="mt-8 whitespace-pre-wrap leading-7 text-gray-300">{publishedPolicy}</div>
          ) : (
            <div className="policy-content mt-8 space-y-8">
              {sections.map((section) => (
                <section key={section.title}>
                  <h2>{section.title}</h2>
                  <div>{section.content}</div>
                </section>
              ))}
            </div>
          )}
        </article>
      </div>
      <style>{`.policy-content h2{margin-bottom:1rem;font-size:1.25rem;font-weight:700;color:#fff}.policy-content h3{margin:1.5rem 0 .75rem;font-size:1rem;font-weight:700;color:#f3f4f6}.policy-content p{margin-top:.75rem;line-height:1.75;color:#d1d5db}.policy-content ul{margin-top:.75rem;padding-left:1.25rem;line-height:1.75;color:#d1d5db;list-style:disc}.policy-content li{padding-left:.25rem}.policy-content a{color:#c4b5fd;text-decoration:underline}.policy-content strong{color:#f9fafb}`}</style>
    </main>
  );
}