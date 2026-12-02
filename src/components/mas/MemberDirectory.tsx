import React, { useState, useEffect, useCallback } from 'react';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/contexts/AuthContext';
import { useAppContext } from '@/contexts/AppContext';
import { toast } from '@/components/ui/use-toast';
import {
  Users, Search, Plus, X, Loader2, Mail, Phone, Filter,
  Edit3, Trash2, UserPlus, Shield, ChevronDown, MapPin,
  Music, Heart, BookOpen, HandMetal, Mic, Star
} from 'lucide-react';

interface Member {
  id: string;
  user_id: string | null;
  channel_id: string | null;
  name: string;
  email: string;
  phone: string;
  ministry_group: string;
  profile_photo: string | null;
  role: string;
  bio: string;
  joined_date: string;
  is_active: boolean;
  created_at: string;
}

const MINISTRY_GROUPS = [
  'General', 'Worship Team', 'Youth Ministry', 'Ushers', 'Prayer Team',
  'Media Team', 'Children Ministry', 'Women Ministry', 'Men Ministry',
  'Outreach', 'Choir', 'Deacons', 'Elders', 'Pastoral Team'
];

const MEMBER_ROLES = ['member', 'leader', 'pastor', 'elder', 'deacon', 'admin'];

const getMinistryIcon = (group: string) => {
  switch (group.toLowerCase()) {
    case 'worship team': case 'choir': return Music;
    case 'prayer team': return HandMetal;
    case 'youth ministry': case 'children ministry': return Star;
    case 'outreach': return Heart;
    case 'media team': return Mic;
    case 'pastoral team': case 'elders': case 'deacons': return Shield;
    default: return Users;
  }
};

const getRoleColor = (role: string) => {
  switch (role) {
    case 'pastor': return 'bg-purple-500/15 text-purple-400 border-purple-500/25';
    case 'elder': return 'bg-amber-500/15 text-amber-400 border-amber-500/25';
    case 'deacon': return 'bg-cyan-500/15 text-cyan-400 border-cyan-500/25';
    case 'leader': return 'bg-emerald-500/15 text-emerald-400 border-emerald-500/25';
    case 'admin': return 'bg-red-500/15 text-red-400 border-red-500/25';
    default: return 'bg-gray-700/50 text-gray-400 border-gray-600/50';
  }
};

