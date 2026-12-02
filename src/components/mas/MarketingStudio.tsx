import React, { useEffect, useRef, useState } from 'react';
import { ArrowDownToLine, ArrowLeft, ArrowRight, Bot, Check, Clapperboard, Copy, ImagePlus, Loader2, PenLine, Play, Plus, Share2, ShoppingBag, Sparkles, Trash2, WandSparkles } from 'lucide-react';
import { Button } from '@/components/ui/button';
import SubscriptionModal from '@/components/moc/SubscriptionModal';
import { useAuth } from '@/contexts/AuthContext';
import { useAppContext } from '@/contexts/AppContext';
import { deleteStudioProject, generateStudioAsset, getStudioAssetUrl, getStudioBusiness, getStudioProducts, getStudioProjects, saveStudioProject, StudioBusiness, StudioProduct, StudioProject, uploadStudioAsset } from '@/services/marketingStudio';
import { getMusicTrackAudio, getMusicTracks, type MusicTrack } from '@/services/musicMaker';
import { buildTemplateMarketingCopy } from '@/lib/marketingStudio';

type StudioView = 'home' | 'editor' | 'copy' | 'video' | 'designs';
type AdFormat = 'square' | 'portrait' | 'story' | 'landscape';
type VideoClipTrim = { start: number; end: number };
type StudioConfig = {
  businessName: string; productName: string; description: string; price: string; contact: string;
  headline: string; caption: string; platform: string; style: string; format: AdFormat;
  primary: string; accent: string; productImageUrl: string; logoUrl: string;
  productImagePath?: string; logoPath?: string; musicPath?: string; musicUrl?: string; sourceVideoPath?: string; sourceVideoUrl?: string; videoImagePaths?: string[]; videoImageUrls?: string[]; videoClipPaths?: string[]; videoClipUrls?: string[]; videoClipTrims?: VideoClipTrim[]; generatedImagePath?: string; generatedImageUrl?: string;
    videoOrientation: 'portrait' | 'landscape' | 'square'; videoImageCaptions?: string[]; musicVolume: number; voiceoverVolume: number;
  duration: number; videoStatus?: string; renderId?: string; videoPath?: string; videoUrl?: string; videoPreviewUrl?: string; whatsapp?: string; slogan?: string; fontStyle: string; logoPlacement: string; transition: string; music: string; voiceover: string; voiceoverVoice: string; voiceoverGender: 'female' | 'male'; voiceoverLanguage: string; voiceoverStyle: string; subtitlesEnabled: boolean; autoBalanceMusic: boolean; marketplaceProductId?: string;
};

const defaults: StudioConfig = {
  businessName: '', productName: '', description: '', price: '', contact: '', headline: '', caption: '', whatsapp: '', slogan: '',
  platform: 'Instagram', style: 'Market day', format: 'square', primary: '#176b53', accent: '#f0bd4f',
  productImageUrl: '', logoUrl: '', duration: 15, fontStyle: 'Editorial', logoPlacement: 'Top left', transition: 'Fade', music: 'No music', voiceover: '', voiceoverVoice: 'coral',
  videoOrientation: 'portrait', videoImageCaptions: [], musicVolume: 0.18, voiceoverVolume: 1,
  voiceoverGender: 'female', voiceoverLanguage: 'en', voiceoverStyle: 'warm', subtitlesEnabled: true, autoBalanceMusic: true,
};
const voiceOptions = {
  female: [{ id: 'coral', label: 'Coral - warm' }, { id: 'nova', label: 'Nova - bright' }, { id: 'shimmer', label: 'Shimmer - soft' }, { id: 'sage', label: 'Sage - calm' }],
  male: [{ id: 'echo', label: 'Echo - clear' }, { id: 'onyx', label: 'Onyx - deep' }, { id: 'fable', label: 'Fable - storytelling' }],
};
const voiceGenderFor = (voice: string): 'female' | 'male' => voiceOptions.male.some((option) => option.id === voice) ? 'male' : 'female';
const voiceLanguages = [
  { id: 'en', label: 'English' },
  { id: 'ny', label: 'Nyanja / Chichewa (beta)' },
  { id: 'bem', label: 'Bemba (beta)' },
  { id: 'toi', label: 'Tonga (beta)' },
  { id: 'loz', label: 'Lozi (beta)' },
];
const formats: Array<{ id: AdFormat; label: string; dimensions: string; ratio: string }> = [
  { id: 'square', label: 'Square post', dimensions: '1080 x 1080', ratio: '1 / 1' },
  { id: 'portrait', label: 'Portrait post', dimensions: '1080 x 1350', ratio: '4 / 5' },
  { id: 'story', label: 'Story / video', dimensions: '1080 x 1920', ratio: '9 / 16' },
  { id: 'landscape', label: 'Landscape banner', dimensions: '1200 x 628', ratio: '1.91 / 1' },
];
const templates = [
  { name: 'Market day', note: 'Bold offer, warm colour and clear price', color: '#176b53', accent: '#f0bd4f' },
  { name: 'Fresh find', note: 'Clean product focus for new arrivals', color: '#1d5260', accent: '#ef8864' },
  { name: 'Made nearby', note: 'Personal, community-first storytelling', color: '#743e32', accent: '#e9b35c' },
];
const inputClass = 'mt-1 w-full rounded-md border border-white/15 bg-[#101a17] px-3 py-2.5 text-sm text-white outline-none transition focus:border-emerald-300 placeholder:text-slate-500';

function firstImage(images: StudioProduct['images']): string {
  const image = Array.isArray(images) ? images[0] : images;
  if (typeof image === 'string') return image;
  if (image && typeof image === 'object') return String(image.url || image.src || '');
  return '';
}

function getVideoDuration(url: string): Promise<number> {
  return new Promise((resolve, reject) => {
    const video = document.createElement('video');
    const timeout = window.setTimeout(() => {
      video.removeAttribute('src');
      video.load();
      reject(new Error('Could not read the clip duration. Try reselecting the video.'));
    }, 15000);
    video.preload = 'metadata';
    video.onloadedmetadata = () => {
      window.clearTimeout(timeout);
      const duration = video.duration;
      video.removeAttribute('src');
      video.load();
      if (!Number.isFinite(duration) || duration <= 0) {
        reject(new Error('Could not read the clip duration. Try reselecting the video.'));
        return;
      }
      resolve(duration);
    };
    video.onerror = () => {
      window.clearTimeout(timeout);
      video.removeAttribute('src');
      video.load();
      reject(new Error('Could not read the clip duration. Try reselecting the video.'));
    };
    video.src = url;
  });
}

