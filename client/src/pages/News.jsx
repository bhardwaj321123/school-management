import { Heart } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useState } from 'react';
import { Link } from 'react-router';
import { api } from '../api.js';
import { shrinkPhoto } from '../shrinkPhoto.js';
import { useAuth } from '../AuthContext.jsx';
import Avatar from '../components/Avatar.jsx';
import ConfirmButton from '../components/ConfirmButton.jsx';
import FileDrop from '../components/FileDrop.jsx';
import Status from '../components/Status.jsx';
import { timeAgo } from '../format.js';
import { isLeader, isStaff } from '../roles.js';
import { TOPICS } from '../topics.js';
import { useFetch } from '../useFetch.js';
import { serverUrl } from '../school.js';

const isWork = (item) => Boolean(TOPICS[item.topic].page);
const FILTERS = {
  Everything: () => true,
  Notices: (item) => item.topic === 'notice',
  Events: (item) => item.topic === 'event',
  Sports: (item) => item.topic === 'sports',
  Achievements: (item) => item.topic === 'achievement',
  'School work': isWork,
};

export default function News() {
  const { user } = useAuth();
  const { data, error, reload } = useFetch('/news');
  const [filter, setFilter] = useState('Everything');
  const [isWriting, setIsWriting] = useState(false);
  const shown = data?.filter(FILTERS[filter]);

  return (
    <>
      <h1>School news</h1>
      {isStaff(user) && !isWriting && <p><button className="btn btn-primary" onClick={() => setIsWriting(true)}>Write news</button></p>}
      {isWriting && <NewPost onDone={() => { setIsWriting(false); reload(); }} onCancel={() => setIsWriting(false)} />}
      <div className="picker" role="group" aria-label="Topic">
        {Object.keys(FILTERS).map((name) => <button key={name} aria-pressed={filter === name} onClick={() => setFilter(name)}>{name}</button>)}
      </div>
      <Status error={error} data={shown} empty="Nothing here yet." />
      <ol className="feed">
        <AnimatePresence initial={false}>
          {shown?.map((item) => (
            <motion.li key={`${item.topic} ${item.id}`} layout="position" initial={{ opacity: 0, y: -16 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}>
              {isWork(item) ? <WorkItem item={item} /> : <Post post={item} onChanged={reload} />}
            </motion.li>
          ))}
        </AnimatePresence>
      </ol>
    </>
  );
}

// One line for new homework, a quiz, a lesson or marks.
function WorkItem({ item }) {
  const { label, Icon, page } = TOPICS[item.topic];
  return (
    <Link to={page} className="feed-work">
      <Icon size={24} aria-hidden />
      <span><strong>{item.title}</strong> {label} for {item.class_name}</span>
      <small>{item.author_name}, {timeAgo(item.created_at)}</small>
    </Link>
  );
}

function Post({ post, onChanged }) {
  const { user } = useAuth();
  const { label, Icon } = TOPICS[post.topic];

  async function toggleLike() {
    await api(`/news/${post.id}/like`, { method: 'PUT', body: { liked: !post.liked } });
    onChanged();
  }
  async function remove() {
    await api(`/news/${post.id}`, { method: 'DELETE' });
    onChanged();
  }

  return (
    <article className={`post ${post.topic}`}>
      <header>
        <Avatar id={post.author_id} name={post.author_name} size={46} />
        <div><strong>{post.author_name}</strong><small>{post.author_role}, {timeAgo(post.created_at)}, for {post.class_name ?? 'the whole school'}</small></div>
        <span className="topic"><Icon size={18} aria-hidden /> {label}</span>
      </header>
      <h2>{post.title}</h2>
      <p>{post.text}</p>
      {post.has_photo && <img src={serverUrl(`/news/${post.id}/photo`)} alt={post.title} />}
      <footer>
        <button className="like" aria-pressed={post.liked} onClick={toggleLike}>
          <motion.span key={String(post.liked)} initial={{ scale: 0.6 }} animate={{ scale: 1 }}><Heart size={22} aria-hidden /></motion.span>
          {post.likes} {post.likes === 1 ? 'like' : 'likes'}
        </button>
        {(post.author_id === user.id || user.role === 'admin') && <ConfirmButton onConfirm={remove}>Delete</ConfirmButton>}
      </footer>
    </article>
  );
}

function NewPost({ onDone, onCancel }) {
  const { user } = useAuth();
  const { data: classes } = useFetch('/classes');
  const [file, setFile] = useState(null);
  const [error, setError] = useState(null);

  async function handleSubmit(event) {
    event.preventDefault();
    const body = new FormData(event.currentTarget);
    try {
      if (file) body.append('file', await shrinkPhoto(file, 1600));
      await api('/news', { method: 'POST', body });
      onDone();
    } catch (err) {
      setError(err.message);
    }
  }

  return (
    <form className="panel" onSubmit={handleSubmit}>
      <h2>Write news</h2>
      <div className="row">
        <label className="col-md-3 mb-3">Topic
          <select className="form-select" name="topic">
            {['notice', 'event', 'sports', 'achievement'].map((topic) => <option key={topic} value={topic}>{TOPICS[topic].label}</option>)}
          </select>
        </label>
        <label className="col-md-3 mb-3">For
          <select className="form-select" name="class_id">
            {isLeader(user) && <option value="">The whole school</option>}
            {classes?.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        </label>
        <label className="col-md-6 mb-3">Title<input className="form-control" name="title" required maxLength={150} /></label>
        <label className="col-12 mb-3">Text<textarea className="form-control" name="text" rows={4} required maxLength={2000} /></label>
      </div>
      <FileDrop accept=".jpg,.jpeg,.png,.webp" onFile={setFile}>{file ? file.name : 'Add a photo, up to 5 MB (optional)'}</FileDrop>
      {error && <div className="alert alert-danger" role="alert">{error}</div>}
      <div className="toolbar">
        <button className="btn btn-primary">Publish</button>
        <button type="button" className="btn btn-outline-dark" onClick={onCancel}>Cancel</button>
      </div>
    </form>
  );
}
