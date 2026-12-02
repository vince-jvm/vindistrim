import React, { useState } from 'react';
import { Heart, Copy, Check, ExternalLink, Phone, Mail, CreditCard, Globe, BookOpen, ChevronDown, ChevronUp, Users, Gift } from 'lucide-react';
import { toast } from '@/components/ui/use-toast';

const paymentMethods = [
  {
    id: 'mtn-momo',
    name: 'MTN MoMo (Mobile Money)',
    icon: <Phone className="w-6 h-6" />,
    gradient: 'from-yellow-500 to-amber-500',
    bgGlow: 'bg-yellow-500/10',
    borderColor: 'border-yellow-500/30',
    textColor: 'text-yellow-400',
    details: [
      { label: 'Recipient Name', value: 'Vincent Miyende' },
      { label: 'Network', value: 'MTN' },
      { label: 'Phone Number', value: '+260 769 218 841' },
    ],
    instructions: 'Send via MTN Mobile Money (MoMo) to the number above. Please include your name in the transaction reference.',
  },
  {
    id: 'airtel-money',
    name: 'Airtel Money',
    icon: <Phone className="w-6 h-6" />,
    gradient: 'from-red-500 to-rose-600',
    bgGlow: 'bg-red-500/10',
    borderColor: 'border-red-500/30',
    textColor: 'text-red-400',
    details: [
      { label: 'Recipient Name', value: 'Vincent Miyende' },
      { label: 'Network', value: 'Airtel' },
      { label: 'Phone Number', value: '+260 769 218 841' },
    ],
    instructions: 'Send via Airtel Money to the number above. Please include your name in the transaction reference.',
  },
  {
    id: 'zamtel-kwacha',
    name: 'Zamtel Kwacha',
    icon: <Phone className="w-6 h-6" />,
    gradient: 'from-green-500 to-emerald-600',
    bgGlow: 'bg-green-500/10',
    borderColor: 'border-green-500/30',
    textColor: 'text-green-400',
    details: [
      { label: 'Recipient Name', value: 'Vincent Miyende' },
      { label: 'Network', value: 'Zamtel' },
      { label: 'Phone Number', value: '+260 769 218 841' },
    ],
    instructions: 'Send via Zamtel Kwacha to the number above. Please include your name in the transaction reference.',
  },
  {
    id: 'mukuru',
    name: 'Mukuru',
    icon: <Globe className="w-6 h-6" />,
    gradient: 'from-orange-500 to-amber-600',
    bgGlow: 'bg-orange-500/10',
    borderColor: 'border-orange-500/30',
    textColor: 'text-orange-400',
    details: [
      { label: 'Recipient Name', value: 'Vincent Miyende' },
      { label: 'Network', value: 'MTN' },
      { label: 'Phone Number', value: '+260 769 218 841' },
    ],
    instructions: 'Send to Vincent Miyende via Mukuru using the phone number above. Available at any Mukuru agent or via the Mukuru app.',
  },
  {
    id: 'paypal',
    name: 'PayPal',
    icon: <CreditCard className="w-6 h-6" />,
    gradient: 'from-blue-500 to-indigo-600',
    bgGlow: 'bg-blue-500/10',
    borderColor: 'border-blue-500/30',
    textColor: 'text-blue-400',
    details: [
      { label: 'PayPal Email', value: 'vincejvm1993@gmail.com' },
    ],
    instructions: 'Send your tithe or offering via PayPal to the email above. For international donors.',
    link: 'https://paypal.me/vincejvm1993',
  },
];


const scriptures = [
  { text: '"Bring the whole tithe into the storehouse, that there may be food in my house. Test me in this," says the LORD Almighty, "and see if I will not throw open the floodgates of heaven and pour out so much blessing that there will not be room enough to store it."', ref: 'Malachi 3:10' },
  { text: '"Each of you should give what you have decided in your heart to give, not reluctantly or under compulsion, for God loves a cheerful giver."', ref: '2 Corinthians 9:7' },
  { text: '"Honor the LORD with your wealth, with the firstfruits of all your crops; then your barns will be filled to overflowing."', ref: 'Proverbs 3:9-10' },
  { text: '"Give, and it will be given to you. A good measure, pressed down, shaken together and running over, will be poured into your lap."', ref: 'Luke 6:38' },
];

