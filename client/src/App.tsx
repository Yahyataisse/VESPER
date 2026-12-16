import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type FormEvent } from 'react';
import { Activity, Cloud, Copy, File, FileAudio, FileImage, FileText, FileVideo, FolderOpen, Grid2X2, HardDrive, Heart, LogOut, MoreHorizontal, Moon, Plus, Search, Settings2, Share2, ShieldCheck, Sparkles, Star, Sun, Trash2, UploadCloud, X } from 'lucide-react';

type User = { id: string; email: string; name: string; role: string };
type CloudFile = { id: string; name: string; mimeType: string; size: number; favorite: number; tags: string; createdAt: string };
type TrashFile = CloudFile & { deletedAt: string };
type Usage = { usedBytes: number; fileCount: number; quotaBytes: number };
type ShareModal = { file: CloudFile; url: string; lanUrl: string; qrCode: string };
const API = import.meta.env.VITE_API_URL ?? '';
const iconFor = (mime: string) => mime.startsWith('image/') ? FileImage : mime.startsWith('video/') ? FileVideo : mime.startsWith('audio/') ? FileAudio : mime.includes('pdf') || mime.startsWith('text/') ? FileText : File;
const humanSize = (bytes: number) => bytes < 1024 ? `${bytes} B` : bytes < 1024 ** 2 ? `${(bytes / 1024).toFixed(1)} KB` : bytes < 1024 ** 3 ? `${(bytes / 1024 ** 2).toFixed(1)} MB` : `${(bytes / 1024 ** 3).toFixed(2)} GB`;