const MemberDirectory: React.FC = () => {
  const { isAuthenticated, user, profile } = useAuth();
  const { setShowAuthModal } = useAppContext();
  const [members, setMembers] = useState<Member[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedGroup, setSelectedGroup] = useState('All');
  const [showAddForm, setShowAddForm] = useState(false);
  const [editingMember, setEditingMember] = useState<Member | null>(null);
  const [showGroupFilter, setShowGroupFilter] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  // Form state
  const [formName, setFormName] = useState('');
  const [formEmail, setFormEmail] = useState('');
  const [formPhone, setFormPhone] = useState('');
  const [formGroup, setFormGroup] = useState('General');
  const [formRole, setFormRole] = useState('member');
  const [formBio, setFormBio] = useState('');

  const isAdmin = profile?.role === 'admin' || profile?.role === 'broadcaster';

  const fetchMembers = useCallback(async () => {
    setLoading(true);
    try {
      const { data, error } = await supabase
        .from('members')
        .select('*')
        .eq('is_active', true)
        .order('name', { ascending: true });

      if (error) throw error;
      setMembers(data || []);
    } catch (err: any) {
      console.error('Error fetching members:', err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { fetchMembers(); }, [fetchMembers]);

  const resetForm = () => {
    setFormName(''); setFormEmail(''); setFormPhone('');
    setFormGroup('General'); setFormRole('member'); setFormBio('');
    setEditingMember(null);
  };

  const openEditForm = (member: Member) => {
    setFormName(member.name);
    setFormEmail(member.email);
    setFormPhone(member.phone);
    setFormGroup(member.ministry_group);
    setFormRole(member.role);
    setFormBio(member.bio);
    setEditingMember(member);
    setShowAddForm(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAuthenticated) { setShowAuthModal(true); return; }
    if (!formName.trim()) {
      toast({ title: 'Name required', description: 'Please enter the member name.' });
      return;
    }

    setSubmitting(true);
    try {
      if (editingMember) {
        const { error } = await supabase.from('members').update({
          name: formName.trim(),
          email: formEmail.trim(),
          phone: formPhone.trim(),
          ministry_group: formGroup,
          role: formRole,
          bio: formBio.trim(),
        }).eq('id', editingMember.id);
        if (error) throw error;
        toast({ title: 'Member Updated', description: 'Member profile has been updated.' });
      } else {
        const { error } = await supabase.from('members').insert({
          user_id: user?.id,
          name: formName.trim(),
          email: formEmail.trim(),
          phone: formPhone.trim(),
          ministry_group: formGroup,
          role: formRole,
          bio: formBio.trim(),
        });
        if (error) throw error;
        toast({ title: 'Member Added', description: 'New member has been added to the directory.' });
      }

      setShowAddForm(false);
      resetForm();
      fetchMembers();
    } catch (err: any) {
      toast({ title: 'Error', description: err.message, variant: 'destructive' });
    } finally {
      setSubmitting(false);
    }
  };

  const deleteMember = async (id: string) => {
    if (!confirm('Are you sure you want to remove this member?')) return;
    try {
      const { error } = await supabase.from('members').update({ is_active: false }).eq('id', id);
      if (error) throw error;
      toast({ title: 'Member Removed', description: 'Member has been removed from the directory.' });
      fetchMembers();
    } catch (err: any) {
      toast({ title: 'Error', description: err.message, variant: 'destructive' });
    }
  };

  const sendMessage = (member: Member) => {
    if (member.email) {
      window.open(`mailto:${member.email}?subject=Vindi Stream - Message from ${profile?.name || 'a member'}`, '_blank');
    } else {
      toast({ title: 'No Email', description: 'This member has no email address on file.' });
    }
  };

  const filteredMembers = members.filter(m => {
    if (selectedGroup !== 'All' && m.ministry_group !== selectedGroup) return false;
    if (searchQuery) {
      const q = searchQuery.toLowerCase();
      return m.name.toLowerCase().includes(q) || m.email.toLowerCase().includes(q) || m.ministry_group.toLowerCase().includes(q) || m.role.toLowerCase().includes(q);
    }
    return true;
  });

  const groupCounts = MINISTRY_GROUPS.reduce((acc, g) => {
    acc[g] = members.filter(m => m.ministry_group === g).length;
    return acc;
  }, {} as Record<string, number>);

  return (
    <div className="min-h-screen bg-gray-950 pt-20 pb-12">
      {/* Hero */}
      <div className="relative overflow-hidden bg-gradient-to-br from-emerald-900/40 via-gray-950 to-teal-900/30 border-b border-emerald-500/10">
        <div className="relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 sm:py-16">
          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6">
            <div>
              <div className="flex items-center gap-3 mb-3">
                <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-emerald-500 to-teal-600 flex items-center justify-center shadow-lg shadow-emerald-500/25">
                  <Users className="w-6 h-6 text-white" />
                </div>
                <div>
                  <h1 className="text-3xl sm:text-4xl font-bold text-white">Member Directory</h1>
                  <p className="text-emerald-300/70 text-sm mt-1">Connect with your church family</p>
                </div>
              </div>
              <p className="text-gray-400 max-w-xl mt-2">
                Browse the congregation directory, find ministry groups, and connect with fellow members.
              </p>
            </div>
            {isAdmin && (
              <button
                onClick={() => {
                  if (!isAuthenticated) { setShowAuthModal(true); return; }
                  resetForm();
                  setShowAddForm(true);
                }}
                className="flex items-center gap-2 px-6 py-3 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-600 text-white font-semibold hover:shadow-lg hover:shadow-emerald-500/25 transition-all"
              >
                <UserPlus className="w-5 h-5" />
                Add Member
              </button>
            )}
          </div>

          {/* Stats */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 mt-8">
            <div className="bg-gray-900/60 backdrop-blur-sm border border-gray-800/50 rounded-xl p-4">
              <div className="text-xs text-gray-500 uppercase tracking-wider mb-1">Total Members</div>
              <div className="text-2xl font-bold text-white">{members.length}</div>
            </div>
            <div className="bg-gray-900/60 backdrop-blur-sm border border-gray-800/50 rounded-xl p-4">
              <div className="text-xs text-gray-500 uppercase tracking-wider mb-1">Ministry Groups</div>
              <div className="text-2xl font-bold text-white">{Object.values(groupCounts).filter(c => c > 0).length}</div>
            </div>
            <div className="bg-gray-900/60 backdrop-blur-sm border border-gray-800/50 rounded-xl p-4">
              <div className="text-xs text-gray-500 uppercase tracking-wider mb-1">Leaders</div>
              <div className="text-2xl font-bold text-white">{members.filter(m => ['leader', 'pastor', 'elder', 'deacon'].includes(m.role)).length}</div>
            </div>
            <div className="bg-gray-900/60 backdrop-blur-sm border border-gray-800/50 rounded-xl p-4">
              <div className="text-xs text-gray-500 uppercase tracking-wider mb-1">New This Month</div>
              <div className="text-2xl font-bold text-white">{members.filter(m => new Date(m.joined_date) > new Date(Date.now() - 30 * 24 * 60 * 60 * 1000)).length}</div>
            </div>
          </div>
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 mt-8">
        {/* Filters */}
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 mb-6">
          <div className="flex items-center gap-2 flex-wrap">
            <button
              onClick={() => setSelectedGroup('All')}
              className={`px-4 py-2 rounded-lg text-sm font-medium transition-all ${
                selectedGroup === 'All'
                  ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                  : 'bg-gray-900/60 text-gray-400 border border-gray-800/50 hover:text-white'
              }`}
            >
              All ({members.length})
            </button>
            {MINISTRY_GROUPS.filter(g => groupCounts[g] > 0).slice(0, 6).map(g => (
              <button
                key={g}
                onClick={() => setSelectedGroup(g)}
                className={`px-4 py-2 rounded-lg text-sm font-medium transition-all ${
                  selectedGroup === g
                    ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                    : 'bg-gray-900/60 text-gray-400 border border-gray-800/50 hover:text-white'
                }`}
              >
                {g} ({groupCounts[g]})
              </button>
            ))}
            {MINISTRY_GROUPS.filter(g => groupCounts[g] > 0).length > 6 && (
              <div className="relative">
                <button
                  onClick={() => setShowGroupFilter(!showGroupFilter)}
                  className="flex items-center gap-1.5 px-4 py-2 rounded-lg bg-gray-900/60 text-gray-400 border border-gray-800/50 hover:text-white text-sm"
                >
                  More <ChevronDown className="w-3.5 h-3.5" />
                </button>
                {showGroupFilter && (
                  <div className="absolute top-full mt-2 left-0 w-48 bg-gray-900 border border-gray-800 rounded-xl shadow-2xl z-20 py-1">
                    {MINISTRY_GROUPS.filter(g => groupCounts[g] > 0).slice(6).map(g => (
                      <button
                        key={g}
                        onClick={() => { setSelectedGroup(g); setShowGroupFilter(false); }}
                        className="w-full text-left px-4 py-2 text-sm text-gray-400 hover:text-white hover:bg-white/5"
                      >
                        {g} ({groupCounts[g]})
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
          <div className="relative w-full sm:w-72">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-500" />
            <input
              type="text"
              placeholder="Search members..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-10 pr-4 py-2.5 bg-gray-900/60 border border-gray-800/50 rounded-lg text-sm text-white placeholder-gray-500 focus:outline-none focus:border-emerald-500/50"
            />
          </div>
        </div>

        {/* Add/Edit Form Modal */}
        {showAddForm && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4">
            <div className="bg-gray-900 border border-gray-800 rounded-2xl w-full max-w-lg shadow-2xl max-h-[90vh] overflow-y-auto">
              <div className="flex items-center justify-between p-6 border-b border-gray-800/50">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-emerald-500 to-teal-600 flex items-center justify-center">
                    <UserPlus className="w-5 h-5 text-white" />
                  </div>
                  <h3 className="text-lg font-semibold text-white">{editingMember ? 'Edit Member' : 'Add New Member'}</h3>
                </div>
                <button onClick={() => { setShowAddForm(false); resetForm(); }} className="p-2 rounded-lg text-gray-400 hover:text-white hover:bg-white/5">
                  <X className="w-5 h-5" />
                </button>
              </div>
              <form onSubmit={handleSubmit} className="p-6 space-y-4">
                <div>
                  <label className="block text-sm font-medium text-gray-300 mb-1.5">Full Name *</label>
                  <input type="text" value={formName} onChange={(e) => setFormName(e.target.value)} placeholder="Enter full name" className="w-full px-4 py-2.5 bg-gray-800/60 border border-gray-700/50 rounded-lg text-white placeholder-gray-500 focus:outline-none focus:border-emerald-500/50" required />
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-medium text-gray-300 mb-1.5">Email</label>
                    <input type="email" value={formEmail} onChange={(e) => setFormEmail(e.target.value)} placeholder="email@example.com" className="w-full px-4 py-2.5 bg-gray-800/60 border border-gray-700/50 rounded-lg text-white placeholder-gray-500 focus:outline-none focus:border-emerald-500/50" />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-300 mb-1.5">Phone</label>
                    <input type="tel" value={formPhone} onChange={(e) => setFormPhone(e.target.value)} placeholder="+260..." className="w-full px-4 py-2.5 bg-gray-800/60 border border-gray-700/50 rounded-lg text-white placeholder-gray-500 focus:outline-none focus:border-emerald-500/50" />
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-medium text-gray-300 mb-1.5">Ministry Group</label>
                    <select value={formGroup} onChange={(e) => setFormGroup(e.target.value)} className="w-full px-4 py-2.5 bg-gray-800/60 border border-gray-700/50 rounded-lg text-white focus:outline-none focus:border-emerald-500/50">
                      {MINISTRY_GROUPS.map(g => <option key={g} value={g}>{g}</option>)}
                    </select>
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-300 mb-1.5">Role</label>
                    <select value={formRole} onChange={(e) => setFormRole(e.target.value)} className="w-full px-4 py-2.5 bg-gray-800/60 border border-gray-700/50 rounded-lg text-white focus:outline-none focus:border-emerald-500/50">
                      {MEMBER_ROLES.map(r => <option key={r} value={r}>{r.charAt(0).toUpperCase() + r.slice(1)}</option>)}
                    </select>
                  </div>
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-300 mb-1.5">Bio</label>
                  <textarea value={formBio} onChange={(e) => setFormBio(e.target.value)} placeholder="Short bio..." rows={3} className="w-full px-4 py-2.5 bg-gray-800/60 border border-gray-700/50 rounded-lg text-white placeholder-gray-500 focus:outline-none focus:border-emerald-500/50 resize-none" />
                </div>
                <div className="flex gap-3 pt-2">
                  <button type="button" onClick={() => { setShowAddForm(false); resetForm(); }} className="flex-1 px-4 py-2.5 rounded-lg bg-gray-800 text-gray-300 hover:text-white transition-colors">Cancel</button>
                  <button type="submit" disabled={submitting} className="flex-1 flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-gradient-to-r from-emerald-500 to-teal-600 text-white font-semibold hover:shadow-lg disabled:opacity-50">
                    {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : editingMember ? <Edit3 className="w-4 h-4" /> : <UserPlus className="w-4 h-4" />}
                    {submitting ? 'Saving...' : editingMember ? 'Update Member' : 'Add Member'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* Members Grid */}
        {loading ? (
          <div className="flex items-center justify-center py-20">
            <Loader2 className="w-8 h-8 text-emerald-400 animate-spin" />
          </div>
        ) : filteredMembers.length === 0 ? (
          <div className="text-center py-20">
            <Users className="w-16 h-16 text-gray-700 mx-auto mb-4" />
            <h3 className="text-xl font-semibold text-gray-400 mb-2">No Members Found</h3>
            <p className="text-gray-500">
              {searchQuery || selectedGroup !== 'All' ? 'No members match your search criteria.' : 'The member directory is empty.'}
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
            {filteredMembers.map((member) => {
              const MinistryIcon = getMinistryIcon(member.ministry_group);
              return (
                <div key={member.id} className="bg-gray-900/60 backdrop-blur-sm border border-gray-800/50 rounded-xl p-5 hover:border-emerald-500/30 transition-all group">
                  <div className="flex items-start justify-between mb-4">
                    <div className="flex items-center gap-3">
                      {member.profile_photo ? (
                        <img src={member.profile_photo} alt={member.name} className="w-12 h-12 rounded-xl object-cover border border-gray-700" />
                      ) : (
                        <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-emerald-500/20 to-teal-500/20 flex items-center justify-center border border-emerald-500/10">
                          <span className="text-lg font-bold text-emerald-400">{member.name.split(' ').map(w => w[0]).join('').slice(0, 2).toUpperCase()}</span>
                        </div>
                      )}
                      <div>
                        <h4 className="text-sm font-semibold text-white">{member.name}</h4>
                        <span className={`inline-block px-2 py-0.5 rounded text-[10px] font-semibold uppercase border ${getRoleColor(member.role)}`}>
                          {member.role}
                        </span>
                      </div>
                    </div>
                    {isAdmin && (
                      <div className="flex gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                        <button onClick={() => openEditForm(member)} className="p-1.5 rounded-lg bg-gray-800/60 text-gray-400 hover:text-white" title="Edit">
                          <Edit3 className="w-3 h-3" />
                        </button>
                        <button onClick={() => deleteMember(member.id)} className="p-1.5 rounded-lg bg-red-500/10 text-red-400 hover:text-red-300" title="Remove">
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </div>
                    )}
                  </div>

                  <div className="flex items-center gap-2 mb-3">
                    <MinistryIcon className="w-3.5 h-3.5 text-gray-500" />
                    <span className="text-xs text-gray-400">{member.ministry_group}</span>
                  </div>

                  {member.bio && (
                    <p className="text-xs text-gray-500 mb-3 line-clamp-2">{member.bio}</p>
                  )}

                  <div className="space-y-1.5 mb-4">
                    {member.email && (
                      <div className="flex items-center gap-2 text-xs text-gray-500">
                        <Mail className="w-3 h-3" />
                        <span className="truncate">{member.email}</span>
                      </div>
                    )}
                    {member.phone && (
                      <div className="flex items-center gap-2 text-xs text-gray-500">
                        <Phone className="w-3 h-3" />
                        <span>{member.phone}</span>
                      </div>
                    )}
                  </div>

                  {isAuthenticated && (
                    <div className="pt-3 border-t border-gray-800/50">
                      <button
                        onClick={() => sendMessage(member)}
                        className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-lg bg-emerald-500/10 text-emerald-400 text-xs font-medium hover:bg-emerald-500/20 transition-colors"
                      >
                        <Mail className="w-3.5 h-3.5" />
                        Send Message
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};

export default MemberDirectory;