const TithesOfferings: React.FC = () => {
  const [copiedField, setCopiedField] = useState<string | null>(null);
  const [expandedMethod, setExpandedMethod] = useState<string | null>('mtn-momo');

  const [activeScripture, setActiveScripture] = useState(0);

  const copyToClipboard = (text: string, field: string) => {
    navigator.clipboard.writeText(text).then(() => {
      setCopiedField(field);
      toast({ title: 'Copied!', description: `${text} copied to clipboard.` });
      setTimeout(() => setCopiedField(null), 2000);
    });
  };

  return (
    <div className="min-h-screen bg-gray-950 pt-16 pb-12">
      {/* Hero Section */}
      <div className="relative overflow-hidden">
        <div className="absolute inset-0">
          <div className="absolute top-0 left-1/4 w-[600px] h-[400px] bg-purple-500/10 rounded-full blur-[150px]" />
          <div className="absolute bottom-0 right-1/4 w-[500px] h-[300px] bg-amber-500/8 rounded-full blur-[120px]" />
          <div className="absolute inset-0 bg-[linear-gradient(rgba(168,85,247,0.03)_1px,transparent_1px),linear-gradient(90deg,rgba(168,85,247,0.03)_1px,transparent_1px)] bg-[size:60px_60px]" />
        </div>

        <div className="relative max-w-5xl mx-auto px-4 sm:px-6 pt-12 pb-8">
          <div className="text-center mb-10">
            <div className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-purple-500/10 border border-purple-500/20 mb-6">
              <Heart className="w-4 h-4 text-purple-400" />
              <span className="text-sm text-purple-400 font-medium">Give with a Cheerful Heart</span>
            </div>
            <h1 className="text-4xl sm:text-5xl lg:text-6xl font-bold text-white mb-4">
              Tithes & <span className="bg-gradient-to-r from-purple-400 via-pink-400 to-amber-400 bg-clip-text text-transparent">Offerings</span>
            </h1>
            <p className="text-lg text-gray-400 max-w-2xl mx-auto leading-relaxed">
              Your generous giving supports the ministry, outreach programs, and the spreading of the Gospel. 
              Every seed sown in faith produces an abundant harvest.
            </p>
          </div>

          {/* Scripture Carousel */}
          <div className="max-w-3xl mx-auto mb-12">
            <div className="p-6 rounded-2xl bg-gradient-to-br from-amber-500/5 via-purple-500/5 to-pink-500/5 border border-amber-500/20">
              <div className="flex items-start gap-4">
                <div className="w-10 h-10 rounded-xl bg-amber-500/15 flex items-center justify-center flex-shrink-0 mt-1">
                  <BookOpen className="w-5 h-5 text-amber-400" />
                </div>
                <div className="flex-1">
                  <p className="text-gray-300 italic leading-relaxed text-sm sm:text-base">
                    {scriptures[activeScripture].text}
                  </p>
                  <p className="text-amber-400 font-semibold text-sm mt-3">
                    — {scriptures[activeScripture].ref}
                  </p>
                </div>
              </div>
              <div className="flex items-center justify-center gap-2 mt-4">
                {scriptures.map((_, i) => (
                  <button
                    key={i}
                    onClick={() => setActiveScripture(i)}
                    className={`w-2 h-2 rounded-full transition-all ${
                      activeScripture === i ? 'bg-amber-400 w-6' : 'bg-gray-700 hover:bg-gray-600'
                    }`}
                  />
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Payment Methods */}
      <div className="max-w-5xl mx-auto px-4 sm:px-6">
        <div className="text-center mb-8">
          <h2 className="text-2xl font-bold text-white mb-2">How to Give</h2>
          <p className="text-gray-400">Choose your preferred method to send your tithes and offerings</p>
        </div>

        <div className="space-y-4 mb-12">
          {paymentMethods.map((method) => {
            const isExpanded = expandedMethod === method.id;
            return (
              <div
                key={method.id}
                className={`rounded-2xl border overflow-hidden transition-all duration-300 ${
                  isExpanded
                    ? `${method.bgGlow} ${method.borderColor} shadow-lg`
                    : 'bg-gray-900/60 border-gray-800/50 hover:border-gray-700'
                }`}
              >
                {/* Header */}
                <button
                  onClick={() => setExpandedMethod(isExpanded ? null : method.id)}
                  className="w-full flex items-center gap-4 p-5 text-left"
                >
                  <div className={`w-14 h-14 rounded-xl bg-gradient-to-br ${method.gradient} flex items-center justify-center text-white shadow-lg flex-shrink-0`}>
                    {method.icon}
                  </div>
                  <div className="flex-1 min-w-0">
                    <h3 className="text-lg font-bold text-white">{method.name}</h3>
                    <p className="text-sm text-gray-400 truncate">
                      {method.details[method.details.length - 1].value}
                    </p>
                  </div>
                  {isExpanded ? (
                    <ChevronUp className={`w-5 h-5 ${method.textColor}`} />
                  ) : (
                    <ChevronDown className="w-5 h-5 text-gray-500" />
                  )}
                </button>

                {/* Expanded Content */}
                {isExpanded && (
                  <div className="px-5 pb-5 pt-0">
                    <div className="border-t border-gray-800/50 pt-5">
                      {/* Details */}
                      <div className="space-y-3 mb-5">
                        {method.details.map((detail, i) => (
                          <div
                            key={i}
                            className="flex items-center justify-between p-3 rounded-xl bg-gray-800/40 border border-gray-700/30"
                          >
                            <div>
                              <div className="text-xs text-gray-500 mb-0.5">{detail.label}</div>
                              <div className="text-sm font-semibold text-white">{detail.value}</div>
                            </div>
                            <button
                              onClick={() => copyToClipboard(detail.value, `${method.id}-${i}`)}
                              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                                copiedField === `${method.id}-${i}`
                                  ? 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/30'
                                  : 'bg-gray-700/50 text-gray-300 hover:bg-gray-700 border border-gray-600/50'
                              }`}
                            >
                              {copiedField === `${method.id}-${i}` ? (
                                <><Check className="w-3 h-3" /> Copied</>
                              ) : (
                                <><Copy className="w-3 h-3" /> Copy</>
                              )}
                            </button>
                          </div>
                        ))}
                      </div>

                      {/* Instructions */}
                      <div className="p-4 rounded-xl bg-gray-800/20 border border-gray-700/20 mb-4">
                        <p className="text-sm text-gray-400 leading-relaxed">{method.instructions}</p>
                      </div>

                      {/* PayPal Link */}
                      {method.link && (
                        <a
                          href={method.link}
                          target="_blank"
                          rel="noopener noreferrer"
                          className={`inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-gradient-to-r ${method.gradient} text-white font-semibold text-sm hover:shadow-lg transition-all`}
                        >
                          <ExternalLink className="w-4 h-4" />
                          Open PayPal
                        </a>
                      )}
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {/* Quick Copy Section */}
        <div className="grid sm:grid-cols-3 gap-4 mb-12">
          <div className="p-5 rounded-2xl bg-gray-900/60 border border-gray-800/50 text-center">
            <div className="w-12 h-12 rounded-xl bg-orange-500/10 flex items-center justify-center mx-auto mb-3">
              <Globe className="w-6 h-6 text-orange-400" />
            </div>
            <h4 className="text-sm font-bold text-white mb-1">Mukuru / MTN MoMo</h4>
            <p className="text-xs text-gray-400 mb-3">Vincent Miyende</p>
            <button
              onClick={() => copyToClipboard('+260 769 218 841', 'quick-phone')}
              className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-gray-800 text-gray-300 text-sm font-medium hover:bg-gray-700 transition-colors"
            >
              {copiedField === 'quick-phone' ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
              +260 769 218 841
            </button>
          </div>
          <div className="p-5 rounded-2xl bg-gray-900/60 border border-gray-800/50 text-center">
            <div className="w-12 h-12 rounded-xl bg-blue-500/10 flex items-center justify-center mx-auto mb-3">
              <CreditCard className="w-6 h-6 text-blue-400" />
            </div>
            <h4 className="text-sm font-bold text-white mb-1">PayPal</h4>
            <p className="text-xs text-gray-400 mb-3">Send via email</p>
            <button
              onClick={() => copyToClipboard('vincejvm1993@gmail.com', 'quick-paypal')}
              className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-gray-800 text-gray-300 text-sm font-medium hover:bg-gray-700 transition-colors"
            >
              {copiedField === 'quick-paypal' ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
              vincejvm1993@gmail.com
            </button>
          </div>
          <div className="p-5 rounded-2xl bg-gray-900/60 border border-gray-800/50 text-center">
            <div className="w-12 h-12 rounded-xl bg-purple-500/10 flex items-center justify-center mx-auto mb-3">
              <Heart className="w-6 h-6 text-purple-400" />
            </div>
            <h4 className="text-sm font-bold text-white mb-1">Need Help?</h4>
            <p className="text-xs text-gray-400 mb-3">Contact us for assistance</p>
            <a
              href="mailto:vincejvm1993@gmail.com"
              className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-gray-800 text-gray-300 text-sm font-medium hover:bg-gray-700 transition-colors"
            >
              <Mail className="w-3.5 h-3.5" />
              Email Us
            </a>
          </div>
        </div>

        {/* Giving Impact Section */}
        <div className="p-8 rounded-2xl bg-gradient-to-br from-purple-500/5 via-pink-500/5 to-amber-500/5 border border-purple-500/20 mb-8">
          <div className="text-center mb-8">
            <h3 className="text-2xl font-bold text-white mb-2">Your Giving Makes a Difference</h3>
            <p className="text-gray-400">Every offering supports the work of the ministry</p>
          </div>
          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {[
              { icon: <BookOpen className="w-6 h-6" />, title: 'Word of God', desc: 'Spreading the Gospel through live services and online ministry', color: 'text-amber-400', bg: 'bg-amber-500/10' },
              { icon: <Users className="w-6 h-6" />, title: 'Community Outreach', desc: 'Supporting families and communities in need through charitable programs', color: 'text-emerald-400', bg: 'bg-emerald-500/10' },
              { icon: <Gift className="w-6 h-6" />, title: 'Ministry Growth', desc: 'Expanding our reach to touch more lives with the message of hope', color: 'text-purple-400', bg: 'bg-purple-500/10' },
              { icon: <Globe className="w-6 h-6" />, title: 'Global Mission', desc: 'Taking the prophetic word to nations through live streaming technology', color: 'text-blue-400', bg: 'bg-blue-500/10' },
            ].map((item, i) => (
              <div key={i} className="p-5 rounded-xl bg-gray-800/20 border border-gray-700/20 text-center">
                <div className={`w-12 h-12 rounded-xl ${item.bg} flex items-center justify-center mx-auto mb-3 ${item.color}`}>
                  {item.icon}
                </div>
                <h4 className="text-sm font-bold text-white mb-1">{item.title}</h4>
                <p className="text-xs text-gray-400 leading-relaxed">{item.desc}</p>
              </div>
            ))}
          </div>
        </div>

        {/* Closing Scripture */}
        <div className="text-center py-8">
          <p className="text-gray-500 italic text-sm max-w-lg mx-auto">
            "And God is able to bless you abundantly, so that in all things at all times, having all that you need, you will abound in every good work."
          </p>
          <p className="text-purple-400 font-semibold text-sm mt-2">— 2 Corinthians 9:8</p>
        </div>
      </div>
    </div>
  );
};

export default TithesOfferings;