export default function App() {
  const [token, setToken] = useState(() => sessionStorage.getItem('vesper-token') ?? '');
  const [user, setUser] = useState<User | null>(null);
  const [files, setFiles] = useState<CloudFile[]>([]);
  const [usage, setUsage] = useState<Usage>({ usedBytes: 0, fileCount: 0, quotaBytes: 0 });
  const [query, setQuery] = useState('');
  const [section, setSection] = useState('all');
  const [setup, setSetup] = useState(false);
  const [theme, setTheme] = useState(() => localStorage.getItem('vesper-theme') ?? 'night');
  const [locale, setLocale] = useState(() => localStorage.getItem('vesper-locale') ?? 'en');
  const [busy, setBusy] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [notice, setNotice] = useState('');
  const [formError, setFormError] = useState('');
  const [trashFiles, setTrashFiles] = useState<TrashFile[]>([]);
  const [shareModal, setShareModal] = useState<ShareModal | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const arabic = locale === 'ar';

  const request = useCallback(async (url: string, init: RequestInit = {}) => {
    const headers = new Headers(init.headers);
    if (token) headers.set('Authorization', `Bearer ${token}`);
    if (init.body && !(init.body instanceof FormData)) headers.set('Content-Type', 'application/json');
    const response = await fetch(`${API}${url}`, { ...init, headers });
    if (!response.ok) {
      const body = await response.json().catch(() => ({}));
      throw new Error(body.error ?? `Request failed (${response.status})`);
    }
    return response.status === 204 ? null : response.json();
  }, [token]);

  const refresh = useCallback(async () => {
    if (!token) return;
    try {
      const [me, fileResult, stats, trashResult] = await Promise.all([request('/api/me'), request('/api/files'), request('/api/usage'), request('/api/trash')]);
      setUser(me); setFiles(fileResult.files); setUsage(stats); setTrashFiles(trashResult.files);
    } catch {
      sessionStorage.removeItem('vesper-token'); setToken(''); setUser(null);
    }
  }, [request, token]);

  useEffect(() => { document.documentElement.dataset.theme = theme; localStorage.setItem('vesper-theme', theme); }, [theme]);
  useEffect(() => { document.documentElement.lang = locale; document.documentElement.dir = arabic ? 'rtl' : 'ltr'; localStorage.setItem('vesper-locale', locale); }, [locale, arabic]);
  useEffect(() => { if (!token) void request('/api/setup/status').then((r) => setSetup(!r.initialized)).catch(() => setSetup(false)); else void refresh(); }, [token, request, refresh]);

  const filtered = useMemo(() => section === 'trash'
    ? trashFiles
    : files.filter((f) => section === 'starred' ? Boolean(f.favorite) : true), [files, trashFiles, section]);
  const notify = (message: string) => { setNotice(message); window.setTimeout(() => setNotice(''), 3500); };

  async function authenticate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setFormError(''); setBusy(true);
    const data = new FormData(event.currentTarget);
    try {
      const result = await request(setup ? '/api/setup' : '/api/auth/login', { method: 'POST', body: JSON.stringify({ email: data.get('email'), password: data.get('password'), name: data.get('name') }) });
      sessionStorage.setItem('vesper-token', result.token); setToken(result.token); setUser(result.user);
    } catch (error) { setFormError(error instanceof Error ? error.message : 'Could not sign in.'); }
    finally { setBusy(false); }
  }

  async function uploadFiles(selected: FileList | File[]) {
    if (!selected.length) return;
    setBusy(true);
    let completed = 0;
    for (const file of Array.from(selected)) {
      const body = new FormData(); body.append('file', file);
      try { await request('/api/files', { method: 'POST', body }); completed++; }
      catch (error) { notify(error instanceof Error ? `${file.name}: ${error.message}` : `Could not upload ${file.name}`); }
    }
    await refresh(); setBusy(false);
    if (completed) notify(`${completed} ${completed === 1 ? 'file' : 'files'} reached your cloud.`);
  }

  async function toggleFavorite(file: CloudFile) {
    try { await request(`/api/files/${file.id}/favorite`, { method: 'PATCH' }); await refresh(); }
    catch (error) { notify(error instanceof Error ? error.message : 'Could not update favorite.'); }
  }
  async function trashFile(file: CloudFile) {
    if (!window.confirm(`Move “${file.name}” to the trash?`)) return;
    try { await request(`/api/files/${file.id}`, { method: 'DELETE' }); await refresh(); notify('Moved to trash.'); }
    catch (error) { notify(error instanceof Error ? error.message : 'Could not remove file.'); }
  }
  async function createShare(file: CloudFile) {
    try {
      const result = await request(`/api/files/${file.id}/shares`, { method: 'POST', body: JSON.stringify({}) });
      setShareModal({ file, url: result.url, lanUrl: result.lanUrl, qrCode: result.qrCode });
    } catch (error) { notify(error instanceof Error ? error.message : 'Could not create a share link.'); }
  }
  function download(file: CloudFile) {
    const link = document.createElement('a'); link.href = `${API}/api/files/${file.id}/download`; link.target = '_blank';
    link.rel = 'noreferrer';
    void fetch(`${API}/api/files/${file.id}/download`, { headers: { Authorization: `Bearer ${token}` } }).then(async (response) => {
      if (!response.ok) throw new Error('Could not download file.');
      const blob = await response.blob();
      const objectUrl = URL.createObjectURL(blob); link.href = objectUrl; link.download = file.name; link.click(); URL.revokeObjectURL(objectUrl);
    }).catch((error) => notify(error instanceof Error ? error.message : 'Could not download file.'));
  }

  async function restoreFile(file: CloudFile) {
    try { await request(`/api/trash/${file.id}/restore`, { method: 'POST' }); await refresh(); notify('File restored.'); }
    catch (error) { notify(error instanceof Error ? error.message : 'Could not restore file.'); }
  }
  async function permanentlyDelete(file: CloudFile) {
    if (!window.confirm(`Permanently delete “${file.name}”? This cannot be undone.`)) return;
    try { await request(`/api/trash/${file.id}`, { method: 'DELETE' }); await refresh(); notify('File permanently deleted.'); }
    catch (error) { notify(error instanceof Error ? error.message : 'Could not permanently delete file.'); }
  }

  if (!token || !user) return <main className="auth-page"><div className="stars" /><section className="auth-card glass">
    <div className="brand-mark large"><Sparkles size={25} /></div><p className="eyebrow">YOUR PRIVATE UNIVERSE</p><h1>VESPER<span>.</span></h1>
    <p className="auth-copy">The evening star of your data.<br />Your files. Your rules. Your server.</p>
    {setup && <p className="env-hint">Prefer environment setup: add VESPER_ADMIN_NAME, VESPER_ADMIN_EMAIL and VESPER_ADMIN_PASSWORD to <code>.env</code>, then restart VESPER.</p>}
    <form onSubmit={authenticate} className="auth-form">
      {setup && <label>Your name<input name="name" placeholder="Name" autoComplete="name" /></label>}
      <label>Email address<input name="email" type="email" placeholder="you@example.com" autoComplete="email" required /></label>
      <label>Password<input name="password" type="password" placeholder="At least 12 characters" autoComplete={setup ? 'new-password' : 'current-password'} minLength={12} required /></label>
      {formError && <p className="error-message">{formError}</p>}
      <button className="button primary full" disabled={busy}>{busy ? 'Preparing your sky…' : setup ? 'Create your private cloud' : 'Enter your cloud'} <span>↗</span></button>
    </form>
    <div className="auth-foot"><ShieldCheck size={14} /> Your files stay on your server</div>
    <button className="text-button locale-switch" onClick={() => setLocale(arabic ? 'en' : 'ar')}>{arabic ? 'English' : 'العربية'}</button>
  </section></main>;

  const title = section === 'trash' ? (arabic ? 'سلة المهملات' : 'Trash') : section === 'starred' ? (arabic ? 'الملفات المميزة' : 'Starred') : section === 'recent' ? (arabic ? 'الأخيرة' : 'Recent') : (arabic ? 'كل الملفات' : 'All files');
  const percent = usage.quotaBytes ? Math.min(100, usage.usedBytes / usage.quotaBytes * 100) : Math.min(100, usage.usedBytes / (10 * 1024 ** 3) * 100);
  return <div className="app-shell" onDragOver={(event) => { event.preventDefault(); setDragging(true); }} onDragLeave={(event) => { if (event.currentTarget === event.target) setDragging(false); }} onDrop={(event) => { event.preventDefault(); setDragging(false); void uploadFiles(event.dataTransfer.files); }}>
    <div className="stars" />
    <aside className="sidebar glass">
      <a className="brand" href="#home"><span className="brand-mark"><Sparkles size={19} /></span><span>VESPER<small>PERSONAL CLOUD</small></span></a>
      <div className="side-label">{arabic ? 'المكتبة' : 'LIBRARY'}</div>
      <nav className="nav-list">
        <button className={section === 'all' ? 'nav-item active' : 'nav-item'} onClick={() => setSection('all')}><Grid2X2 size={17} />{arabic ? 'كل الملفات' : 'All files'}<span className="nav-count">{usage.fileCount}</span></button>
        <button className={section === 'recent' ? 'nav-item active' : 'nav-item'} onClick={() => setSection('recent')}><Activity size={17} />{arabic ? 'الأخيرة' : 'Recent'}</button>
        <button className={section === 'starred' ? 'nav-item active' : 'nav-item'} onClick={() => setSection('starred')}><Star size={17} />{arabic ? 'المميزة' : 'Starred'}</button>
        <button className={section === 'trash' ? 'nav-item active' : 'nav-item'} onClick={() => setSection('trash')}><Trash2 size={17} />{arabic ? 'سلة المهملات' : 'Trash'}<span className="nav-count">{trashFiles.length}</span></button>
      </nav>
      <div className="side-label space-label">{arabic ? 'مساحتك' : 'YOUR SPACE'}</div>
      <section className="storage-card">
        <div className="storage-top"><span className="storage-icon"><HardDrive size={16} /></span><span>{arabic ? 'التخزين' : 'Storage'}</span><MoreHorizontal size={17} /></div>
        <div className="usage-number">{humanSize(usage.usedBytes)} <span>used</span></div>
        <div className="usage-track"><span style={{ width: `${percent}%` }} /></div>
        <p>{usage.quotaBytes ? `${humanSize(usage.quotaBytes)} total` : '10 GB starter allowance'}</p>
      </section>
      <div className="sidebar-spacer" />
      <div className="sidebar-footer"><div className="avatar">{user.name.slice(0, 1).toUpperCase()}</div><div className="profile"><strong>{user.name}</strong><span>{user.role}</span></div><button className="icon-button" title="Sign out" onClick={() => { sessionStorage.removeItem('vesper-token'); setToken(''); setUser(null); }}><LogOut size={17} /></button></div>
    </aside>

    <main className="main-area">
      <header className="topbar"><div className="mobile-brand"><span className="brand-mark"><Sparkles size={17} /></span>VESPER</div><div className="breadcrumbs">My cloud <span>/</span> <b>{title}</b></div><div className="top-actions"><label className="search-box"><Search size={16} /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder={arabic ? 'ابحث عن الملفات...' : 'Search your files'} /><kbd>⌘ K</kbd></label><button className="icon-button theme-toggle" title="Toggle appearance" onClick={() => setTheme(theme === 'night' ? 'day' : 'night')}>{theme === 'night' ? <Sun size={18} /> : <Moon size={18} />}</button><button className="icon-button locale-button" onClick={() => setLocale(arabic ? 'en' : 'ar')}>{arabic ? 'EN' : 'ع'}</button><div className="avatar small-avatar">{user.name.slice(0, 1).toUpperCase()}</div></div></header>
      <div className="content-wrap">
        <section className="welcome-row"><div><p className="eyebrow"><span className="live-dot" /> YOUR SKY IS CLEAR</p><h2>{arabic ? 'مرحبًا بعودتك،' : 'Good evening,'} <span>{user.name.split(' ')[0]}.</span></h2><p className="subheading">A little more room for what matters.</p></div><button className="button primary upload-button" onClick={() => fileInput.current?.click()} disabled={busy}><Plus size={18} /> Upload files <input ref={fileInput} type="file" multiple hidden onChange={(event) => { if (event.target.files) void uploadFiles(event.target.files); event.target.value = ''; }} /></button></section>
        <section className="overview-grid"><div className="overview-card glass"><div className="overview-icon violet"><Cloud size={18} /></div><div><span>Files in your sky</span><strong>{usage.fileCount}</strong></div><span className="overview-decoration">✦</span></div><div className="overview-card glass"><div className="overview-icon gold"><FolderOpen size={18} /></div><div><span>Space in orbit</span><strong>{humanSize(usage.usedBytes)}</strong></div><div className="mini-ring" style={{ '--percent': `${percent}%` } as CSSProperties}><span>{Math.round(percent)}%</span></div></div><div className="overview-card glass secure-card"><div className="overview-icon green"><ShieldCheck size={18} /></div><div><span>Private by design</span><strong>On your server</strong></div><span className="secure-check">✓</span></div></section>
        <section className="files-section"><div className="section-heading"><div><h3>{title}</h3><p>Your personal constellation of files</p></div><div className="view-actions"><span>{filtered.length} items</span><button className="icon-button" title="Grid view"><Grid2X2 size={17} /></button><button className="icon-button" title="Settings" onClick={() => notify('Settings are managed by your server administrator.')}><Settings2 size={17} /></button></div></div>
          {filtered.length ? <div className="file-grid">{filtered.filter((file) => file.name.toLowerCase().includes(query.toLowerCase())).map((file) => { const Icon = iconFor(file.mimeType); return <article className="file-card glass" key={file.id}>
            <div className={`file-preview ${file.mimeType.startsWith('image/') ? 'image-preview' : ''}`} onClick={() => section === 'trash' ? notify('Restore this file before downloading it.') : download(file)} role="button" tabIndex={0} aria-label={`${section === 'trash' ? 'Restore required for' : 'Download'} ${file.name}`}><span className="file-type-icon"><Icon size={25} /></span>{section !== 'trash' && <><button className={`favorite-button ${file.favorite ? 'is-favorite' : ''}`} title="Toggle favorite" onClick={(event) => { event.stopPropagation(); void toggleFavorite(file); }}><Heart size={16} fill={file.favorite ? 'currentColor' : 'none'} /></button><button className="quick-download" title="Download" onClick={(event) => { event.stopPropagation(); download(file); }}>↘</button></>}</div>
            <div className="file-details"><div><h4 title={file.name}>{file.name}</h4><p>{humanSize(file.size)} <span>·</span> {new Date(file.createdAt).toLocaleDateString()}</p></div><div className="file-tools">{section === 'trash' ? <><button title="Restore file" onClick={() => void restoreFile(file)}>↺</button><button title="Delete permanently" onClick={() => void permanentlyDelete(file)}><Trash2 size={15} /></button></> : <><button title="Create Star Link" onClick={() => void createShare(file)}><Share2 size={15} /></button><button title="Move to trash" onClick={() => void trashFile(file)}><Trash2 size={15} /></button></>}</div></div>
          </article>; })}</div> : <div className="empty-state glass"><div className="empty-orbit"><Sparkles size={32} /></div><h3>This corner of the sky is empty…</h3><p>Your next favorite thing belongs here.</p><button className="button secondary" onClick={() => fileInput.current?.click()}><UploadCloud size={16} /> Add your first file</button></div>}
        </section>
        <footer className="page-footer"><span>VESPER <b>✦</b> YOUR FILES, YOUR RULES.</span><button className="text-button" onClick={() => notify('Settings are managed by your server administrator.')}>Made for your own little universe</button></footer>
      </div>
    </main>
    {dragging && <div className="drop-overlay"><div><UploadCloud size={42} /><h2>Drop into your universe</h2><p>Your files never leave your server.</p><button className="icon-button close-drop" onClick={() => setDragging(false)}><X size={20} /></button></div></div>}
    {notice && <div className="toast"><span>✦</span>{notice}<button onClick={() => setNotice('')}><X size={15} /></button></div>}
    {shareModal && <div className="share-modal glass"><div className="modal-content"><button className="icon-button close-modal" onClick={() => setShareModal(null)}><X size={18} /></button>
      <h3>{shareModal.file.name}</h3>
      <div className="share-links">
        <div className="share-link"><input readOnly value={shareModal.url} /><button className="icon-button" onClick={() => { navigator.clipboard.writeText(shareModal.url); notify('Link copied to clipboard.'); }}><Copy size={16} /></button></div>
        <div className="share-link"><input readOnly value={shareModal.lanUrl} /><button className="icon-button" onClick={() => { navigator.clipboard.writeText(shareModal.lanUrl); notify('Link copied to clipboard.'); }}><Copy size={16} /></button></div>
      </div>
      <div className="qr-code"><img src={shareModal.qrCode} alt="QR Code" /><button className="icon-button" onClick={() => { navigator.clipboard.writeText(shareModal.qrCode); notify('QR code copied to clipboard.'); }}><Copy size={16} /></button></div>
    </div></div>}
  </div>;
}