const MarketingStudio: React.FC = () => {
  const { user, profile } = useAuth();
  const { setCurrentView } = useAppContext();
  const [view, setView] = useState<StudioView>('home');
  const [projects, setProjects] = useState<StudioProject[]>([]);
  const [products, setProducts] = useState<StudioProduct[]>([]);
  const [business, setBusiness] = useState<StudioBusiness | null>(null);
  const [project, setProject] = useState<StudioProject | null>(null);
  const [config, setConfig] = useState<StudioConfig>(defaults);
  const [productFile, setProductFile] = useState<File | null>(null);
  const [videoImageFiles, setVideoImageFiles] = useState<File[]>([]);
  const [videoClipFiles, setVideoClipFiles] = useState<File[]>([]);
  const [logoFile, setLogoFile] = useState<File | null>(null);
  const [musicFile, setMusicFile] = useState<File | null>(null);
  const [musicLibraryTracks, setMusicLibraryTracks] = useState<MusicTrack[]>([]);
  const [musicLibraryLoading, setMusicLibraryLoading] = useState(false);
  const [selectedMusicTrackId, setSelectedMusicTrackId] = useState('');
  const [sourceVideoFile, setSourceVideoFile] = useState<File | null>(null);
  const [loading, setLoading] = useState(true);
  const [working, setWorking] = useState(false);
  const [message, setMessage] = useState('');
  const [copySource, setCopySource] = useState<'template' | 'ai' | null>(null);
  const [limits, setLimits] = useState<{ plan?: string; copy_unlimited?: boolean; image_unlimited?: boolean; video_unlimited?: boolean; copy_credits?: number; image_credits?: number; video_credits?: number; configured?: boolean }>({});
  const [showSubscriptionModal, setShowSubscriptionModal] = useState(false);
  const [copyBrief, setCopyBrief] = useState('');
  const [activeTab, setActiveTab] = useState<'design' | 'copy' | 'video'>('design');
  const productPhotoInput = useRef<HTMLInputElement>(null);
  const logoInput = useRef<HTMLInputElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const canUseMusicLibrary = profile?.role === 'admin' || profile?.is_admin === true;

  useEffect(() => {
    let active = true;
    const load = async () => {
      setLoading(true);
      try {
        const [saved, catalog, businessProfile] = await Promise.all([getStudioProjects(), user?.id ? getStudioProducts(user.id) : Promise.resolve([]), user?.id ? getStudioBusiness(user.id) : Promise.resolve(null)]);
        const withUrls = await Promise.all(saved.map(async (item) => {
          const nextConfig = { ...item.config } as StudioConfig;
          if (nextConfig.productImagePath) nextConfig.productImageUrl = await getStudioAssetUrl(nextConfig.productImagePath).catch(() => '');
          if (nextConfig.logoPath) nextConfig.logoUrl = await getStudioAssetUrl(nextConfig.logoPath).catch(() => '');
          if (nextConfig.musicPath) nextConfig.musicUrl = await getStudioAssetUrl(nextConfig.musicPath).catch(() => '');
          if (nextConfig.sourceVideoPath) nextConfig.sourceVideoUrl = await getStudioAssetUrl(nextConfig.sourceVideoPath).catch(() => '');
          if (Array.isArray(nextConfig.videoClipPaths)) nextConfig.videoClipUrls = await Promise.all(nextConfig.videoClipPaths.map((path) => getStudioAssetUrl(path).catch(() => '')));
          else if (nextConfig.sourceVideoPath && nextConfig.sourceVideoUrl) {
            nextConfig.videoClipPaths = [nextConfig.sourceVideoPath];
            nextConfig.videoClipUrls = [nextConfig.sourceVideoUrl];
            nextConfig.videoClipTrims = [{ start: 0, end: 0 }];
          }
          if (nextConfig.generatedImagePath) nextConfig.generatedImageUrl = await getStudioAssetUrl(nextConfig.generatedImagePath).catch(() => '');
          if (Array.isArray(nextConfig.videoImagePaths)) nextConfig.videoImageUrls = await Promise.all(nextConfig.videoImagePaths.map((path) => getStudioAssetUrl(path).catch(() => '')));
          if (typeof item.config.videoPath === 'string' && item.config.videoPath.trim()) {
            nextConfig.videoPreviewUrl = await getStudioAssetUrl(item.config.videoPath).catch(() => '');
            nextConfig.videoUrl = await getStudioAssetUrl(item.config.videoPath, true).catch(() => '');
          }
          return { ...item, config: nextConfig };
        }));
        if (active) { setProjects(withUrls); setProducts(catalog); setBusiness(businessProfile); }
      } catch (error) {
        if (active) setMessage(error instanceof Error ? error.message : 'Your Studio projects could not be loaded.');
      } finally { if (active) setLoading(false); }
    };
    void load();
    void generateStudioAsset({ action: 'status' }).then((result) => { if (active) setLimits(result); }).catch(() => {});
    return () => { active = false; };
  }, [user?.id]);

  useEffect(() => {
    if (!canUseMusicLibrary) return;
    let active = true;
    setMusicLibraryLoading(true);
    getMusicTracks()
      .then((result) => { if (active) setMusicLibraryTracks(result.data.filter((track) => track.status === 'completed')); })
      .catch((error: unknown) => { if (active) setMessage(error instanceof Error ? error.message : 'Could not load generated music.'); })
      .finally(() => { if (active) setMusicLibraryLoading(false); });
    return () => { active = false; };
  }, [canUseMusicLibrary]);

  const update = (field: keyof StudioConfig, value: string | number | boolean) => setConfig((current) => ({ ...current, [field]: value }));
  const handleGenerationError = (error: unknown, fallback: string) => {
    const detail = error instanceof Error ? error.message : fallback;
    setMessage(detail);
    if (detail.toLowerCase().includes('monthly usage limit reached')) setShowSubscriptionModal(true);
  };
  const startNew = (template = templates[0]) => {
    setProject(null);
    setConfig({ ...defaults, businessName: business?.name || profile?.name || '', contact: business?.phone || '', logoUrl: business?.logo_url || '', primary: template.color, accent: template.accent, style: template.name });
    setProductFile(null); setVideoImageFiles([]); setVideoClipFiles([]); setLogoFile(null); setMusicFile(null); setSelectedMusicTrackId(''); setSourceVideoFile(null); setCopySource(null); setMessage(''); setView('editor'); setActiveTab('design');
  };
  const openProject = (item: StudioProject) => {
    setProject(item);
    const nextConfig = { ...defaults, ...item.config } as StudioConfig;
    nextConfig.voiceoverGender = voiceGenderFor(nextConfig.voiceoverVoice);
    setConfig(nextConfig);
    setProductFile(null); setVideoImageFiles([]); setVideoClipFiles([]); setLogoFile(null); setMusicFile(null); setSelectedMusicTrackId(''); setSourceVideoFile(null); setView('editor'); setActiveTab(item.project_type === 'video' ? 'video' : 'design');
  };
  const selectVideoImages = (files: FileList | null) => {
    const selected = Array.from(files || []);
    if (view === 'video') {
      const valid = selected.filter((file) => ['image/jpeg', 'image/png', 'image/webp'].includes(file.type) && file.size <= 10 * 1024 * 1024);
      if (valid.length !== selected.length) setMessage('Choose JPG, PNG, or WebP photos up to 10 MB each.');
      if (valid.length > 5) setMessage('Choose up to five photos.');
      if (valid.length === selected.length && valid.length <= 5) setMessage('');
      if (selected.length && !valid.length) return;
      setVideoImageFiles(valid.slice(0, 5));
      setVideoClipFiles([]);
      setSourceVideoFile(null);
      setConfig((current) => ({
        ...current,
        sourceVideoPath: '',
        sourceVideoUrl: '',
        videoImagePaths: [],
        videoImageUrls: [],
        videoImageCaptions: [],
        videoClipPaths: [],
        videoClipUrls: [],
        videoClipTrims: [],
        videoPath: '',
        videoStatus: '',
        videoUrl: '',
        videoPreviewUrl: '',
        renderId: '',
      }));
      return;
    }
    const maxCount = Math.max(0, 5 - (config.videoImagePaths?.length || 0));
    const valid = selected.filter((file) => ['image/jpeg', 'image/png', 'image/webp'].includes(file.type) && file.size <= 10 * 1024 * 1024);
    if (valid.length !== selected.length) setMessage('Choose JPG, PNG, or WebP photos up to 10 MB each.');
    if (valid.length > maxCount) setMessage(`Choose up to ${maxCount} more video photos.`);
    const accepted = valid.slice(0, maxCount);
    setVideoImageFiles(accepted);
    setConfig((current) => {
      const sceneCount = Number(!!current.productImageUrl) + (current.videoImagePaths?.length || 0) + accepted.length;
      const captions = [...(current.videoImageCaptions || [])];
      while (captions.length < sceneCount) captions.push('');
      return { ...current, videoImageCaptions: captions.slice(0, sceneCount) };
    });
  };
  const moveVideoClip = (index: number, offset: -1 | 1) => {
    const target = index + offset;
    if (target < 0 || target >= (config.videoClipUrls?.length || 0)) return;
    const move = <T,>(items: T[] | undefined) => {
      const reordered = [...(items || [])];
      [reordered[index], reordered[target]] = [reordered[target], reordered[index]];
      return reordered;
    };
    setVideoClipFiles((current) => move(current));
    setConfig((current) => ({
      ...current,
      videoClipPaths: move(current.videoClipPaths),
      videoClipUrls: move(current.videoClipUrls),
      videoClipTrims: move(current.videoClipTrims),
      videoPath: '',
      videoUrl: '',
      videoPreviewUrl: '',
      videoStatus: '',
      renderId: '',
    }));
  };
  const selectMusicLibraryTrack = async (trackId: string) => {
    setSelectedMusicTrackId(trackId);
    if (!trackId) return;
    const track = musicLibraryTracks.find((item) => item.id === trackId);
    if (!track) return;
    setWorking(true);
    setMessage('');
    try {
      const audio = await getMusicTrackAudio(track.id);
      const file = new File([audio], `${track.title}.mp3`, { type: 'audio/mpeg' });
      setMusicFile(file);
      update('musicUrl', URL.createObjectURL(file));
      update('music', track.title);
      setMessage(`"${track.title}" is ready to use as background music.`);
    } catch (error) {
      setSelectedMusicTrackId('');
      setMessage(error instanceof Error ? error.message : 'Could not load this generated track.');
    } finally {
      setWorking(false);
    }
  };
  const save = async (type: 'ad' | 'copy' | 'video' = 'ad') => {
    setWorking(true); setMessage('');
    try {
      const title = config.productName ? `${config.productName} ${type === 'video' ? 'video' : 'promotion'}` : 'Untitled promotion';
      let saved = await saveStudioProject({ id: project?.id, title, project_type: type, status: 'draft', config: { ...config, productImageUrl: productFile ? '' : config.productImageUrl, logoUrl: logoFile ? '' : config.logoUrl, musicUrl: musicFile ? '' : config.musicUrl, sourceVideoUrl: sourceVideoFile ? '' : config.sourceVideoUrl, videoClipUrls: videoClipFiles.length ? [] : config.videoClipUrls } });
      const nextConfig = { ...config };
      if (productFile) {
        const asset = await uploadStudioAsset(saved.id, productFile, 'product_image');
        nextConfig.productImagePath = asset.path; nextConfig.productImageUrl = asset.signedUrl; setProductFile(null);
      }
      if (videoImageFiles.length) {
        const assets = await Promise.all(videoImageFiles.map((file) => uploadStudioAsset(saved.id, file, 'product_image')));
        nextConfig.videoImagePaths = [...(config.videoImagePaths || []), ...assets.map((asset) => asset.path)];
        nextConfig.videoImageUrls = [...(config.videoImageUrls || []), ...assets.map((asset) => asset.signedUrl)];
        setVideoImageFiles([]);
      }
      if (videoClipFiles.length) {
        const assets = await Promise.all(videoClipFiles.map((file) => uploadStudioAsset(saved.id, file, 'video')));
        nextConfig.videoClipPaths = assets.map((asset) => asset.path);
        nextConfig.videoClipUrls = assets.map((asset) => asset.signedUrl);
        setVideoClipFiles([]);
      }
      if (logoFile) {
        const asset = await uploadStudioAsset(saved.id, logoFile, 'business_logo');
        nextConfig.logoPath = asset.path; nextConfig.logoUrl = asset.signedUrl; setLogoFile(null);
      }
      if (musicFile) {
        const asset = await uploadStudioAsset(saved.id, musicFile, 'music_track');
        nextConfig.musicPath = asset.path; nextConfig.musicUrl = asset.signedUrl; setMusicFile(null);
      }
      if (sourceVideoFile) {
        const asset = await uploadStudioAsset(saved.id, sourceVideoFile, 'video');
        nextConfig.sourceVideoPath = asset.path; nextConfig.sourceVideoUrl = asset.signedUrl; setSourceVideoFile(null);
      }
      if (productFile || videoImageFiles.length || videoClipFiles.length || logoFile || musicFile || sourceVideoFile) saved = await saveStudioProject({ id: saved.id, title, project_type: type, status: 'draft', config: nextConfig });
      setProject(saved); setConfig(nextConfig);
      setProjects((current) => [saved, ...current.filter((item) => item.id !== saved.id)]);
      setMessage('Design saved to My Designs.');
      return saved;
    } catch (error) { setMessage(error instanceof Error ? error.message : 'Could not save this design.'); return null; }
    finally { setWorking(false); }
  };
  const chooseProduct = (id: string) => {
    const product = products.find((item) => item.id === id);
    if (!product) return;
    let price = product.price == null ? '' : String(product.price);
    if (product.price != null && business?.currency) {
      try { price = new Intl.NumberFormat(undefined, { style: 'currency', currency: business.currency }).format(product.price); }
      catch { price = `${business.currency} ${product.price.toFixed(2)}`; }
    }
    update('productName', product.name); update('description', product.description || '');
    update('price', price); update('productImageUrl', firstImage(product.images));
    setConfig((current) => ({ ...current, marketplaceProductId: product.id }));
    setProductFile(null);
  };
  const generateCopy = async () => {
    if (!config.productName.trim() && !copyBrief.trim()) { setMessage('Add a product or a short brief before creating copy.'); return; }
    const saved = await save(activeTab === 'video' ? 'video' : 'copy');
    if (!saved) return;
    setWorking(true); setMessage('');
    try {
      const result = await generateStudioAsset({ action: 'copy', project_id: saved.id, business_name: config.businessName, product_name: config.productName, description: config.description, price: config.price, contact: config.contact, platform: config.platform, brief: copyBrief });
      if (typeof result.remaining === 'number') setLimits((current) => ({ ...current, copy_credits: result.remaining }));
      if (result.available) {
        const nextConfig = { ...config, headline: result.copy?.headline || config.headline, description: result.copy?.product_description || config.description, caption: result.copy?.caption || '', whatsapp: result.copy?.whatsapp || '', slogan: result.copy?.slogan || '' };
        const updated = await saveStudioProject({ id: saved.id, title: saved.title, project_type: saved.project_type, status: 'completed', config: nextConfig });
        setProject(updated); setProjects((current) => [updated, ...current.filter((item) => item.id !== updated.id)]); setConfig(nextConfig);
        setCopySource('ai'); setMessage('AI copy is ready. Review and edit it before sharing.');
      } else {
        const fallback = buildTemplateMarketingCopy(config);
        const nextConfig = { ...config, headline: fallback.headline, caption: fallback.caption, whatsapp: fallback.whatsapp, slogan: fallback.slogan };
        const updated = await saveStudioProject({ id: saved.id, title: saved.title, project_type: saved.project_type, status: 'completed', config: nextConfig });
        setProject(updated); setProjects((current) => [updated, ...current.filter((item) => item.id !== updated.id)]); setConfig(nextConfig);
        setCopySource('template'); setMessage('AI copy is not configured yet. A clearly labelled template suggestion is ready to edit.');
      }
    } catch (error) { handleGenerationError(error, 'Copy generation failed. Try again.'); }
    finally { setWorking(false); }
  };
  const generateImage = async () => {
    const saved = await save('ad');
    if (!saved) return;
    setWorking(true); setMessage('');
    try {
      const result = await generateStudioAsset({ action: 'image', project_id: saved.id, prompt: `${config.style} promotional background for ${config.productName || config.businessName}. ${config.description}. Do not include text or lettering.` });
      if (typeof result.remaining === 'number') setLimits((current) => ({ ...current, image_credits: result.remaining }));
      if (!result.available) { setMessage('AI image generation is not configured. Your product photo and editable templates are ready to use.'); return; }
      const nextConfig = { ...config, generatedImagePath: result.path, generatedImageUrl: result.signed_url };
      const updated = await saveStudioProject({ id: saved.id, title: saved.title, project_type: 'ad', status: 'completed', config: nextConfig });
      setConfig(nextConfig); setProject(updated); setProjects((current) => [updated, ...current.filter((item) => item.id !== updated.id)]);
      setMessage('Generated visual saved to this design.');
    } catch (error) { handleGenerationError(error, 'Image generation failed.'); }
    finally { setWorking(false); }
  };
  const startVideo = async () => {
    const clipUrls = config.videoClipUrls || [];
    const clipTrims = config.videoClipTrims || [];
    const hasClips = !!(videoClipFiles.length || clipUrls.length || sourceVideoFile || config.sourceVideoPath);
    const hasImages = !!(videoImageFiles.length || config.videoImagePaths?.length || config.videoImageUrls?.length);
    if (hasClips === hasImages) {
      setMessage('Choose video clips or photos, not both.');
      return;
    }
    if (!(musicFile || config.musicPath || config.musicUrl)) {
      setMessage('Upload background music before exporting.');
      return;
    }
    if (hasClips && !videoClipFiles.length && clipUrls.length === 0 && !sourceVideoFile && !config.sourceVideoUrl) {
      setMessage('Add at least one MP4 clip before exporting.');
      return;
    }
    if (hasClips && clipUrls.some((url) => !url)) {
      setMessage('One or more saved clips could not be loaded. Replace those clips and try again.');
      return;
    }
    let selectedTrims = clipUrls.map((_url, index) => clipTrims[index] || { start: 0, end: 0 });
    if (hasClips && selectedTrims.some((trim) => trim.end <= 0)) {
      setWorking(true);
      setMessage('Reading clip durations…');
      try {
        const durations = await Promise.all(clipUrls.map((url, index) =>
          selectedTrims[index].end > 0 ? Promise.resolve(selectedTrims[index].end) : getVideoDuration(url),
        ));
        selectedTrims = selectedTrims.map((trim, index) => ({ ...trim, end: trim.end > 0 ? trim.end : durations[index] }));
      } catch (error) {
        setWorking(false);
        setMessage(error instanceof Error ? error.message : 'Could not read the clip duration.');
        return;
      }
      setWorking(false);
      setMessage('');
    }
    if (hasClips && selectedTrims.some((trim) => !Number.isFinite(trim.start) || !Number.isFinite(trim.end) || trim.start < 0 || trim.end <= trim.start)) {
      setMessage('Each clip needs a valid start and end trim point.');
      return;
    }
    const clipsDuration = selectedTrims.reduce((total, trim) => total + trim.end - trim.start, 0);
    if (hasClips && (clipsDuration < 1 || clipsDuration > 60)) {
      setMessage('Joined clips must be between 1 and 60 seconds after trimming.');
      return;
    }
    const saved = await save('video');
    if (!saved) return;
    let savedConfig = { ...defaults, ...saved.config } as StudioConfig;
    if (hasClips) {
      savedConfig = { ...savedConfig, videoClipTrims: selectedTrims };
      const updated = await saveStudioProject({ id: saved.id, title: saved.title, project_type: 'video', status: 'draft', config: savedConfig });
      savedConfig = { ...savedConfig, ...updated.config } as StudioConfig;
      setConfig(savedConfig);
    }
    setWorking(true); setMessage('');
    try {
      const videoClips = (savedConfig.videoClipUrls || []).map((url, index) => {
        const trim = savedConfig.videoClipTrims?.[index] || { start: 0, end: 0 };
        return { url, trim_start: trim.start, trim_end: trim.end };
      });
      const clipDuration = videoClips.reduce((total, clip) => total + clip.trim_end - clip.trim_start, 0);
      const result = await generateStudioAsset({ action: 'video', project_id: saved.id, simple_export: true, duration: videoClips.length ? clipDuration : savedConfig.duration, video_orientation: savedConfig.videoOrientation, music_volume: 1, image_url: '', video_image_urls: savedConfig.videoImageUrls || [], video_clips: videoClips, source_video_url: videoClips.length ? '' : savedConfig.sourceVideoUrl, music_url: savedConfig.musicUrl, voiceover: '' });
      if (typeof result.remaining === 'number') setLimits((current) => ({ ...current, video_credits: result.remaining }));
      if (!result.available) { setMessage('The VindiStream FFmpeg renderer is not configured yet. Your video brief is saved; deploy the renderer and set MARKETING_RENDERER_URL.'); return; }
      const nextConfig = { ...savedConfig, renderId: result.render_id, usageId: result.usage_id, videoPath: result.path, videoStatus: result.status, videoUrl: result.url || '', videoPreviewUrl: '' };
      const updated = await saveStudioProject({ id: saved.id, title: saved.title, project_type: 'video', status: 'generating', config: nextConfig });
      setConfig(nextConfig); setProject(updated); setProjects((current) => [updated, ...current.filter((item) => item.id !== updated.id)]);
      setMessage('Exporting your video…');
      const deadline = Date.now() + 15 * 60 * 1000;
      let status = result.status || 'queued';
      let videoUrl = result.url || '';
      while (status !== 'completed' && status !== 'succeeded' && status !== 'failed' && Date.now() < deadline) {
        await new Promise((resolve) => window.setTimeout(resolve, 4000));
        const statusResult = await generateStudioAsset({ action: 'video_status', project_id: saved.id, render_id: result.render_id });
        status = statusResult.status || 'unknown';
        videoUrl = statusResult.url || videoUrl;
        if (status === 'failed') {
          const failedConfig = { ...nextConfig, videoStatus: 'failed', videoError: statusResult.error || '' };
          const failedProject = await saveStudioProject({ id: saved.id, title: saved.title, project_type: 'video', status: 'failed', config: failedConfig });
          setConfig(failedConfig); setProject(failedProject);
          setProjects((current) => [failedProject, ...current.filter((item) => item.id !== failedProject.id)]);
          setMessage(statusResult.error || 'Video rendering failed. Please try again.');
          return;
        }
        setConfig((current) => ({ ...current, videoStatus: status }));
        setMessage(status === 'queued' ? 'Your export is queued…' : 'Rendering your video…');
      }
      if (status === 'completed' || status === 'succeeded') {
        if (!videoUrl) throw new Error('The export finished, but its download link is not available yet. Check My Designs for the video.');
        const videoPreviewUrl = nextConfig.videoPath ? await getStudioAssetUrl(nextConfig.videoPath) : videoUrl;
        const completedConfig = { ...nextConfig, videoStatus: 'completed', videoUrl, videoPreviewUrl };
        const completedProject = await saveStudioProject({ id: saved.id, title: saved.title, project_type: 'video', status: 'completed', config: completedConfig });
        setConfig(completedConfig); setProject(completedProject);
        setProjects((current) => [completedProject, ...current.filter((item) => item.id !== completedProject.id)]);
        setMessage('Your video is ready to preview and download.');
      } else if (Date.now() >= deadline) {
        setMessage('This export is taking longer than expected. It is saved in My Designs; check its status there.');
      }
    } catch (error) { handleGenerationError(error, 'Video rendering failed.'); }
    finally { setWorking(false); }
  };
  const removeProject = async (id: string) => {
    if (!window.confirm('Delete this saved design? This cannot be undone.')) return;
    try { await deleteStudioProject(id); setProjects((current) => current.filter((item) => item.id !== id)); setMessage('Design deleted.'); }
    catch (error) { setMessage(error instanceof Error ? error.message : 'Could not delete this design.'); }
  };
  const downloadImage = async (format: 'png' | 'jpg') => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    setWorking(true); setMessage('Preparing PNG export…');
    const ctx = canvas.getContext('2d');
    if (!ctx) { setWorking(false); setMessage('This browser could not start the image exporter.'); return; }
    const selectedFormat = formats.find((item) => item.id === config.format) || formats[0];
    const [width, height] = selectedFormat.dimensions.split(' x ').map(Number);
    canvas.width = width; canvas.height = height;
    const background = ctx.createLinearGradient(0, 0, width, height);
    background.addColorStop(0, config.primary); background.addColorStop(1, '#123a31');
    ctx.fillStyle = background; ctx.fillRect(0, 0, width, height);
    ctx.fillStyle = config.accent; ctx.fillRect(0, height * 0.075, width * 0.075, height * 0.12);
    ctx.fillStyle = '#ffffff'; ctx.textBaseline = 'top';
    const drawText = (value: string, x: number, y: number, maxWidth: number, fontSize: number, weight = 500) => {
      const fontFamily = config.fontStyle === 'Clean' ? 'Arial, sans-serif' : config.fontStyle === 'Classic' ? 'Georgia, serif' : 'Georgia, serif';
      ctx.font = `${weight} ${fontSize}px ${fontFamily}`;
      const words = value.split(/\s+/); let line = ''; let offsetY = y;
      for (const word of words) {
        const candidate = line ? `${line} ${word}` : word;
        if (ctx.measureText(candidate).width > maxWidth && line) { ctx.fillText(line, x, offsetY, maxWidth); offsetY += fontSize * 1.2; line = word; }
        else line = candidate;
      }
      if (line) ctx.fillText(line, x, offsetY, maxWidth);
      return offsetY + fontSize * 1.3;
    };
    const margin = width * 0.09;
    if (config.productImageUrl || config.generatedImageUrl) {
      try {
        const image = new Image(); image.crossOrigin = 'anonymous'; image.src = config.generatedImageUrl || config.productImageUrl;
        await new Promise<void>((resolve, reject) => { image.onload = () => resolve(); image.onerror = () => reject(new Error('The selected image could not be loaded for export.')); });
        const boxY = height * 0.16; const boxH = height * 0.37; const boxW = width - margin * 2;
        const ratio = Math.min(boxW / image.width, boxH / image.height); const drawW = image.width * ratio; const drawH = image.height * ratio;
        ctx.drawImage(image, (width - drawW) / 2, boxY + (boxH - drawH) / 2, drawW, drawH);
      } catch (error) { setWorking(false); setMessage(error instanceof Error ? error.message : 'Image export failed.'); return; }
    }
    if (config.logoUrl) {
      const logo = new Image(); logo.crossOrigin = 'anonymous'; logo.src = config.logoUrl;
      await new Promise<void>((resolve) => { logo.onload = () => resolve(); logo.onerror = () => resolve(); });
      if (logo.naturalWidth > 0) {
        const x = config.logoPlacement === 'Top right' ? width - margin - width * 0.15 : margin;
        ctx.drawImage(logo, x, height * 0.04, width * 0.15, height * 0.08);
      }
    }
    const textY = config.productImageUrl || config.generatedImageUrl ? height * 0.57 : height * 0.28;
    ctx.fillStyle = config.accent; ctx.font = `700 ${Math.round(width * 0.025)}px Arial`; ctx.fillText((config.businessName || 'YOUR BUSINESS').toUpperCase(), margin, textY);
    let cursorY = textY + height * 0.055;
    cursorY = drawText(config.headline || config.productName || 'Your next favourite', margin, cursorY, width - margin * 2, Math.round(width * 0.07), 700);
    cursorY = drawText(config.caption || config.description || 'A thoughtful local offer, made for you.', margin, cursorY + height * 0.025, width - margin * 2, Math.round(width * 0.033));
    if (config.price) { ctx.fillStyle = config.accent; ctx.font = `700 ${Math.round(width * 0.052)}px Arial`; ctx.fillText(config.price, margin, Math.min(cursorY + height * 0.035, height * 0.84)); }
    ctx.fillStyle = '#ffffff'; ctx.font = `500 ${Math.round(width * 0.025)}px Arial`; ctx.fillText(`${config.contact ? `Call / WhatsApp ${config.contact}` : 'Message us to order'}  ·  ${config.platform}`, margin, height * 0.92);
    canvas.toBlob((blob) => {
      if (!blob) { setWorking(false); setMessage('PNG export failed. Try again.'); return; }
      const url = URL.createObjectURL(blob); const link = document.createElement('a');
      link.href = url; link.download = `${(config.productName || 'vindistream-ad').toLowerCase().replace(/[^a-z0-9]+/g, '-')}.${format}`; link.click(); URL.revokeObjectURL(url);
      setWorking(false); setMessage(`${format.toUpperCase()} downloaded.`);
    }, format === 'png' ? 'image/png' : 'image/jpeg', 0.9);
  };
  const shareDesign = async () => {
    const text = `${config.headline || config.productName} - ${config.caption}`;
    try {
      if (navigator.share) await navigator.share({ title: config.headline || config.productName || 'My promotion', text });
      else { await navigator.clipboard.writeText(text); setMessage('Promotion text copied for sharing.'); }
    } catch (error) { if (!(error instanceof DOMException && error.name === 'AbortError')) setMessage('Sharing is not available in this browser.'); }
  };
  const duplicateProject = async (item: StudioProject) => {
    try {
      const duplicate = await saveStudioProject({ title: `${item.title} copy`.slice(0, 160), project_type: item.project_type, status: 'draft', config: item.config });
      setProjects((current) => [duplicate, ...current]); setMessage('Design duplicated.');
    } catch (error) { setMessage(error instanceof Error ? error.message : 'Could not duplicate this design.'); }
  };
  const checkVideo = async (item: StudioProject) => {
    const renderId = typeof item.config.renderId === 'string' ? item.config.renderId : '';
    if (!renderId) return;
    setWorking(true); setMessage('Checking video render status…');
    try {
      const result = await generateStudioAsset({ action: 'video_status', project_id: item.id, render_id: renderId });
      const status = result.status || 'unknown';
      const nextConfig: Record<string, unknown> = { ...item.config, videoPath: result.path || item.config.videoPath, videoStatus: status, videoUrl: result.url || item.config.videoUrl || '' };
      if ((status === 'completed' || status === 'succeeded') && typeof nextConfig.videoPath === 'string') {
        nextConfig.videoPreviewUrl = await getStudioAssetUrl(nextConfig.videoPath);
      }
      const projectStatus = status === 'completed' || status === 'succeeded' ? 'completed' : status === 'failed' ? 'failed' : 'generating';
      const updated = await saveStudioProject({ id: item.id, title: item.title, project_type: 'video', status: projectStatus, config: nextConfig });
      setProjects((current) => [updated, ...current.filter((saved) => saved.id !== updated.id)]);
      setMessage(projectStatus === 'completed' ? 'Video is ready to download.' : projectStatus === 'failed' ? 'Video rendering failed. Open the project and retry.' : `Video status: ${status}.`);
    } catch (error) { setMessage(error instanceof Error ? error.message : 'Could not check the video status.'); }
    finally { setWorking(false); }
  };

  const previewRatio = formats.find((item) => item.id === config.format)?.ratio || '1 / 1';
  const previewImage = config.generatedImageUrl || config.productImageUrl;
  const isEmpty = !projects.length;
  const nav = <div className="flex flex-wrap gap-1 border-b border-white/10 pb-3">{[
    ['home', 'Studio'], ['copy', 'AI Copywriter'], ['video', 'Short Video'], ['designs', 'My Designs'],
  ].map(([key, label]) => <button key={key} onClick={() => setView(key as StudioView)} className={`rounded-md px-3 py-2 text-sm transition ${view === key ? 'bg-emerald-300 text-[#122019]' : 'text-slate-300 hover:bg-white/10'}`}>{label}</button>)}</div>;
  const videoSceneImages = [config.productImageUrl, ...(config.videoImageUrls || [])].filter(Boolean);
  const videoSceneCaptionRows = [
    ...videoSceneImages.map((url, index) => ({ key: `scene-${index}`, index, label: `Scene ${index + 1}`, url, filename: '' })),
    ...videoImageFiles.map((file, index) => ({ key: `pending-${index}`, index: videoSceneImages.length + index, label: `New scene ${videoSceneImages.length + index + 1}`, url: '', filename: file.name })),
  ];
  const updateVideoSceneCaption = (index: number, value: string) => setConfig((current) => {
    const captions = [...(current.videoImageCaptions || [])];
    captions[index] = value;
    return { ...current, videoImageCaptions: captions };
  });
  const videoImagePicker = <div className="space-y-4 border-b border-white/10 pb-4">
    <fieldset><legend className="text-sm font-medium">Video orientation</legend><div className="mt-2 grid grid-cols-3 gap-2">{[
      { id: 'portrait', label: 'Portrait', shape: 'aspect-[9/16]' }, { id: 'landscape', label: 'Landscape', shape: 'aspect-video' }, { id: 'square', label: 'Square', shape: 'aspect-square' },
    ].map((format) => <button key={format.id} type="button" onClick={() => update('videoOrientation', format.id)} className={`flex items-center gap-2 border px-2 py-2 text-xs ${config.videoOrientation === format.id ? 'border-emerald-300 bg-emerald-300/10 text-emerald-100' : 'border-white/10 text-slate-300 hover:border-white/30'}`}><span className={`${format.shape} w-5 border border-current`} />{format.label}</button>)}</div></fieldset>
    <label className="block text-sm">Scene photos<input type="file" multiple accept="image/jpeg,image/png,image/webp" onChange={(event) => selectVideoImages(event.target.files)} className={inputClass} /><span className="mt-1 block text-xs text-slate-500">Add up to five extra JPG, PNG or WebP photos. Images are contained in the frame without cropping.</span></label>
    {!!videoSceneCaptionRows.length && <div className="space-y-2">{videoSceneCaptionRows.map((scene) => <div key={scene.key} className="grid grid-cols-[64px_1fr] items-center gap-3">{scene.url ? <img src={scene.url} alt={scene.label} className="aspect-[4/3] w-16 border border-white/10 object-cover" /> : <div className="flex aspect-[4/3] w-16 items-center justify-center border border-dashed border-white/20 text-center text-[9px] text-slate-500">New photo</div>}<label className="text-xs text-slate-400">{scene.label} text<input value={config.videoImageCaptions?.[scene.index] || ''} maxLength={140} onChange={(event) => updateVideoSceneCaption(scene.index, event.target.value)} className={inputClass} placeholder={scene.filename || (scene.index === 0 ? config.headline || 'Main product scene' : 'Short line for this image')} /></label></div>)}</div>}
    {!!videoImageFiles.length && <p className="text-xs text-emerald-200">Selected: {videoImageFiles.map((file) => file.name).join(', ')}</p>}
    <div className="grid gap-3 sm:grid-cols-2">
      <label className="block text-xs text-slate-300">Music volume <span className="float-right tabular-nums">{Math.round(config.musicVolume * 100)}%</span><input type="range" min="0" max="1" step="0.05" value={config.musicVolume} onChange={(event) => update('musicVolume', Number(event.target.value))} className="mt-2 w-full accent-emerald-300" /></label>
      <label className="block text-xs text-slate-300">Voiceover volume <span className="float-right tabular-nums">{Math.round(config.voiceoverVolume * 100)}%</span><input type="range" min="0" max="1" step="0.05" value={config.voiceoverVolume} onChange={(event) => update('voiceoverVolume', Number(event.target.value))} className="mt-2 w-full accent-emerald-300" /></label>
    </div>
    <div className="grid gap-2 text-xs text-slate-300 sm:grid-cols-2">
      <label className="flex items-center gap-2"><input type="checkbox" checked={config.autoBalanceMusic} onChange={(event) => update('autoBalanceMusic', event.target.checked)} className="accent-emerald-300" />Lower music under narration automatically</label>
      <label className="flex items-center gap-2"><input type="checkbox" checked={config.subtitlesEnabled} onChange={(event) => update('subtitlesEnabled', event.target.checked)} className="accent-emerald-300" />Show spoken words as subtitles</label>
    </div>
  </div>;

  return <main className="min-h-screen bg-[#101713] px-4 pb-16 pt-24 text-slate-100 sm:px-8">
    <div className="mx-auto max-w-7xl space-y-6">
      {nav}
      {message && <div role="status" className="flex items-start justify-between gap-4 rounded-md border border-white/10 bg-white/[0.04] px-4 py-3 text-sm text-slate-200"><span>{message}</span><button aria-label="Dismiss message" onClick={() => setMessage('')} className="text-slate-400 hover:text-white">×</button></div>}
      {view === 'editor' && config.marketplaceProductId && <button onClick={() => setCurrentView('estore')} className="inline-flex items-center gap-2 text-sm text-emerald-200 hover:text-white"><ShoppingBag className="h-4 w-4" />Return to Marketplace</button>}
      {view === 'editor' && activeTab === 'video' && <div className="grid max-w-2xl gap-3 sm:grid-cols-2">
        <div><label className="block text-sm">Source video (optional)<input type="file" accept="video/mp4" onChange={(event) => { const file = event.target.files?.[0]; if (file) { if (file.size > 24 * 1024 * 1024) { setMessage('Source video must be 24 MB or smaller.'); event.target.value = ''; return; } setSourceVideoFile(file); update('sourceVideoUrl', URL.createObjectURL(file)); } }} className={inputClass} /><span className="mt-1 block text-xs text-slate-500">Upload an MP4 up to 24 MB. Source video audio is not used.</span></label>{config.sourceVideoUrl && <><video className="mt-2 max-h-48 w-full bg-black" src={config.sourceVideoUrl} controls muted playsInline preload="metadata" aria-label="Source video preview" /><button type="button" onClick={() => { setSourceVideoFile(null); update('sourceVideoPath', ''); update('sourceVideoUrl', ''); }} className="mt-1 text-xs text-amber-200 hover:text-white">Remove source video</button></>}</div>
        <div className="space-y-2">
          <label className="block text-sm">Background music<input type="file" accept="audio/mpeg,audio/wav,audio/x-wav,audio/ogg,audio/aac,audio/mp4" onChange={(event) => { const file = event.target.files?.[0]; if (file) { setMusicFile(file); setSelectedMusicTrackId(''); update('musicUrl', URL.createObjectURL(file)); update('music', 'Uploaded track'); } }} className={inputClass} /><span className="mt-1 block text-xs text-slate-500">MP3, WAV, OGG, AAC or M4A up to 15 MB. It will mix with AI narration.</span></label>
          {canUseMusicLibrary && <label className="block text-sm">Or use a generated track
            <select className={inputClass} value={selectedMusicTrackId} disabled={musicLibraryLoading || working} onChange={(event) => void selectMusicLibraryTrack(event.target.value)}>
              <option value="">{musicLibraryLoading ? 'Loading your music library...' : 'Choose a completed Music Maker track'}</option>
              {musicLibraryTracks.map((track) => <option key={track.id} value={track.id}>{track.title} · {track.duration_seconds}s</option>)}
            </select>
            {!musicLibraryLoading && musicLibraryTracks.length === 0 && <button type="button" onClick={() => setCurrentView('music-maker')} className="mt-1 text-xs text-emerald-200 hover:text-white">Create a track in Music Maker</button>}
          </label>}
          {config.musicUrl && <button type="button" onClick={() => { setMusicFile(null); setSelectedMusicTrackId(''); update('musicPath', ''); update('musicUrl', ''); update('music', 'No music'); }} className="text-xs text-amber-200 hover:text-white">Remove background music</button>}
        </div>
        <div className="space-y-3">
          <label className="block text-sm">Voice profile<select className={inputClass} value={config.voiceoverGender} onChange={(event) => { const gender = event.target.value as 'female' | 'male'; update('voiceoverGender', gender); update('voiceoverVoice', voiceOptions[gender][0].id); }}><option value="female">Female-sounding</option><option value="male">Male-sounding</option></select></label>
          <label className="block text-sm">Professional voice<select className={inputClass} value={config.voiceoverVoice} onChange={(event) => update('voiceoverVoice', event.target.value)}>{voiceOptions[config.voiceoverGender].map((voice) => <option key={voice.id} value={voice.id}>{voice.label}</option>)}</select></label>
        </div>
        <label className="block text-sm">Narration language<select className={inputClass} value={config.voiceoverLanguage} onChange={(event) => update('voiceoverLanguage', event.target.value)}>{voiceLanguages.map((language) => <option key={language.id} value={language.id}>{language.label}</option>)}</select></label>
        <label className="block text-sm">Delivery<select className={inputClass} value={config.voiceoverStyle} onChange={(event) => update('voiceoverStyle', event.target.value)}><option value="warm">Warm and confident</option><option value="professional">Professional and clear</option><option value="energetic">Upbeat and energetic</option><option value="calm">Calm and reassuring</option><option value="storytelling">Expressive storytelling</option></select></label>
        <p className="text-xs leading-5 text-slate-500 sm:col-span-2">Nyanja, Bemba, Tonga and Lozi are beta options. Voice quality and pronunciation can vary; review the rendered video with a fluent speaker before sharing. Use music you have permission to use.</p>
      </div>}
      {view === 'editor' && activeTab === 'video' && videoImagePicker}

      {view === 'home' && <>
        <section className="grid gap-6 border-b border-white/10 pb-7 lg:grid-cols-[1.1fr_.9fr] lg:items-center">
          <div><p className="mb-3 flex items-center gap-2 text-xs font-semibold uppercase tracking-widest text-emerald-300"><Sparkles className="h-4 w-4" /> VindiStream for business</p><h1 className="max-w-2xl text-3xl font-semibold leading-tight sm:text-4xl">Marketing Studio</h1><p className="mt-3 max-w-xl text-sm leading-6 text-slate-300">Create clear, confident promotions for the people who shop, eat and build in your community.</p>
            <div className="mt-5 flex flex-wrap gap-3"><Button className="bg-emerald-300 text-[#102118] hover:bg-emerald-200" onClick={() => startNew()}><Plus className="mr-2 h-4 w-4" />Create your first ad</Button><Button variant="outline" className="border-white/20 text-white hover:bg-white/10" onClick={() => setView('designs')}>My Designs <ArrowRight className="ml-2 h-4 w-4" /></Button>{(profile?.role === 'admin' || profile?.is_admin === true) && <Button variant="outline" className="border-cyan-300/40 text-cyan-100 hover:bg-cyan-300/10" onClick={() => setCurrentView('ai-marketing-agent')}><Bot className="mr-2 h-4 w-4" />Autonomous Marketing Agent</Button>}</div>
          </div>
          <div className="grid grid-cols-2 gap-2 text-center sm:grid-cols-4 sm:gap-3">
            {[{ label: 'Designs', value: projects.length }, { label: 'AI text left', value: limits.configured ? limits.copy_unlimited ? 'Unlimited' : limits.copy_credits ?? 0 : '—' }, { label: 'Posters left', value: limits.configured ? limits.image_unlimited ? 'Unlimited' : limits.image_credits ?? 0 : '—' }, { label: 'Videos left', value: limits.configured ? limits.video_unlimited ? 'Unlimited' : limits.video_credits ?? 0 : '—' }].map((item) => <div key={item.label} className="border-l border-white/10 px-2 py-3 first:border-l-0"><p className="text-xl font-semibold text-emerald-200">{loading ? '…' : item.value}</p><p className="mt-1 text-xs text-slate-400">{item.label}</p></div>)}
          </div>
        </section>
        <section>
          <div className="mb-3 flex items-end justify-between gap-3"><div><h2 className="text-lg font-semibold">Start with a template</h2><p className="mt-1 text-sm text-slate-400">Free to edit and export. Pick a look, then make it yours.</p></div><span className="hidden text-xs text-slate-500 sm:inline">PNG export · 4 social formats</span></div>
          <div className="grid gap-3 md:grid-cols-3">{templates.map((template, index) => <button key={template.name} onClick={() => startNew(template)} className="group overflow-hidden border border-white/10 text-left transition hover:border-emerald-300/60">
            <div className="flex aspect-[1.8/1] flex-col justify-between p-5" style={{ background: `linear-gradient(135deg, ${template.color}, #17251f)` }}><span className="w-fit bg-black/20 px-2 py-1 text-[10px] uppercase tracking-widest text-white/70">{index === 0 ? 'Special offer' : index === 1 ? 'New arrival' : 'Local favourite'}</span><div><span className="block font-serif text-2xl font-bold text-white">{['GOOD THINGS,', 'FRESH FROM', 'MADE WITH'][index]}</span><span className="mt-1 block text-sm font-semibold" style={{ color: template.accent }}>{['MADE NEARBY.', 'OUR MARKET.', 'CARE.'][index]}</span></div></div>
            <div className="flex items-center justify-between gap-2 bg-[#17211c] px-4 py-3"><div><p className="text-sm font-medium">{template.name}</p><p className="text-xs text-slate-400">{template.note}</p></div><ArrowRight className="h-4 w-4 shrink-0 text-emerald-300 transition group-hover:translate-x-1" /></div>
          </button>)}</div>
        </section>
        <section className="grid gap-6 lg:grid-cols-[1fr_290px]">
          <div><div className="mb-3 flex items-center justify-between"><h2 className="text-lg font-semibold">Recent designs</h2><button onClick={() => setView('designs')} className="text-sm text-emerald-200 hover:text-white">View all</button></div>{projects.slice(0, 3).length ? <div className="divide-y divide-white/10 border-y border-white/10">{projects.slice(0, 3).map((item) => <ProjectRow key={item.id} item={item} onOpen={() => openProject(item)} onDelete={() => void removeProject(item.id)} onCheckVideo={() => void checkVideo(item)} />)}</div> : <div className="border-y border-dashed border-white/15 py-8 text-center"><ImagePlus className="mx-auto h-6 w-6 text-slate-500" /><p className="mt-2 text-sm text-slate-300">Your first design starts here</p><p className="mt-1 text-xs text-slate-500">Saved designs will appear here.</p></div>}</div>
          <div className="border-l border-white/10 pl-0 lg:pl-5"><h2 className="text-lg font-semibold">Choose a tool</h2><div className="mt-3 divide-y divide-white/10">{[
            { label: 'AI Ad Designer', detail: 'Posters, flyers and promos', icon: WandSparkles, action: () => startNew() },
            { label: 'AI Copywriter', detail: 'Captions, headlines, WhatsApp', icon: PenLine, action: () => setView('copy') },
            { label: 'Short Video Creator', detail: '15–60 second product videos', icon: Clapperboard, action: () => setView('video') },
          ].map(({ label, detail, icon: Icon, action }) => <button key={label} onClick={action} className="flex w-full items-center gap-3 py-3 text-left hover:text-emerald-200"><Icon className="h-4 w-4 shrink-0 text-emerald-300" /><span className="min-w-0 flex-1"><span className="block text-sm font-medium">{label}</span><span className="text-xs text-slate-400">{detail}</span></span><ArrowRight className="h-4 w-4 text-slate-500" /></button>)}</div>
            <p className="mt-4 border-t border-white/10 pt-3 text-xs leading-5 text-slate-500">Basic templates and PNG export are free. AI usage limits are set by VindiStream and shown here when enabled.</p>
          </div>
        </section>
      </>}

      {view === 'designs' && <section><div className="mb-4 flex flex-wrap items-end justify-between gap-3"><div><h1 className="text-2xl font-semibold">My Designs</h1><p className="mt-1 text-sm text-slate-400">Your saved promotions and video projects.</p></div><Button className="bg-emerald-300 text-[#102118] hover:bg-emerald-200" onClick={() => startNew()}><Plus className="mr-2 h-4 w-4" />New design</Button></div>{loading ? <Loading /> : projects.length ? <div className="divide-y divide-white/10 border-y border-white/10">{projects.map((item) => <ProjectRow key={item.id} item={item} onOpen={() => openProject(item)} onDelete={() => void removeProject(item.id)} onDuplicate={() => void duplicateProject(item)} onCheckVideo={() => void checkVideo(item)} />)}</div> : <div className="border border-dashed border-white/15 py-14 text-center"><ImagePlus className="mx-auto h-7 w-7 text-slate-500" /><p className="mt-3 text-sm text-slate-200">No saved designs yet</p><Button className="mt-4 bg-emerald-300 text-[#102118] hover:bg-emerald-200" onClick={() => startNew()}>Create your first ad</Button></div>}</section>}

      {view === 'copy' && <section className="grid gap-6 lg:grid-cols-[.85fr_1.15fr]"><div><button onClick={() => setView('home')} className="mb-4 flex items-center gap-2 text-sm text-slate-400 hover:text-white"><ArrowLeft className="h-4 w-4" /> Studio</button><h1 className="text-2xl font-semibold">AI Copywriter</h1><p className="mt-2 text-sm leading-6 text-slate-400">Create a product description, campaign headline, social caption or WhatsApp message. Review every line before sharing.</p><label className="mt-5 block text-sm">What are you promoting?<textarea value={copyBrief} onChange={(event) => setCopyBrief(event.target.value)} rows={4} maxLength={1200} placeholder="Example: handmade chilli sauce, small batch, smoky and mild" className={inputClass} /></label><BusinessFields config={config} update={update} products={products} chooseProduct={chooseProduct} /><label className="mt-3 block text-sm">Platform<select className={inputClass} value={config.platform} onChange={(event) => update('platform', event.target.value)}>{['Instagram', 'Facebook', 'TikTok', 'WhatsApp', 'Flyer'].map((item) => <option key={item}>{item}</option>)}</select></label><Button className="mt-4 w-full bg-emerald-300 text-[#102118] hover:bg-emerald-200" onClick={() => void generateCopy()} disabled={working}>{working ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Sparkles className="mr-2 h-4 w-4" />}Generate copy</Button></div><div className="border-t border-white/10 pt-5 lg:border-l lg:border-t-0 lg:pl-6 lg:pt-0"><div className="flex items-center justify-between"><h2 className="font-semibold">Your draft</h2>{copySource && <span className="text-xs text-slate-400">{copySource === 'ai' ? 'AI generated · edit before sharing' : 'Template suggestion · edit before sharing'}</span>}</div>{config.headline || config.caption ? <div className="mt-4 space-y-4"><label className="block text-sm">Headline<input value={config.headline} onChange={(event) => update('headline', event.target.value)} className={inputClass} /></label><label className="block text-sm">Caption / description<textarea rows={5} value={config.caption} onChange={(event) => update('caption', event.target.value)} className={inputClass} /></label><div className="flex flex-wrap gap-2"><Button variant="outline" className="border-white/20 text-white" onClick={() => void navigator.clipboard.writeText(`${config.headline}\n\n${config.caption}`)}><Copy className="mr-2 h-4 w-4" />Copy text</Button><Button variant="outline" className="border-white/20 text-white" onClick={() => void save('copy')} disabled={working}><Check className="mr-2 h-4 w-4" />Save to My Designs</Button></div></div> : <div className="mt-4 border border-dashed border-white/15 px-4 py-12 text-center text-sm text-slate-400">Your draft will appear here.</div>}</div></section>}

      {view === 'video' && <section className="mx-auto max-w-3xl">
        <button onClick={() => setView('home')} className="mb-4 flex items-center gap-2 text-sm text-slate-400 hover:text-white"><ArrowLeft className="h-4 w-4" /> Studio</button>
        <h1 className="text-2xl font-semibold">Short Video</h1>
        <p className="mt-2 text-sm text-slate-400">Upload and trim up to five video clips to join them, or make a slideshow from photos. Add music, then export.</p>
        <div className="mt-6 space-y-6 border border-white/10 bg-[#17211c] p-5 sm:p-6">
          <div className="grid gap-6 sm:grid-cols-2">
            <div>
              <p className="mb-2 text-sm font-medium">1. Choose a video or photos</p>
              <label className="block text-sm">Add MP4 clips
                <input type="file" multiple accept="video/mp4" disabled={working || !!(videoImageFiles.length || config.videoImagePaths?.length || config.videoImageUrls?.length)} onChange={(event) => {
                  const selected = Array.from(event.target.files || []);
                  const valid = selected.filter((file) => file.type === 'video/mp4' && file.size <= 24 * 1024 * 1024);
                  if (valid.length !== selected.length) setMessage('Choose MP4 clips up to 24 MB each.');
                  else if (valid.length > 5) setMessage('Choose up to five video clips.');
                  else setMessage('');
                  if (selected.length && !valid.length) { event.currentTarget.value = ''; return; }
                  const clips = valid.slice(0, 5);
                  setVideoClipFiles(clips);
                  setSourceVideoFile(null);
                  setVideoImageFiles([]);
                  setConfig((current) => ({
                    ...current,
                    sourceVideoPath: '',
                    sourceVideoUrl: '',
                    videoImagePaths: [],
                    videoImageUrls: [],
                    videoImageCaptions: [],
                    videoClipPaths: [],
                    videoClipUrls: clips.map((file) => URL.createObjectURL(file)),
                    videoClipTrims: clips.map(() => ({ start: 0, end: 0 })),
                    videoPath: '',
                    videoStatus: '',
                    videoUrl: '',
                    videoPreviewUrl: '',
                    renderId: '',
                  }));
                  event.currentTarget.value = '';
                }} className={inputClass} />
                <span className="mt-1 block text-xs text-slate-500">Up to five MP4 clips, 24 MB each. Trim each clip and they will be joined in order.</span>
              </label>
              {!!config.videoClipUrls?.length && <div className="mt-4 space-y-4">
                {config.videoClipUrls.map((url, index) => {
                  const trim = config.videoClipTrims?.[index] || { start: 0, end: 0 };
                  return <div key={`${config.videoClipPaths?.[index] || url}`} className="border border-white/10 p-3">
                    <p className="mb-2 truncate text-xs font-medium text-emerald-200">Clip {index + 1}{videoClipFiles[index]?.name ? ` · ${videoClipFiles[index].name}` : ''}</p>
                    <video className="max-h-48 w-full bg-black" src={url} controls muted playsInline preload="metadata" aria-label={`Clip ${index + 1} preview`} onLoadedMetadata={(event) => {
                      const mediaDuration = Number.isFinite(event.currentTarget.duration) ? event.currentTarget.duration : 0;
                      if (!mediaDuration) return;
                      setConfig((current) => {
                        const trims = [...(current.videoClipTrims || [])];
                        const existing = trims[index] || { start: 0, end: 0 };
                        if (existing.end > 0) return current;
                        trims[index] = { ...existing, end: Math.floor(mediaDuration * 10) / 10 };
                        return { ...current, videoClipTrims: trims };
                      });
                    }} />
                    <div className="mt-3 grid grid-cols-2 gap-3">
                      <label className="text-xs text-slate-300">Trim start (seconds)
                        <input type="number" min="0" max={trim.end || undefined} step="0.1" value={trim.start} disabled={working} onChange={(event) => {
                          const start = Number(event.target.value);
                          setConfig((current) => {
                            const trims = [...(current.videoClipTrims || [])];
                            trims[index] = { ...(trims[index] || { start: 0, end: 0 }), start };
                            return { ...current, videoClipTrims: trims, videoPath: '', videoUrl: '', videoPreviewUrl: '', videoStatus: '', renderId: '' };
                          });
                        }} className={inputClass} />
                      </label>
                      <label className="text-xs text-slate-300">Trim end (seconds)
                        <input type="number" min={trim.start + 0.1} step="0.1" value={trim.end || ''} disabled={working} onChange={(event) => {
                          const end = Number(event.target.value);
                          setConfig((current) => {
                            const trims = [...(current.videoClipTrims || [])];
                            trims[index] = { ...(trims[index] || { start: 0, end: 0 }), end };
                            return { ...current, videoClipTrims: trims, videoPath: '', videoUrl: '', videoPreviewUrl: '', videoStatus: '', renderId: '' };
                          });
                        }} className={inputClass} />
                      </label>
                    </div>
                    <div className="mt-3 flex flex-wrap gap-3">
                      <button type="button" disabled={working || index === 0} onClick={() => moveVideoClip(index, -1)} className="text-xs text-emerald-200 hover:text-white">Move earlier</button>
                      <button type="button" disabled={working || index === (config.videoClipUrls?.length || 0) - 1} onClick={() => moveVideoClip(index, 1)} className="text-xs text-emerald-200 hover:text-white">Move later</button>
                      <button type="button" disabled={working} onClick={() => {
                      setVideoClipFiles((current) => current.filter((_file, fileIndex) => fileIndex !== index));
                      setConfig((current) => ({
                        ...current,
                        videoClipPaths: (current.videoClipPaths || []).filter((_path, clipIndex) => clipIndex !== index),
                        videoClipUrls: (current.videoClipUrls || []).filter((_clipUrl, clipIndex) => clipIndex !== index),
                        videoClipTrims: (current.videoClipTrims || []).filter((_trim, clipIndex) => clipIndex !== index),
                        videoPath: '',
                        videoUrl: '',
                        videoPreviewUrl: '',
                        videoStatus: '',
                        renderId: '',
                      }));
                      }} className="text-xs text-amber-200 hover:text-white">Remove clip</button>
                    </div>
                  </div>;
                })}
              </div>}
              <div className="my-4 flex items-center gap-3 text-xs text-slate-500"><span className="h-px flex-1 bg-white/10" />OR<span className="h-px flex-1 bg-white/10" /></div>
              <label className="block text-sm">Or upload photos
                <input type="file" multiple accept="image/jpeg,image/png,image/webp" disabled={working || !!(videoClipFiles.length || config.videoClipUrls?.length)} onChange={(event) => selectVideoImages(event.target.files)} className={inputClass} />
                <span className="mt-1 block text-xs text-slate-500">Up to five JPG, PNG or WebP photos, 10 MB each.</span>
              </label>
              {videoImageFiles.length > 0 && <p className="mt-2 text-xs text-emerald-200">{videoImageFiles.map((file) => file.name).join(', ')}</p>}
              {!videoImageFiles.length && config.videoImageUrls?.length ? <div className="mt-3 flex flex-wrap gap-2">{config.videoImageUrls.map((url, index) => <img key={`${config.videoImagePaths?.[index] || url}`} src={url} alt={`Selected photo ${index + 1}`} className="h-14 w-14 border border-white/10 object-cover" />)}</div> : null}
              {(videoImageFiles.length > 0 || config.videoImagePaths?.length || config.videoImageUrls?.length) && <button type="button" disabled={working} onClick={() => { setVideoImageFiles([]); setConfig((current) => ({ ...current, videoImagePaths: [], videoImageUrls: [], videoImageCaptions: [], videoPath: '', videoStatus: '', videoUrl: '', videoPreviewUrl: '', renderId: '' })); }} className="mt-2 text-xs text-amber-200 hover:text-white">Remove photos</button>}
            </div>
            <div>
              <p className="mb-2 text-sm font-medium">2. Add background music</p>
              <label className="block text-sm">Upload music
                <input type="file" accept="audio/*" disabled={working} onChange={(event) => {
                  const file = event.target.files?.[0];
                  if (!file) return;
                  if (file.size > 15 * 1024 * 1024) { setMessage('Background music must be 15 MB or smaller.'); event.target.value = ''; return; }
                  setMusicFile(file); setSelectedMusicTrackId('');
                  setConfig((current) => ({ ...current, musicPath: '', musicUrl: URL.createObjectURL(file), music: file.name, videoPath: '', videoStatus: '', videoUrl: '', videoPreviewUrl: '', renderId: '' }));
                  setMessage('');
                }} className={inputClass} />
                <span className="mt-1 block text-xs text-slate-500">Audio formats supported by the browser and FFmpeg, up to 15 MB.</span>
              </label>
              {config.musicUrl && <div className="mt-3 space-y-2">
                <audio className="w-full" controls src={config.musicUrl}>Audio preview is not supported by this browser.</audio>
                <button type="button" disabled={working} onClick={() => { setMusicFile(null); setSelectedMusicTrackId(''); setConfig((current) => ({ ...current, musicPath: '', musicUrl: '', music: 'No music', videoPath: '', videoStatus: '', videoUrl: '', videoPreviewUrl: '', renderId: '' })); }} className="text-xs text-amber-200 hover:text-white">Remove music</button>
              </div>}
            </div>
          </div>
          <Button onClick={() => void startVideo()} disabled={working} className="w-full bg-emerald-300 text-[#102118] hover:bg-emerald-200 sm:w-auto">
            {working ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Clapperboard className="mr-2 h-4 w-4" />}
            {working ? 'Exporting…' : 'Export video'}
          </Button>
          {working && <p role="status" className="text-sm text-emerald-200">Your export is being prepared. Keep this page open; the download will appear here when it is ready.</p>}
          {config.videoUrl && config.videoStatus === 'completed' && <div className="space-y-3 border-t border-white/10 pt-5">
            <h2 className="font-medium">Your video is ready</h2>
            <video className="max-h-[32rem] w-auto max-w-full bg-black" src={config.videoPreviewUrl || config.videoUrl} controls playsInline preload="metadata" aria-label="Finished short video" />
            <a href={config.videoUrl} download={`${project?.title || 'short-video'}.mp4`} className="inline-flex items-center rounded-md bg-emerald-300 px-4 py-2.5 text-sm font-medium text-[#102118] hover:bg-emerald-200"><ArrowDownToLine className="mr-2 h-4 w-4" />Download MP4</a>
          </div>}
        </div>
      </section>}

      {view === 'editor' && <section>
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <button onClick={() => setView('home')} className="flex items-center gap-2 text-sm text-slate-400 hover:text-white"><ArrowLeft className="h-4 w-4" /> Studio</button>
          <div className="flex flex-wrap gap-2">
            <Button size="sm" variant="outline" className="border-white/20 text-white" onClick={() => void save()} disabled={working}><Check className="mr-2 h-4 w-4" />Save</Button>
            <Button size="sm" variant="outline" className="border-white/20 text-white" onClick={() => void shareDesign()}><Share2 className="mr-2 h-4 w-4" />Share</Button>
            <Button size="sm" variant="outline" className="border-white/20 text-white" onClick={() => void downloadImage('jpg')} disabled={working}><ArrowDownToLine className="mr-2 h-4 w-4" />Download JPG</Button>
            <Button size="sm" className="bg-emerald-300 text-[#102118] hover:bg-emerald-200" onClick={() => void downloadImage('png')} disabled={working}><ArrowDownToLine className="mr-2 h-4 w-4" />Download PNG</Button>
          </div>
        </div>
        <div className="grid gap-6 xl:grid-cols-[minmax(300px,.86fr)_minmax(340px,1.14fr)]"><div className="space-y-4">
          <div className="flex gap-1 border-b border-white/10">{(['design', 'copy', 'video'] as const).map((tab) => <button key={tab} onClick={() => setActiveTab(tab)} className={`px-3 py-2 text-sm capitalize ${activeTab === tab ? 'border-b-2 border-emerald-300 text-emerald-200' : 'text-slate-400'}`}>{tab === 'design' ? 'Ad design' : tab === 'copy' ? 'Copy' : 'Video'}</button>)}</div>
          {activeTab !== 'video' ? <>
            <BusinessFields config={config} update={update} products={products} chooseProduct={chooseProduct} />
            <div className="grid gap-3 sm:grid-cols-2"><label className="text-sm">Style<select className={inputClass} value={config.style} onChange={(event) => update('style', event.target.value)}>{['Market day', 'Fresh find', 'Made nearby', 'Bold sale', 'Minimal'].map((style) => <option key={style}>{style}</option>)}</select></label><label className="text-sm">Platform<select className={inputClass} value={config.platform} onChange={(event) => update('platform', event.target.value)}>{['Instagram', 'Facebook', 'TikTok', 'WhatsApp', 'Flyer'].map((item) => <option key={item}>{item}</option>)}</select></label></div>
            <fieldset><legend className="mb-2 text-sm">Format</legend><div className="grid grid-cols-2 gap-2">{formats.map((format) => <button type="button" key={format.id} onClick={() => update('format', format.id)} className={`border px-3 py-2 text-left ${config.format === format.id ? 'border-emerald-300 bg-emerald-300/10' : 'border-white/10 hover:border-white/30'}`}><span className="block text-xs font-medium">{format.label}</span><span className="text-[10px] text-slate-500">{format.dimensions}</span></button>)}</div></fieldset>
            <div className="grid grid-cols-2 gap-3"><label className="text-sm">Brand colour<input type="color" value={config.primary} onChange={(event) => update('primary', event.target.value)} className="mt-1 block h-10 w-full cursor-pointer border border-white/15 bg-transparent p-1" /></label><label className="text-sm">Highlight colour<input type="color" value={config.accent} onChange={(event) => update('accent', event.target.value)} className="mt-1 block h-10 w-full cursor-pointer border border-white/15 bg-transparent p-1" /></label></div>
              <div className="grid grid-cols-2 gap-3"><label className="text-sm">Font style<select className={inputClass} value={config.fontStyle} onChange={(event) => update('fontStyle', event.target.value)}>{['Editorial', 'Clean', 'Classic'].map((item) => <option key={item}>{item}</option>)}</select></label><label className="text-sm">Logo placement<select className={inputClass} value={config.logoPlacement} onChange={(event) => update('logoPlacement', event.target.value)}>{['Top left', 'Top right'].map((item) => <option key={item}>{item}</option>)}</select></label></div>
            <label className="block text-sm">Product photo<input ref={productPhotoInput} type="file" accept="image/jpeg,image/png,image/webp" onChange={(event) => { const file = event.target.files?.[0]; if (file) { if (file.size > 10 * 1024 * 1024) { setMessage('Product photo must be 10 MB or smaller.'); return; } setProductFile(file); update('productImageUrl', URL.createObjectURL(file)); } }} className={inputClass} /></label>
            <label className="block text-sm">Business logo<input ref={logoInput} type="file" accept="image/jpeg,image/png,image/webp" onChange={(event) => { const file = event.target.files?.[0]; if (file) { if (file.size > 10 * 1024 * 1024) { setMessage('Business logo must be 10 MB or smaller.'); return; } setLogoFile(file); update('logoUrl', URL.createObjectURL(file)); } }} className={inputClass} /></label>
            <div className="grid gap-2 sm:grid-cols-2"><Button variant="outline" className="border-white/20 text-white" onClick={() => void generateCopy()} disabled={working}><WandSparkles className="mr-2 h-4 w-4" />Write ad copy</Button><Button variant="outline" className="border-white/20 text-white" onClick={() => void generateImage()} disabled={working}><ImagePlus className="mr-2 h-4 w-4" />Generate visual</Button></div>
          </> : <><label className="block text-sm">Video length<select className={inputClass} value={config.duration} onChange={(event) => update('duration', Number(event.target.value))}>{[15, 30, 45, 60].map((item) => <option key={item} value={item}>{item} seconds</option>)}</select></label><label className="block text-sm">Headline<input className={inputClass} value={config.headline} onChange={(event) => update('headline', event.target.value)} /></label><label className="block text-sm">AI voiceover script<textarea className={inputClass} value={config.voiceover} onChange={(event) => update('voiceover', event.target.value)} maxLength={500} rows={3} placeholder="Write the words to be spoken in the selected language" /></label><Button className="bg-emerald-300 text-[#102118] hover:bg-emerald-200" onClick={() => void startVideo()} disabled={working}><Clapperboard className="mr-2 h-4 w-4" />Render MP4</Button></>}
        </div><div className="space-y-3"><div className="flex items-center justify-between"><h2 className="text-sm font-medium text-slate-300">Live preview</h2><span className="text-xs text-slate-500">{formats.find((item) => item.id === config.format)?.dimensions}</span></div><div className="mx-auto w-full max-w-[580px] overflow-hidden border border-white/10 shadow-2xl" style={{ aspectRatio: previewRatio, background: `linear-gradient(145deg, ${config.primary}, #132820)`}}><div className="relative flex h-full flex-col p-[7%]" style={{ backgroundImage: previewImage ? `linear-gradient(0deg, ${config.primary} 2%, ${config.primary}e8 36%, transparent 82%), url("${previewImage}")` : undefined, backgroundSize: 'cover', backgroundPosition: 'center' }}>
            <div className={`flex items-center justify-between ${config.logoPlacement === 'Top right' ? 'flex-row-reverse' : ''}`}><div className="flex items-center gap-2">{config.logoUrl && <img src={config.logoUrl} alt="Business logo" className="h-8 max-w-20 object-contain" />}<span className="text-[clamp(10px,2vw,14px)] font-semibold uppercase tracking-widest text-white/90">{config.businessName || 'Your business'}</span></div><span className="bg-black/20 px-2 py-1 text-[clamp(8px,1.4vw,11px)] uppercase tracking-widest text-white/70">{config.platform}</span></div>
            <div className="mt-auto max-w-[95%]"><span className="mb-[2%] inline-block px-[2.5%] py-[1%] text-[clamp(8px,1.5vw,12px)] font-bold uppercase text-[#172018]" style={{ backgroundColor: config.accent }}>{config.style || 'Local favourite'}</span><h2 className={`text-[clamp(22px,5vw,48px)] font-bold leading-[1.02] text-white ${config.fontStyle === 'Clean' ? 'font-sans' : 'font-serif'}`}>{config.headline || config.productName || 'A good find, made nearby.'}</h2><p className="mt-[3%] max-w-xl text-[clamp(9px,1.8vw,15px)] leading-relaxed text-white/85">{config.caption || config.description || 'Add a product, offer and story to make this promotion yours.'}</p>{config.price && <p className="mt-[3%] inline-block text-[clamp(15px,3vw,24px)] font-bold" style={{ color: config.accent }}>{config.price}</p>}<div className="mt-[4%] flex items-center justify-between gap-2 border-t border-white/25 pt-[2.5%] text-[clamp(8px,1.5vw,12px)] text-white/80"><span>{config.contact ? `WhatsApp ${config.contact}` : 'Message us to order'}</span><span className="px-[3%] py-[1.5%] font-semibold text-[#102118]" style={{ backgroundColor: config.accent }}>SHOP LOCAL</span></div></div>
          </div></div><div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500"><span>Every detail can be changed before export.</span><button onClick={() => void save()} className="text-emerald-200 hover:text-white">Save draft</button></div></div></div>
      </section>}
      <canvas ref={canvasRef} className="hidden" aria-hidden="true" />
      {working && <div className="fixed bottom-4 right-4 z-20 flex items-center gap-2 border border-white/15 bg-[#17211c] px-4 py-3 text-sm shadow-xl"><Loader2 className="h-4 w-4 animate-spin text-emerald-300" />Working on your design…</div>}
      <SubscriptionModal isOpen={showSubscriptionModal} onClose={() => setShowSubscriptionModal(false)} />
    </div>
  </main>;
};

