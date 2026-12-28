import { Send } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { api } from '../api.js';
import { useAuth } from '../AuthContext.jsx';
import Avatar from '../components/Avatar.jsx';
import Status from '../components/Status.jsx';
import { formatDateTime } from '../format.js';
import { useFetch } from '../useFetch.js';

const pathOf = (chat) => `/chats/${chat.student_id}/${chat.parent_id}/${chat.teacher_id}`;

export default function Messages() {
  const { user } = useAuth();
  const { data: chats, error } = useFetch('/chats');
  const [openPath, setOpenPath] = useState(null);
  const open = chats?.find((chat) => pathOf(chat) === openPath);

  // The other person in the chat. An admin sees both names.
  function nameOf(chat) {
    if (user.role === 'parent') return chat.teacher_name;
    if (user.role === 'teacher') return chat.parent_name;
    return `${chat.parent_name} and ${chat.teacher_name}`;
  }

  return (
    <>
      <h1>Messages</h1>
      <Status error={error} data={chats} empty="There is nobody to write to yet. Chats appear when a parent is linked to a student in your class." />
      {chats?.length > 0 && (
        <div className={`chats ${open ? 'is-open' : ''}`}>
          <ul>
            {chats.map((chat) => (
              <li key={pathOf(chat)}>
                <button aria-pressed={chat === open} onClick={() => setOpenPath(pathOf(chat))}>
                  <Avatar id={user.role === 'parent' ? chat.teacher_id : chat.parent_id} name={nameOf(chat)} size={44} />
                  <span><strong>{nameOf(chat)}</strong><small>About {chat.student_name}</small><small className="last">{chat.last_text ?? 'No messages yet'}</small></span>
                  {chat.unread > 0 && <b className="unread">{chat.unread}</b>}
                </button>
              </li>
            ))}
          </ul>
          {open ? (
            <Chat key={openPath} path={openPath} title={`${nameOf(open)}, about ${open.student_name}`} open={open} onBack={() => setOpenPath(null)} />
          ) : (
            <p className="chat-empty">Choose a chat to read and write.</p>
          )}
        </div>
      )}
    </>
  );
}

function Chat({ path, title, open, onBack }) {
  const { user } = useAuth();
  const { data: messages, error, reload } = useFetch(path);
  const [text, setText] = useState('');
  const [sendError, setSendError] = useState(null);
  const list = useRef(null);
  // An admin is in neither side of the chat, so the parent is drawn on the left.
  const isMine = (message) => message.sender_id === (user.role === 'admin' ? open.teacher_id : user.id);

  useEffect(() => {
    if (list.current) list.current.scrollTop = list.current.scrollHeight;
  }, [messages?.length]);

  async function send(event) {
    event.preventDefault();
    try {
      await api(path, { method: 'POST', body: { text } });
      setText('');
      setSendError(null);
      reload();
    } catch (err) {
      setSendError(err.message);
    }
  }

  return (
    <section className="chat">
      <header><button className="btn btn-sm btn-outline-dark" onClick={onBack}>Back</button><h2>{title}</h2><small>The school admin can read this chat.</small></header>
      <ol ref={list}>
        {!messages && <Status error={error} data={null} />}
        {messages?.map((message) => (
          <li key={message.id} className={isMine(message) ? 'mine' : ''}>
            {message.text}
            <small>{formatDateTime(message.created_at)}{isMine(message) && message.read_at && ', read'}</small>
          </li>
        ))}
      </ol>
      {sendError && <div className="alert alert-danger" role="alert">{sendError}</div>}
      {user.role !== 'admin' && (
        <form onSubmit={send}>
          <input className="form-control" aria-label="Message" placeholder="Write a message" required maxLength={1000} autoComplete="off" value={text} onChange={(e) => setText(e.target.value)} />
          <button className="btn btn-primary" aria-label="Send"><Send size={20} aria-hidden /></button>
        </form>
      )}
    </section>
  );
}