const BusinessFields: React.FC<{ config: StudioConfig; update: (field: keyof StudioConfig, value: string | number) => void; products: StudioProduct[]; chooseProduct: (id: string) => void }> = ({ config, update, products, chooseProduct }) => <div className="space-y-3">
  <label className="block text-sm">Marketplace product{products.length > 0 && <select value={config.marketplaceProductId || ''} onChange={(event) => chooseProduct(event.target.value)} className={inputClass}><option value="">Choose a product to fill details</option>{products.map((product) => <option key={product.id} value={product.id}>{product.name}</option>)}</select>}</label>
    <div className="grid gap-3 sm:grid-cols-2"><label className="text-sm">Business name<input className={inputClass} maxLength={100} value={config.businessName} onChange={(event) => update('businessName', event.target.value)} placeholder="e.g. Naledi's Kitchen" /></label><label className="text-sm">Product / offer<input className={inputClass} maxLength={120} value={config.productName} onChange={(event) => update('productName', event.target.value)} placeholder="What are you selling?" /></label></div>
  <div className="grid gap-3 sm:grid-cols-2"><label className="text-sm">Price<input className={inputClass} maxLength={60} value={config.price} onChange={(event) => update('price', event.target.value)} placeholder="e.g. P 85" /></label><label className="text-sm">Contact / WhatsApp<input className={inputClass} maxLength={40} value={config.contact} onChange={(event) => update('contact', event.target.value)} placeholder="+267 …" /></label></div>
  <label className="block text-sm">Product details<textarea className={inputClass} rows={3} maxLength={600} value={config.description} onChange={(event) => update('description', event.target.value)} placeholder="A few words about what makes it special" /></label>
  <label className="block text-sm">Headline<input className={inputClass} maxLength={90} value={config.headline} onChange={(event) => update('headline', event.target.value)} placeholder="A good find, made nearby." /></label>
  <label className="block text-sm">Caption<textarea className={inputClass} rows={3} maxLength={500} value={config.caption} onChange={(event) => update('caption', event.target.value)} placeholder="Short supporting message" /></label>
  <label className="block text-sm">Slogan<input className={inputClass} maxLength={120} value={config.slogan || ''} onChange={(event) => update('slogan', event.target.value)} placeholder="A short, memorable phrase" /></label>
  <label className="block text-sm">WhatsApp message<textarea className={inputClass} rows={3} maxLength={500} value={config.whatsapp || ''} onChange={(event) => update('whatsapp', event.target.value)} placeholder="A friendly message customers can send or receive" /></label>
</div>;

const ProjectRow: React.FC<{ item: StudioProject; onOpen: () => void; onDelete: () => void; onDuplicate?: () => void; onCheckVideo?: () => void }> = ({ item, onOpen, onDelete, onDuplicate, onCheckVideo }) => {
  const [isPlaying, setIsPlaying] = useState(false);
  const videoDownloadUrl = typeof item.config.videoUrl === 'string' && item.config.videoUrl.startsWith('https://') ? item.config.videoUrl : '';
  const videoPreviewUrl = typeof item.config.videoPreviewUrl === 'string' && item.config.videoPreviewUrl.startsWith('https://') ? item.config.videoPreviewUrl : videoDownloadUrl;

  return <div className="flex flex-wrap items-center gap-3 py-3">
    <div className="flex h-12 w-12 shrink-0 items-center justify-center border border-white/10 bg-[#17211c] text-emerald-200">{item.project_type === 'video' ? <Clapperboard className="h-5 w-5" /> : item.project_type === 'copy' ? <PenLine className="h-5 w-5" /> : <ImagePlus className="h-5 w-5" />}</div>
    <button onClick={onOpen} className="min-w-0 flex-1 text-left">
      <span className="block truncate text-sm font-medium">{item.title}</span>
      <span className="text-xs capitalize text-slate-400">{item.project_type} · {item.status} · {new Date(item.updated_at).toLocaleDateString()}</span>
    </button>
    {item.project_type === 'video' && item.status === 'generating' && onCheckVideo && <button onClick={onCheckVideo} className="px-2 py-1 text-xs text-emerald-200 hover:text-white">Check render</button>}
    {item.project_type === 'video' && videoPreviewUrl && <button onClick={() => setIsPlaying((playing) => !playing)} aria-expanded={isPlaying} className="inline-flex items-center gap-1 px-2 py-1 text-xs text-emerald-200 hover:text-white"><Play className="h-3.5 w-3.5" />{isPlaying ? 'Hide player' : 'Play video'}</button>}
    {item.project_type === 'video' && videoDownloadUrl && <a href={videoDownloadUrl} target="_blank" rel="noreferrer" download className="px-2 py-1 text-xs text-emerald-200 hover:text-white">Download MP4</a>}
    {onDuplicate && <button title="Duplicate design" onClick={onDuplicate} className="p-2 text-slate-400 hover:text-white"><Copy className="h-4 w-4" /></button>}
    <button title="Delete design" onClick={onDelete} className="p-2 text-slate-400 hover:text-red-300"><Trash2 className="h-4 w-4" /></button>
    <button onClick={onOpen} className="p-2 text-emerald-200 hover:text-white" aria-label="Open design"><ArrowRight className="h-4 w-4" /></button>
    {isPlaying && videoPreviewUrl && <video className="basis-full max-h-[70vh] w-full max-w-sm bg-black" src={videoPreviewUrl} controls playsInline preload="metadata" aria-label={`Preview ${item.title}`} />}
  </div>;
};

const Loading = () => <div className="flex items-center justify-center gap-2 py-12 text-sm text-slate-400"><Loader2 className="h-4 w-4 animate-spin" />Loading your designs</div>;

export default MarketingStudio;